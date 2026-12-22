import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import type { RodDoc } from '../shared/types';
import { WORKERS_AI_TEXT_MODEL, WORKERS_AI_VISION_MODEL } from '../shared/types';
import { normalizeRod } from '../shared/format';
import { extractFile } from './extract';
import { renderRodDocx, rodFileName } from './export/docx';
import { renderRodPdf } from './export/pdf';
import { buildWorkersAiInput, extractAiText, isTruncated, validateChat, type AiChatRequest } from './ai';

export interface Bindings {
  /** Workers AI binding (configured in wrangler.jsonc) */
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
  /** Per-visitor limit on AI calls (configured in wrangler.jsonc) */
  AI_RATE_LIMITER?: {
    limit: (opts: { key: string }) => Promise<{ success: boolean }>;
  };
  /** Static assets binding (Cloudflare Workers) */
  ASSETS?: unknown;
}

type Env = { Bindings: Bindings };

export const app = new Hono<Env>();

const MB = 1024 * 1024;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])$/;

app.use('/api/*', secureHeaders({ xFrameOptions: 'DENY', referrerPolicy: 'no-referrer' }));

/**
 * The API exists for this app only. Browsers always send Origin on cross-site POSTs, so other
 * websites cannot spend this account's AI allowance or use the exporters. (Vite's dev server on
 * another localhost port is allowed when the API itself runs locally.)
 */
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (origin) {
    const self = new URL(c.req.url);
    let from: URL | null = null;
    try {
      from = new URL(origin);
    } catch {
      /* "null" and malformed origins are refused below */
    }
    const local = !!from && LOCAL_HOST.test(from.hostname) && LOCAL_HOST.test(self.hostname);
    if (!from || (from.host !== self.host && !local)) {
      return c.json({ error: 'This API only accepts requests from ROD Studio itself.' }, 403);
    }
  }
  await next();
});

const limit = (maxSize: number, what: string) =>
  bodyLimit({ maxSize, onError: (c) => c.json({ error: `${what} is too large (limit ${Math.round(maxSize / MB)} MB).` }, 413) });

app.use('/api/extract', limit(80 * MB, 'The upload'));
app.use('/api/export/*', limit(2 * MB, 'The document'));
app.use('/api/ai/chat', limit(20 * MB, 'The request'));

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    runtime: 'cloudflare-workers',
    time: new Date().toISOString(),
  }),
);

app.get('/api/ai/status', (c) =>
  c.json({
    workersAI: !!c.env?.AI,
    runtime: 'cloudflare-workers',
    defaultTextModel: WORKERS_AI_TEXT_MODEL,
    defaultVisionModel: WORKERS_AI_VISION_MODEL,
  }),
);

/** Extract text from uploaded meeting inputs: PDF, PPTX, DOCX, TXT/MD and more. */
app.post('/api/extract', async (c) => {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: 'Expected multipart/form-data with a "files" field.' }, 400);
  }
  const entries = form.getAll('files').filter((f): f is File => typeof f !== 'string');
  if (!entries.length) return c.json({ error: 'No files were uploaded.' }, 400);
  if (entries.length > 12) return c.json({ error: 'Please upload at most 12 files at a time.' }, 400);
  const files = [];
  for (const f of entries) {
    if (f.size > 25 * 1024 * 1024) {
      files.push({ name: f.name, kind: 'unknown', text: '', chars: 0, error: 'File is larger than 25 MB.' });
      continue;
    }
    const buf = await f.arrayBuffer();
    files.push(await extractFile(f.name, f.type || '', buf));
  }
  return c.json({ files });
});

function attachmentHeader(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Build a Word (.docx) document in the Department's RoD house format. */
app.post('/api/export/docx', async (c) => {
  try {
    const body = (await c.req.json()) as { doc?: RodDoc };
    if (!body?.doc?.header) return c.json({ error: 'Missing ROD document in request body.' }, 400);
    const doc: RodDoc = normalizeRod(body.doc, body.doc.header);
    const bytes = await renderRodDocx(doc);
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': attachmentHeader(rodFileName(doc, 'docx')),
        'Cache-Control': 'no-store',
      },
    });
  } catch (e: any) {
    return c.json({ error: e?.message || 'Failed to build the Word document.' }, 500);
  }
});

/** Build a print-ready PDF in the same house format (Arial-metric Helvetica). */
app.post('/api/export/pdf', async (c) => {
  try {
    const body = (await c.req.json()) as { doc?: RodDoc };
    if (!body?.doc?.header) return c.json({ error: 'Missing ROD document in request body.' }, 400);
    const doc: RodDoc = normalizeRod(body.doc, body.doc.header);
    const bytes = await renderRodPdf(doc);
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': attachmentHeader(rodFileName(doc, 'pdf')),
        'Cache-Control': 'no-store',
      },
    });
  } catch (e: any) {
    return c.json({ error: e?.message || 'Failed to build the PDF document.' }, 500);
  }
});

/** Server-side AI proxy. On Cloudflare this uses the built-in Workers AI binding (no API key). */
app.post('/api/ai/chat', async (c) => {
  let body: AiChatRequest;
  try {
    body = (await c.req.json()) as AiChatRequest;
  } catch {
    return c.json({ error: 'Invalid JSON body.' }, 400);
  }
  const invalid = validateChat(body);
  if (invalid) return c.json({ error: invalid }, 400);
  if (c.env?.AI && c.env.AI_RATE_LIMITER) {
    const { success } = await c.env.AI_RATE_LIMITER.limit({ key: c.req.header('CF-Connecting-IP') || 'unknown' });
    if (!success) return c.json({ error: 'Too many AI requests in the last minute. Wait a minute and try again.' }, 429);
  }
  const { model, input } = buildWorkersAiInput(body);
  try {
    if (c.env?.AI) {
      const res = await c.env.AI.run(model, input);
      const text = extractAiText(res);
      if (!text) return c.json({ error: 'The model returned an empty response. Try again.' }, 502);
      return c.json({ text, model, truncated: isTruncated(res) });
    }
    return c.json(
      {
        error:
          'Built-in Workers AI is not configured on this deployment. Choose another provider (Groq, Gemini, OpenAI, Anthropic, OpenRouter or a custom endpoint) in Settings, or use Compose offline.',
      },
      501,
    );
  } catch (e: any) {
    return c.json({ error: e?.message || 'AI request failed.' }, 502);
  }
});

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));

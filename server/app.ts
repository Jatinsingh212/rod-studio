import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { RodDoc } from '../shared/types';
import { WORKERS_AI_TEXT_MODEL, WORKERS_AI_VISION_MODEL } from '../shared/types';
import { normalizeRod } from '../shared/format';
import { extractFile } from './extract';
import { renderRodDocx, rodFileName } from './export/docx';
import { renderRodPdf } from './export/pdf';
import { buildWorkersAiInput, extractAiText, type AiChatRequest } from './ai';

export interface Bindings {
  /** Workers AI binding (configured in wrangler.jsonc) */
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
  /** Static assets binding (Cloudflare Workers) */
  ASSETS?: unknown;
}

type Env = { Bindings: Bindings };

export const app = new Hono<Env>();

app.use(
  '/api/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
    maxAge: 86400,
  }),
);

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
  if (!Array.isArray(body?.messages) || !body.messages.length) {
    return c.json({ error: 'messages[] is required.' }, 400);
  }
  const { model, input } = buildWorkersAiInput(body);
  try {
    if (c.env?.AI) {
      const res = await c.env.AI.run(model, input);
      const text = extractAiText(res);
      if (!text) return c.json({ error: 'The model returned an empty response.', raw: res }, 502);
      return c.json({ text, model });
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

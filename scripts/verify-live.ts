/**
 * Verify a deployed ROD Studio instance end-to-end.
 *   npx tsx scripts/verify-live.ts https://rod-studio.ir-module.workers.dev [--ai]
 * Checks: SPA, health, AI status, PDF extraction, DOCX/PDF export (and optionally a tiny AI chat).
 */
import fs from 'node:fs';
import path from 'node:path';
import { EXEMPLAR_ROD } from '../shared/exemplar';
import { normalizeRod } from '../shared/format';

const base = (process.argv[2] || '').replace(/\/+$/, '');
const withAi = process.argv.includes('--ai');
if (!base) {
  console.error('Usage: npx tsx scripts/verify-live.ts <base-url> [--ai]');
  process.exit(1);
}

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
}

async function main() {
  // 1. SPA + SPA fallback
  const home = await fetch(`${base}/`);
  const html = await home.text();
  check('SPA home', home.ok && html.includes('id="root"'), `HTTP ${home.status}, ${html.length} bytes`);
  const deep = await fetch(`${base}/draft/anything`);
  const deepHtml = await deep.text();
  check('SPA fallback', deep.ok && deepHtml.includes('id="root"'), `HTTP ${deep.status}`);

  // 2. Health + AI status
  const health: any = await (await fetch(`${base}/api/health`)).json();
  check('GET /api/health', health?.ok === true, `runtime=${health?.runtime}`);
  const status: any = await (await fetch(`${base}/api/ai/status`)).json();
  check('GET /api/ai/status', typeof status?.workersAI === 'boolean', `workersAI=${status?.workersAI}, text=${status?.defaultTextModel}`);

  // 3. Extraction (exemplar PDF)
  const exemplarPdf = path.resolve('..', 'RoD - India Sports Expo - Event Planning and Execution Committee Meeting_9853.pdf');
  if (fs.existsSync(exemplarPdf)) {
    const form = new FormData();
    form.append('files', new Blob([fs.readFileSync(exemplarPdf)], { type: 'application/pdf' }), path.basename(exemplarPdf));
    const t0 = Date.now();
    const ex: any = await (await fetch(`${base}/api/extract`, { method: 'POST', body: form })).json();
    const f = ex?.files?.[0];
    check('POST /api/extract (PDF)', !!f && f.chars > 5000 && f.pages === 3, `chars=${f?.chars}, pages=${f?.pages}, needsOcr=${f?.needsOcr}, ${Date.now() - t0} ms`);
  } else {
    console.log('SKIP  extract — exemplar PDF not found at', exemplarPdf);
  }

  // 4. Exports
  const doc = normalizeRod(JSON.parse(JSON.stringify(EXEMPLAR_ROD)));
  const pdfRes = await fetch(`${base}/api/export/pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ doc }),
  });
  const pdf = Buffer.from(await pdfRes.arrayBuffer());
  let pdfPages = 0;
  try {
    const { PDFDocument } = await import('pdf-lib');
    pdfPages = (await PDFDocument.load(pdf, { updateMetadata: false })).getPageCount();
  } catch {
    pdfPages = 0;
  }
  check('POST /api/export/pdf', pdfRes.ok && pdf.subarray(0, 5).toString() === '%PDF-' && pdfPages === 3, `${pdf.length} bytes, ${pdfPages} pages, disposition=${pdfRes.headers.get('content-disposition')?.slice(0, 60)}…`);

  const docxRes = await fetch(`${base}/api/export/docx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ doc }),
  });
  const docx = Buffer.from(await docxRes.arrayBuffer());
  check('POST /api/export/docx', docxRes.ok && docx.subarray(0, 2).toString() === 'PK', `${docx.length} bytes`);

  // 5. Optional tiny AI chat
  if (withAi) {
    const t0 = Date.now();
    const chatRes = await fetch(`${base}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: 'You are a terse assistant.' },
          { role: 'user', content: 'Reply with exactly: OK-ROD' },
        ],
        maxTokens: 512,
        temperature: 0.1,
      }),
    });
    const chat: any = await chatRes.json().catch(() => ({}));
    check('POST /api/ai/chat', chatRes.ok && typeof chat?.text === 'string' && chat.text.trim().length > 0, `model=${chat?.model}, text="${String(chat?.text || chat?.error || '').trim().slice(0, 40)}", ${Date.now() - t0} ms`);
  }

  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('Verification error:', e?.message || e);
  process.exit(1);
});

/* Local smoke test: exporters, extractors and API routes. Run with: npm run test:smoke */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { EXEMPLAR_ROD } from '../shared/exemplar';
import { renderRodDocx, rodFileName } from '../server/export/docx';
import { renderRodPdf } from '../server/export/pdf';
import { extractFile } from '../server/extract';
import { app } from '../server/app';

const OUT = process.env.ROD_OUT || path.join(process.env.TEMP || '/tmp', 'rod_smoke');
const SRC = process.env.ROD_SRC || path.resolve('..');

async function main() {
  await mkdir(OUT, { recursive: true });

  // 1. Export the exemplar through both renderers
  const docx = await renderRodDocx(EXEMPLAR_ROD);
  const pdf = await renderRodPdf(EXEMPLAR_ROD);
  await writeFile(path.join(OUT, 'exemplar.docx'), docx);
  await writeFile(path.join(OUT, 'exemplar.pdf'), pdf);
  console.log('[export] docx bytes:', docx.length, 'pdf bytes:', pdf.length, '|', rodFileName(EXEMPLAR_ROD, 'docx'));

  // 2. Extract from real source documents if present
  if (existsSync(SRC)) {
    const names = (await readdir(SRC)).filter((n) => /\.(pdf|pptx|docx|txt)$/i.test(n));
    for (const n of names) {
      const buf = await readFile(path.join(SRC, n));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const r = await extractFile(n, '', ab as ArrayBuffer);
      console.log(
        `[extract] ${n} -> kind=${r.kind} chars=${r.chars} pages=${r.pages ?? '-'} slides=${r.slides ?? '-'} needsOcr=${r.needsOcr ?? false} err=${r.error ?? '-'}`,
      );
      if (r.text) await writeFile(path.join(OUT, `${n.replace(/[^\w.-]+/g, '_')}.txt`), r.text);
    }
  }

  // 3. Re-extract the generated DOCX to confirm round-trip
  const round = await extractFile('exemplar.docx', '', docx.buffer.slice(docx.byteOffset, docx.byteOffset + docx.byteLength) as ArrayBuffer);
  console.log('[roundtrip] docx extract chars:', round.chars, '| starts:', JSON.stringify(round.text.slice(0, 80)));

  // 4. API routes through app.request
  const health = await app.request('/api/health');
  console.log('[api] health', health.status, await health.text());
  const status = await app.request('/api/ai/status');
  console.log('[api] ai/status', status.status, await status.text());
  const exp = await app.request('/api/export/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ doc: EXEMPLAR_ROD }),
  });
  console.log('[api] export/pdf', exp.status, exp.headers.get('content-type'), 'bytes', (await exp.arrayBuffer()).byteLength, '|', exp.headers.get('content-disposition'));
  const exp2 = await app.request('/api/export/docx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ doc: EXEMPLAR_ROD }),
  });
  console.log('[api] export/docx', exp2.status, exp2.headers.get('content-type'), 'bytes', (await exp2.arrayBuffer()).byteLength);
  // Fall back to the generated DOCX when the source meeting files are not present (e.g. in CI).
  const pptx = path.join(SRC, 'IndiaSportsExpo2027_Finance meeting.pptx');
  const sampleName = existsSync(pptx) ? 'IndiaSportsExpo2027_Finance meeting.pptx' : 'exemplar.docx';
  const sampleBytes = existsSync(pptx) ? await readFile(pptx) : new Uint8Array(docx);
  const fd = new FormData();
  fd.append('files', new File([new Uint8Array(sampleBytes)], sampleName));
  const ext = await app.request('/api/extract', { method: 'POST', body: fd });
  const extJson: any = await ext.json();
  console.log('[api] extract', ext.status, extJson.files?.map((f: any) => `${f.name}:${f.kind}:${f.chars}`).join(', '));

  console.log('[done] outputs in', OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

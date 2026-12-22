import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import type { RodDoc } from '../shared/types';
import { EXEMPLAR_ROD } from '../shared/exemplar';
import { app } from '../server/app';
import { renderRodDocx } from '../server/export/docx';
import { renderRodPdf } from '../server/export/pdf';
import { extractFile } from '../server/extract';

const ab = (b: Uint8Array) => b.slice().buffer as ArrayBuffer;
const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
const flat = (s: string) => s.replace(/\s+/g, ' ');

test('the exemplar exports to the same three pages, with its text intact', async () => {
  const pdf = await renderRodPdf(EXEMPLAR_ROD);
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 3);
  const text = flat((await extractFile('a.pdf', '', ab(pdf))).text);
  for (const p of EXEMPLAR_ROD.participants) assert.ok(text.includes(p.name), p.name);
  assert.match(text, /vote of thanks/);
  assert.match(text, /Date: 8th December 2026/);
});

test('the rupee sign survives in both PDF and Word', async () => {
  const doc: RodDoc = {
    header: { department: 'D', ministry: 'M', event: 'E', committee: 'C', date: '8th December 2026', mode: 'Virtual' },
    paragraphs: [{ id: '1', text: 'The outlay of ₹46.57 crore and **₹7.50 crore** was noted by the Committee.' }],
    participants: [{ sno: 1, name: 'Shri A', designation: 'Holds ₹42 lakh' }],
  };
  const pdf = flat((await extractFile('a.pdf', '', ab(await renderRodPdf(doc)))).text);
  assert.match(pdf, /₹\s?46\.57 crore and ₹\s?7\.50 crore was noted/);
  assert.match(pdf, /Holds ₹\s?42 lakh/);
  assert.doesNotMatch(pdf, /Rs/);
  assert.match((await extractFile('a.docx', '', ab(await renderRodDocx(doc)))).text, /₹46\.57 crore and ₹7\.50 crore/);
});

test('exports come back as named downloads and reject bad input', async () => {
  const ok = await app.request('/api/export/docx', json({ doc: EXEMPLAR_ROD }));
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-disposition')!, /RoD - India Sports Expo 2027/);
  assert.equal(Buffer.from(await ok.arrayBuffer()).subarray(0, 2).toString(), 'PK');
  assert.equal((await app.request('/api/export/pdf', json({}))).status, 400);
});

test('files are extracted, and unsupported ones explain themselves', async () => {
  const form = new FormData();
  form.append('files', new File([new Uint8Array(await renderRodDocx(EXEMPLAR_ROD))], 'rod.docx'));
  form.append('files', new File([new Uint8Array([0, 1, 2, 3, 0, 0, 0, 9])], 'x.bin'));
  const { files }: any = await (await app.request('/api/extract', { method: 'POST', body: form })).json();
  assert.equal(files[0].kind, 'docx');
  assert.ok(files[0].chars > 5000);
  assert.match(files[1].error, /Unsupported file type/);
});

/* ------------------------------------------------------------------ API protection */

const chat = { messages: [{ role: 'user', content: 'hi' }] };
const env = (over: object = {}) => ({ AI: { run: async () => ({ choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] }) }, ...over });
const post = (body: unknown, headers = {}, e: object = env()) => app.request('https://rod.example/api/ai/chat', json(body, headers), e as never);

test('the app itself can use built-in AI', async () => {
  const res = await post(chat, { Origin: 'https://rod.example' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { text: 'OK', model: '@cf/openai/gpt-oss-120b', truncated: false });
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('other websites cannot spend the AI allowance or read the API', async () => {
  for (const Origin of ['https://evil.example', 'null', 'http://localhost:5173']) {
    const res = await post(chat, { Origin });
    assert.equal(res.status, 403, Origin);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  }
});

test('the Vite dev server may call a locally running API', async () => {
  const res = await app.request('http://127.0.0.1:8787/api/ai/chat', json(chat, { Origin: 'http://localhost:5173' }), env() as never);
  assert.equal(res.status, 200);
});

test('AI requests are rate limited per visitor', async () => {
  const keys: string[] = [];
  const AI_RATE_LIMITER = { limit: async ({ key }: { key: string }) => (keys.push(key), { success: false }) };
  const res = await post(chat, { 'CF-Connecting-IP': '203.0.113.9' }, env({ AI_RATE_LIMITER }));
  assert.equal(res.status, 429);
  assert.deepEqual(keys, ['203.0.113.9']);
});

test('requests the app would never send are refused', async () => {
  const bad = [
    {},
    { messages: [] },
    { messages: [{ role: 'user', content: 5 }] },
    { ...chat, model: 'openai/gpt-6' },
    { ...chat, images: Array(9).fill('data:image/png;base64,AA') },
    { messages: [{ role: 'user', content: 'x'.repeat(400_001) }] },
  ];
  for (const b of bad) assert.equal((await post(b)).status, 400);
});

test('a reply cut off by the output limit is reported', async () => {
  const AI = { run: async () => ({ choices: [{ message: { content: '{"a":' }, finish_reason: 'length' }] }) };
  assert.equal(((await (await post(chat, {}, env({ AI }))).json()) as any).truncated, true);
});

test('without the binding the API explains what to do', async () => {
  assert.equal((await post(chat, {}, {})).status, 501);
  assert.equal((await app.request('/api/nope')).status, 404);
});

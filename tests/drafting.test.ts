import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MeetingDetails, SourceItem } from '../shared/types';
import { EXEMPLAR_ROD, exemplarToText } from '../shared/exemplar';
import { parseDisplayDate } from '../shared/format';
import { allocateBudget, clipMiddle, stripMarkers } from '../shared/sources';
import { buildUserPrompt, composeOfflineRod, parseExistingRod, parseJsonLoose, sourceCoverage } from '../src/lib/ai';

const details: MeetingDetails = {
  department: 'Department of Sports',
  ministry: 'Ministry of Youth Affairs and Sports',
  event: 'India Sports Expo 2027',
  committee: 'Event Planning and Execution Committee Meeting',
  dateISO: '2026-12-08',
  mode: 'Virtual Meeting',
};
const src = (name: string, text: string): SourceItem => ({ id: name, name, kind: 'text', status: 'ready', text });

test('display dates parse for every month, long or short', () => {
  assert.equal(parseDisplayDate('8th December 2026'), '2026-12-08');
  assert.equal(parseDisplayDate('held on 08 January 2027 at'), '2027-01-08');
  assert.equal(parseDisplayDate('1 Sept 2026'), '2026-09-01');
  assert.equal(parseDisplayDate('3rd May 2026'), '2026-05-03');
  assert.equal(parseDisplayDate('8 Foo 2026'), '');
});

test('the budget is shared fairly and never exceeded', () => {
  assert.deepEqual(allocateBudget([10, 20, 30], 100), [10, 20, 30]);
  assert.deepEqual(allocateBudget([10, 500, 500], 110), [10, 50, 50]);
  assert.deepEqual(allocateBudget([0, 5], 3), [0, 3]);
  const got = allocateBudget([63768, 20884, 8070, 90000], 100000);
  assert.ok(got.reduce((a, b) => a + b, 0) <= 100000);
  assert.equal(got[2], 8070);
});

test('clipping keeps the end of a source, where the decisions are', () => {
  const out = clipMiddle(`START${'x'.repeat(5000)}DECISIONS`, 1000);
  assert.match(out, /^START/);
  assert.match(out, /DECISIONS$/);
  assert.match(out, /characters omitted from the middle/);
  assert.equal(clipMiddle('short', 100), 'short');
});

test('every source reaches the prompt, whatever its position', () => {
  const many = Array.from({ length: 12 }, (_, i) => src(`s${i}`, `MARK${i}. ${'x'.repeat(20000)}`));
  for (const provider of ['workers-ai', 'groq', 'gemini'] as const) {
    const prompt = buildUserPrompt(details, many, '', provider);
    many.forEach((_, i) => assert.ok(prompt.includes(`MARK${i}.`), `${provider} lost source ${i}`));
  }
});

test('coverage reports exactly what will be cut', () => {
  const list = [src('deck', 'x'.repeat(63768)), src('notes', 'y'.repeat(1000)), src('blank', ' ')];
  assert.ok(sourceCoverage(list, 'workers-ai').every((c) => c.used === c.total));
  const groq = sourceCoverage(list, 'groq');
  assert.deepEqual(groq.map((c) => c.name), ['deck', 'notes']);
  assert.ok(groq[0].used < groq[0].total);
  assert.equal(groq[1].used, 1000);
});

test('extractor markers never reach a draft', () => {
  assert.equal(stripMarkers('===== PAGE 1 =====\nA\n\n--- Page 2 ---\nB\n(no text on this slide)').replace(/\n+/g, '|'), '|A|B|');
  const doc = composeOfflineRod(details, [src('deck', '===== SLIDE 1 =====\nThe venue was reviewed by the team.\n\n===== SLIDE 2 =====\n[Speaker notes] Budget is to be confirmed later.')]);
  const text = doc.paragraphs.map((p) => p.text).join(' ');
  assert.doesNotMatch(text, /=====|SLIDE|Speaker notes/);
  assert.match(text, /Budget is to be confirmed later/);
});

/** The layout a PDF text layer produces: page markers, wrapped lines, no table columns. */
const PDF_TEXT = `===== PAGE 1 =====
Department of Sports
Ministry of Youth Affairs and Sports
India Sports Expo 2027
Planning Committee Meeting
Date: 8th December 2026
Mode: Virtual Meeting
1 A virtual meeting was held on 08 December 2026. It considered dates up to
16 January 2027 for the event. The Sub-
Committee was present.

===== PAGE 2 =====
2 Before concluding the meeting, the Chairperson reiterated the following key directions:
i. The Expo shall bring together goods,
equipment and services.
ii. Procedures shall be followed.
3 The meeting concluded with a vote of thanks.
*********
List of Participants
S. No. Name Designation /Organisation
1 Shri R. Vineel Krishna Joint Secretary, Department of Sports
(Chairperson)
2 Ms. Manjushree Dayanand Deputy Director General, Sports Authority of
India
3 Shri Amit Kakkar FICCI`;

test('an existing RoD is read back from PDF text without loss', () => {
  const doc = parseExistingRod(PDF_TEXT)!;
  assert.equal(doc.header.department, 'Department of Sports');
  assert.equal(doc.header.date, '8th December 2026');
  assert.equal(doc.paragraphs.length, 3);
  assert.match(doc.paragraphs[0].text, /up to 16 January 2027 for the event\. The Sub-Committee was present\.$/);
  assert.match(doc.paragraphs[1].text, /directions:$/);
  assert.deepEqual(doc.paragraphs[1].subItems, ['The Expo shall bring together goods, equipment and services.', 'Procedures shall be followed.']);
  assert.deepEqual(
    doc.participants.map((p) => [p.name, p.designation]),
    [
      ['Shri R. Vineel Krishna', 'Joint Secretary, Department of Sports (Chairperson)'],
      ['Ms. Manjushree Dayanand', 'Deputy Director General, Sports Authority of India'],
      ['Shri Amit Kakkar', 'FICCI'],
    ],
  );
});

test('the exemplar survives a text round trip', () => {
  const doc = parseExistingRod(exemplarToText())!;
  assert.equal(doc.paragraphs.length, EXEMPLAR_ROD.paragraphs.length);
  assert.deepEqual(doc.participants.map((p) => p.name), EXEMPLAR_ROD.participants.map((p) => p.name));
  assert.deepEqual(doc.paragraphs.map((p) => p.subItems?.length ?? 0), EXEMPLAR_ROD.paragraphs.map((p) => p.subItems?.length ?? 0));
});

test('the offline composer says so when it leaves points out', () => {
  const long = Array.from({ length: 400 }, (_, i) => `- Point number ${i} was raised by the members and discussed at length.`).join('\n');
  assert.match(composeOfflineRod(details, [src('notes', long)]).meta!.notes!, /only the first \d+ of 400 points fit/);
});

test('model replies are parsed through fences and stray prose', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('<think>hm</think>Here: {"a":[1,2,],}'), { a: [1, 2] });
  assert.throws(() => parseJsonLoose('{"a": "cut off'), /not valid JSON/);
});

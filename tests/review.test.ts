import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RodDoc } from '../shared/types';
import { exemplarToText } from '../shared/exemplar';
import { conflictingDates, figuresIn, lostFigures, reviewRod } from '../shared/review';
import { SAMPLE_DETAILS, sampleRod } from '../src/lib/sample';

const sources = [{ text: exemplarToText() }];
const titles = (doc: RodDoc, src = sources) => reviewRod(doc, SAMPLE_DETAILS, src).map((i) => i.title);
const edit = (fn: (d: RodDoc) => void) => {
  const d = sampleRod();
  fn(d);
  return d;
};

test('the exemplar passes with nothing to fix and every fact traced', () => {
  const issues = reviewRod(sampleRod(), SAMPLE_DETAILS, sources);
  assert.deepEqual(issues.filter((i) => i.level === 'fix'), []);
  assert.ok(!issues.some((i) => /not found in the sources/.test(i.title)), JSON.stringify(issues));
});

test('figures compare by value, not by how they are written', () => {
  assert.deepEqual([...figuresIn('₹7.50 crore, 1,00,000 and 08 December').keys()], ['7.5', '100000', '8']);
});

test('invented figures and names are flagged on the right paragraph', () => {
  const d = edit((x) => (x.paragraphs[2].text += ' Shri Rajesh Malhotra sought ₹93.75 crore.'));
  const issues = reviewRod(d, SAMPLE_DETAILS, sources).filter((i) => /not found/.test(i.title));
  assert.equal(issues.length, 2);
  assert.ok(issues.every((i) => i.target.area === 'paragraph' && i.target.index === 3));
  assert.match(issues.map((i) => i.detail).join(), /93\.75/);
  assert.match(issues.map((i) => i.detail).join(), /Rajesh Malhotra/);
});

test('without sources, only style is checked', () => {
  assert.ok(!titles(edit((x) => (x.paragraphs[2].text += ' It cost 93.75.')), []).some((t) => /not found/.test(t)));
});

test('problems that must not go out are marked as fixes', () => {
  assert.ok(titles(edit((x) => (x.header.date = '9th December 2026'))).includes('Meeting date does not match'));
  assert.ok(titles(edit((x) => (x.header.committee = ''))).includes('Header block is incomplete'));
  assert.ok(titles(edit((x) => (x.paragraphs[1].text += ' [illegible]'))).includes('Unfinished text'));
  assert.ok(titles(edit((x) => (x.paragraphs[1].text += ' the **venue'))).includes('Stray asterisks'));
  assert.ok(titles(edit((x) => (x.paragraphs[1].text += ' खेल'))).includes('Hindi text will be missing from the PDF'));
  assert.ok(titles(edit((x) => x.participants.push({ ...x.participants[0] }))).includes('Participant listed twice'));
});

test('house style departures are raised as checks', () => {
  assert.ok(titles(edit((x) => (x.paragraphs[1].text += ' We agreed.'))).includes('Not in formal third person'));
  assert.ok(titles(edit((x) => void x.paragraphs.pop())).includes('No vote of thanks'));
  assert.ok(titles(edit((x) => (x.participants = []))).includes('No participants listed'));
});

test('figures dropped by a revision are reported', () => {
  const before = sampleRod();
  const after = edit((x) => (x.paragraphs[0].text = 'A meeting was held.'));
  assert.ok(lostFigures(before, after).length > 0);
  assert.deepEqual(lostFigures(before, before), []);
});

test('a meeting date the sources contradict is caught before and after drafting', () => {
  const wrong = edit((x) => {
    x.header.date = '22nd December 2026';
    x.paragraphs[0].text = x.paragraphs[0].text.replace('08 December 2026', '22 December 2026');
  });
  const found = reviewRod(wrong, { ...SAMPLE_DETAILS, dateISO: '2026-12-22' }, sources).find((i) => /different meeting date/.test(i.title));
  assert.match(found?.detail || '', /22nd December 2026.*8th December 2026/);
  for (const text of ['Date: 8th December 2026', '**Date:** 8 Dec 2026', 'Meeting date - 08.12.2026', 'The meeting was held on 08/12/2026 at 4 pm']) {
    assert.deepEqual(conflictingDates('2026-12-22', [{ text }]), ['2026-12-08'], text);
  }
});

test('other dates in the sources are not mistaken for the meeting date', () => {
  const text = 'The Expo will run 5-7 October 2027. Curtain raiser on 16 January 2027.\nTentative dates: 10 January 2027';
  assert.deepEqual(conflictingDates('2026-12-08', [{ text }]), []);
  assert.deepEqual(conflictingDates('2026-12-08', [{ text: 'Previous meeting held on 12 November 2026.\nDate: 8 December 2026' }]), []);
});

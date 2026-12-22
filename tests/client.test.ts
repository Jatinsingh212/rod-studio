import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { toggleBold } from '../src/lib/bold';
import { applyChanges, diffWords, isChanged, pairParagraphs } from '../src/lib/diff';
import { pushHistory, redoHistory, startHistory, undoHistory } from '../src/lib/history';
import { sampleRod, sampleSources, SAMPLE_DETAILS } from '../src/lib/sample';
import * as store from '../src/lib/storage';

class FakeStorage {
  data = new Map<string, string>();
  quota = Infinity;
  getItem = (k: string) => this.data.get(k) ?? null;
  removeItem = (k: string) => void this.data.delete(k);
  setItem = (k: string, v: string) => {
    if (v.length > this.quota) throw new Error('QuotaExceededError');
    this.data.set(k, v);
  };
}
let ls: FakeStorage;
beforeEach(() => {
  ls = new FakeStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
});
const meeting = (id: string) => ({ id, step: 3 as const, details: { ...SAMPLE_DETAILS }, sources: sampleSources(), doc: sampleRod() });

test('typing in one field undoes as one step; other edits undo separately', () => {
  let h = startHistory('');
  h = pushHistory(h, 'a', 'p1', 1000);
  h = pushHistory(h, 'ab', 'p1', 1200);
  h = pushHistory(h, 'ab!', 'p2', 1300);
  h = pushHistory(h, 'gone', null, 1400);
  h = undoHistory(h);
  assert.equal(h.present, 'ab!');
  h = undoHistory(undoHistory(h));
  assert.equal(h.present, '');
  assert.equal(undoHistory(h), h);
  assert.equal(redoHistory(h).present, 'ab');
});

test('bold toggles on and off and can act on the word at the cursor', () => {
  const on = toggleBold('the curtain raiser event', 4, 18);
  assert.equal(on.text, 'the **curtain raiser** event');
  assert.equal(toggleBold(on.text, on.start, on.end).text, 'the curtain raiser event');
  assert.equal(toggleBold('the venue was', 6, 6).text, 'the **venue** was');
  assert.equal(toggleBold('a  b', 2, 2).text, 'a  b');
});

test('a word diff rebuilds both texts', () => {
  const a = 'The Committee reviewed the logo options in detail.';
  const b = 'The Committee considered the logo options.';
  const d = diffWords(a, b);
  const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
  assert.equal(squash(d.filter((x) => x.kind !== 'add').map((x) => x.text).join('')), a);
  assert.equal(squash(d.filter((x) => x.kind !== 'del').map((x) => x.text).join('')), b);
});

test('revisions can be accepted paragraph by paragraph', () => {
  const cur = sampleRod();
  const rev = sampleRod();
  rev.paragraphs[1].text = rev.paragraphs[1].text.replace('reviewed', 'considered');
  rev.paragraphs[3].text += ' It was so decided.';
  rev.paragraphs.splice(5, 1);
  rev.participants.pop();
  const pairs = pairParagraphs(cur.paragraphs, rev.paragraphs);
  const changed = pairs.flatMap((c, i) => (isChanged(c) ? [i] : []));
  assert.deepEqual(changed, [1, 3, 5]);
  const none = applyChanges(cur, rev, pairs, new Set(), false);
  assert.deepEqual(none.paragraphs, cur.paragraphs);
  assert.equal(none.participants.length, cur.participants.length);
  const one = applyChanges(cur, rev, pairs, new Set([3]), true);
  assert.equal(one.paragraphs.length, cur.paragraphs.length);
  assert.match(one.paragraphs[3].text, /so decided/);
  assert.match(one.paragraphs[1].text, /reviewed/);
  assert.equal(one.paragraphs[3].id, cur.paragraphs[3].id);
  assert.equal(one.participants.length, cur.participants.length - 1);
});

test('meetings are saved, listed and reopened separately', () => {
  assert.ok(store.saveMeeting(meeting('a')));
  assert.ok(store.saveMeeting({ ...meeting('b'), step: 2 }));
  assert.deepEqual(store.listMeetings().map((m) => m.id).sort(), ['a', 'b']);
  assert.equal(store.loadMeeting('b')!.step, 2);
  store.deleteMeeting('a');
  assert.equal(store.loadMeeting('a'), null);
  assert.equal(store.openInitialMeeting().id, 'b');
});

test('a draft from the previous version is carried over', () => {
  ls.setItem('rod-studio:draft:v1', JSON.stringify({ ...meeting('x'), id: undefined }));
  const m = store.openInitialMeeting();
  assert.equal(m.details.committee, SAMPLE_DETAILS.committee);
  assert.equal(m.sources.length, 3);
  assert.equal(ls.getItem('rod-studio:draft:v1'), null);
  assert.equal(store.listMeetings().length, 1);
});

test('when storage is full the save fails loudly and the old draft is kept', () => {
  ls.setItem('rod-studio:draft:v1', JSON.stringify(meeting('x')));
  ls.quota = 100;
  assert.equal(store.saveMeeting(meeting('y')), false);
  assert.equal(store.openInitialMeeting().details.committee, SAMPLE_DETAILS.committee);
  assert.ok(ls.getItem('rod-studio:draft:v1'));
});

test('damaged storage never breaks the app', () => {
  assert.equal(store.reviveMeeting({ details: {} }), null);
  const m = store.reviveMeeting({ details: { committee: 5 }, doc: { paragraphs: [null, { text: 1, subItems: [2] }], participants: 'x' }, sources: [{ status: 'reading' }] })!;
  assert.equal(m.details.committee, '');
  assert.equal(m.doc.paragraphs[0].text, '');
  assert.deepEqual(m.doc.participants, []);
  assert.equal(m.sources[0].status, 'error');
  ls.setItem('rod-studio:meetings:v2', '{broken');
  assert.deepEqual(store.listMeetings(), []);
});

test('a backup restores what is missing, duplicates nothing and overwrites nothing', () => {
  store.saveMeeting(meeting('a'));
  store.saveMeeting({ ...meeting('b'), details: { ...meeting('b').details, committee: 'Finance Committee' } });
  store.saveSettings({ ...store.DEFAULT_SETTINGS, provider: 'groq', apiKey: 'gsk_secret' });
  const json = store.buildBackup();
  assert.doesNotMatch(json, /gsk_secret/);
  assert.deepEqual(store.restoreBackup(json), { added: 0, skipped: 2 });

  store.deleteMeeting('b');
  assert.deepEqual(store.restoreBackup(json), { added: 1, skipped: 1 });
  assert.equal(store.loadMeeting('b')!.details.committee, 'Finance Committee');

  const edited = store.loadMeeting('a')!;
  edited.doc.paragraphs[0].text = 'Edited after the backup.';
  store.saveMeeting(edited);
  assert.deepEqual(store.restoreBackup(json), { added: 1, skipped: 1 });
  assert.equal(store.loadMeeting('a')!.doc.paragraphs[0].text, 'Edited after the backup.');
  assert.equal(store.listMeetings().length, 3);
  assert.deepEqual(store.restoreBackup(json), { added: 0, skipped: 2 }, 'restoring twice adds nothing more');
  assert.throws(() => store.restoreBackup('{}'), /not a ROD Studio backup/);
});

test('only a meeting with nothing in it counts as untouched', () => {
  const blank = store.newMeeting();
  assert.ok(store.isUntouched(blank));
  assert.ok(store.isUntouched({ ...blank, step: 2 }));
  assert.ok(!store.isUntouched({ ...blank, details: { ...blank.details, venue: 'Taj Palace' } }));
  assert.ok(!store.isUntouched({ ...blank, details: { ...blank.details, dateISO: '2026-01-02' } }));
  assert.ok(!store.isUntouched({ ...blank, sources: meeting('a').sources }));
  assert.ok(!store.isUntouched(meeting('a')));
});

test('keys stay with their provider and retired models are replaced', () => {
  ls.setItem('rod-studio:settings:v1', JSON.stringify({ provider: 'anthropic', apiKey: 'sk-ant-1', model: 'claude-sonnet-4-5', visionModel: 'custom-vision' }));
  const s = store.loadSettings();
  assert.equal(s.keys!.anthropic, 'sk-ant-1');
  assert.equal(s.model, '');
  assert.equal(s.visionModel, 'custom-vision');
});

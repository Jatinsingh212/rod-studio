import type { MeetingDetails, RodDoc, RodParagraph } from './types';
import { formatBodyDate, formatHeaderDate, parseDisplayDate, splitBold } from './format';

/**
 * Deterministic checks run on the draft before export. They never change the text: they point the
 * officer at anything that cannot be traced to the sources or that departs from the house style.
 */

export interface ReviewIssue {
  id: string;
  /** "fix" = should not go out like this; "check" = verify against the record. */
  level: 'fix' | 'check';
  title: string;
  detail: string;
  target: { area: 'header' | 'participants' } | { area: 'paragraph'; id: string; index: number };
}

/* ------------------------------------------------------------------ figures */

/** Normalise "1,00,000" / "07" / "7.50" so the same figure always compares equal. */
function normNumber(raw: string): string {
  const s = raw.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : s;
}

const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;

/** Every figure in a text, normalised → as written. */
export function figuresIn(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of (text || '').matchAll(NUMBER_RE)) {
    const raw = m[0].replace(/,+$/, '');
    const key = normNumber(raw);
    if (!out.has(key)) out.set(key, raw);
  }
  return out;
}

function paragraphText(p: RodParagraph): string {
  return [p.text, ...(p.subItems || [])].join('\n').replace(/\*\*/g, '');
}

export function bodyText(doc: RodDoc): string {
  return doc.paragraphs.map(paragraphText).join('\n');
}

/** Figures present in `before` but missing from `after` — used to vet AI revisions. */
export function lostFigures(before: RodDoc, after: RodDoc): string[] {
  const now = figuresIn(bodyText(after));
  return [...figuresIn(bodyText(before))].filter(([k]) => !now.has(k)).map(([, raw]) => raw);
}

/* ------------------------------------------------------------------ meeting date */

/** "Date: …" lines and "held on …", the two ways notes and minutes state when a meeting took place. */
const STATED_DATE_RE = /(?:^[ \t*]*(?:meeting[ \t]+)?date(?:[ \t]+of[ \t]+(?:the[ \t]+)?meeting)?[ \t*]*[:–—-]|\bheld[ \t]+on\b)([^\n]{0,40})/gim;

function parseAnyDate(text: string): string {
  const written = parseDisplayDate(text);
  if (written) return written;
  const m = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/.exec(text); // day first, as written in India
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * Meeting dates the sources state, when none of them is the date in use. Empty when the date is
 * confirmed by a source, or when no source states one.
 */
export function conflictingDates(iso: string, sources: { text: string }[]): string[] {
  const stated = new Set<string>();
  for (const s of sources) {
    for (const m of (s.text || '').matchAll(STATED_DATE_RE)) {
      const d = parseAnyDate(m[1]);
      if (d) stated.add(d);
    }
  }
  return !iso || stated.has(iso) ? [] : [...stated];
}

/* ------------------------------------------------------------------ names */

const NAME_RE = /\b(?:Shri|Smt\.?|Ms\.?|Mrs\.?|Mr\.?|Dr\.?|Prof\.?)\s+((?:[A-Z][\w.'’-]*)(?:\s+[A-Z][\w.'’-]*){0,3})/g;
/** Words that follow a name in running text ("Shri X Joint Secretary") rather than belonging to it. */
const NOT_NAME = /^(?:Joint|Under|Deputy|Assistant|Additional|Special|Secretary|Director|Minister|Chairperson|Department|Ministry)$/;

function nameParts(name: string): string[] {
  return name
    .replace(/^(?:Shri|Smt|Ms|Mrs|Mr|Dr|Prof)\.?\s+/i, '')
    .split(/[\s.]+/)
    .map((w) => w.replace(/[^\p{L}'’-]/gu, ''))
    .filter((w) => w.length >= 3 && !NOT_NAME.test(w));
}

function unknownName(name: string, haystack: string): boolean {
  const parts = nameParts(name);
  return parts.length > 0 && !parts.every((w) => haystack.includes(w.toLowerCase()));
}

/* ------------------------------------------------------------------ style */

const PLACEHOLDER_RE = /\[(?:illegible|\.\.\.|…|tbd|name|date|page\s)[^\]]*\]?|\bTBD\b|\bTBC\b|\bXX+\b|\?\?+/i;
const INFORMAL_RE = /\b(?:We|we|our|ours|us|my|didn['’]t|don['’]t|can['’]t|won['’]t|wasn['’]t|isn['’]t)\b|!/;
/** Scripts the standard PDF fonts cannot draw. */
const NON_LATIN_RE = /[\u0370-\u1DFF\u2E80-\uD7FF\uF900-\uFAFF]/;

function quote(list: string[], max = 6): string {
  const shown = list.slice(0, max).join(', ');
  return list.length > max ? `${shown} and ${list.length - max} more` : shown;
}

export function reviewRod(doc: RodDoc, details: MeetingDetails, sources: { text: string }[]): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const paras = doc.paragraphs.filter((p) => paragraphText(p).trim());
  if (!paras.length) return issues;
  const add = (i: Omit<ReviewIssue, 'id'>) => issues.push({ ...i, id: `${i.title}|${'id' in i.target ? i.target.id : i.target.area}` });
  const para = (p: RodParagraph): ReviewIssue['target'] => ({ area: 'paragraph', id: p.id, index: doc.paragraphs.indexOf(p) + 1 });
  const h = doc.header;

  /* header */
  const blank = (['department', 'ministry', 'event', 'committee', 'date', 'mode'] as const).filter((k) => !h[k].trim());
  if (blank.length) {
    add({ level: 'fix', title: 'Header block is incomplete', detail: `Missing: ${blank.join(', ')}.`, target: { area: 'header' } });
  }
  const iso = parseDisplayDate(h.date);
  if (h.date.trim() && !iso) {
    add({ level: 'check', title: 'Header date is not in house style', detail: `Write it like “8th December 2026”, not “${h.date}”.`, target: { area: 'header' } });
  }
  const otherDates = conflictingDates(iso, sources);
  if (otherDates.length) {
    add({
      level: 'check',
      title: 'The sources give a different meeting date',
      detail: `This draft says ${formatHeaderDate(iso)}; the sources say ${otherDates.slice(0, 3).map(formatHeaderDate).join(' or ')}.`,
      target: { area: 'header' },
    });
  }
  const openingIso = parseDisplayDate(paras[0].text);
  if (iso && openingIso && iso !== openingIso) {
    add({
      level: 'fix',
      title: 'Meeting date does not match',
      detail: `The header says ${formatBodyDate(iso)}; the opening paragraph says ${formatBodyDate(openingIso)}.`,
      target: para(paras[0]),
    });
  }

  /* structure */
  if (!/chairpersonship|chaired by/i.test(paras[0].text)) {
    add({ level: 'check', title: 'Opening does not name the Chairperson', detail: 'Paragraph 1 should say under whose chairpersonship the meeting was held.', target: para(paras[0]) });
  }
  const last = paras[paras.length - 1];
  if (!/vote of thanks/i.test(paragraphText(last))) {
    add({ level: 'check', title: 'No vote of thanks', detail: 'The last paragraph should record the vote of thanks.', target: para(last) });
  }

  /* traceability */
  const sourceText = sources.map((s) => s.text).join('\n');
  const traceable = sourceText.trim().length > 0;
  const known = `${sourceText}\n${Object.values(details).filter(Boolean).join('\n')}`;
  const knownFigures = figuresIn(`${known}\n${h.date}`);
  const knownLower = known.toLowerCase();

  for (const p of paras) {
    const text = paragraphText(p);
    if (traceable) {
      const missing = [...figuresIn(text)].filter(([k]) => !knownFigures.has(k)).map(([, raw]) => raw);
      if (missing.length) {
        add({ level: 'check', title: 'Figures not found in the sources', detail: `Confirm before issue: ${quote(missing)}.`, target: para(p) });
      }
      const names = [...new Set([...text.matchAll(NAME_RE)].map((m) => m[0].replace(/[.,]$/, '')))].filter((n) => unknownName(n, knownLower));
      if (names.length) {
        add({ level: 'check', title: 'Names not found in the sources', detail: `Confirm spelling and attendance: ${quote(names)}.`, target: para(p) });
      }
    }
    const ph = PLACEHOLDER_RE.exec(text);
    if (ph) add({ level: 'fix', title: 'Unfinished text', detail: `Resolve “${ph[0].trim()}” before issue.`, target: para(p) });
    const stray = [p.text, ...(p.subItems || [])].some((t) => splitBold(t).some((s) => s.text.includes('**')));
    if (stray) add({ level: 'fix', title: 'Stray asterisks', detail: 'A bold marker is not closed, so ** will print as typed.', target: para(p) });
    const informal = INFORMAL_RE.exec(text);
    if (informal) {
      add({ level: 'check', title: 'Not in formal third person', detail: `Reword “${informal[0]}”.`, target: para(p) });
    }
    const words = p.text.split(/\s+/).filter(Boolean).length;
    if (words > 180) add({ level: 'check', title: 'Long paragraph', detail: `${words} words; the house style keeps to about 160.`, target: para(p) });
    if (NON_LATIN_RE.test(text)) {
      add({ level: 'fix', title: 'Hindi text will be missing from the PDF', detail: 'Transliterate it, or issue the Word file, which keeps it.', target: para(p) });
    }
  }

  /* participants */
  const people = doc.participants.filter((p) => p.name.trim());
  const at: ReviewIssue['target'] = { area: 'participants' };
  if (!people.length) {
    add({ level: 'check', title: 'No participants listed', detail: 'Add the attendees so the closing table is complete.', target: at });
  } else {
    const seen = new Set<string>();
    const dup = people.filter((p) => {
      const k = p.name.trim().toLowerCase();
      return seen.has(k) || !seen.add(k);
    });
    if (dup.length) add({ level: 'fix', title: 'Participant listed twice', detail: `${quote(dup.map((p) => p.name))}.`, target: at });
    if (!people.some((p) => /chairperson/i.test(p.designation))) {
      add({ level: 'check', title: 'Chairperson not marked', detail: 'Add “(Chairperson)” to the right participant’s designation.', target: at });
    }
    const bare = people.filter((p) => !p.designation.trim());
    if (bare.length) add({ level: 'check', title: 'Designation missing', detail: `${quote(bare.map((p) => p.name))}.`, target: at });
    if (traceable) {
      const odd = people.filter((p) => unknownName(p.name, knownLower));
      if (odd.length) add({ level: 'check', title: 'Participants not found in the sources', detail: `Confirm: ${quote(odd.map((p) => p.name))}.`, target: at });
    }
    if (people.some((p) => NON_LATIN_RE.test(p.name + p.designation))) {
      add({ level: 'fix', title: 'Hindi names will be missing from the PDF', detail: 'Transliterate them, or issue the Word file.', target: at });
    }
  }

  return issues.sort((a, b) => Number(b.level === 'fix') - Number(a.level === 'fix'));
}

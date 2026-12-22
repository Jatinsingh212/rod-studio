import type { MeetingDetails, Participant, RodDoc, RodHeader, RodParagraph } from './types';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "2026-12-08" -> "8th December 2026" (header style) */
export function formatHeaderDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso || '';
  const d = parseInt(m[3], 10);
  const mo = parseInt(m[2], 10) - 1;
  return `${ordinal(d)} ${MONTHS[mo]} ${m[1]}`;
}

/** "2026-12-08" -> "08 December 2026" (body style) */
export function formatBodyDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso || '';
  return `${m[3]} ${MONTHS[parseInt(m[2], 10) - 1]} ${m[1]}`;
}

/** Parse "8th December 2026" / "08 December 2026" / "8 December 2026" -> "2026-12-08" */
export function parseDisplayDate(text: string): string {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})/.exec(text || '');
  if (!m) return '';
  const key = m[2].toLowerCase();
  const idx = key.length < 3 ? -1 : MONTHS.findIndex((x) => x.toLowerCase().startsWith(key.replace(/^sept$/, 'sep')));
  if (idx < 0) return '';
  return `${m[3]}-${String(idx + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function romanLower(n: number): string {
  const map: [number, string][] = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let out = '';
  let x = n;
  for (const [v, s] of map) {
    while (x >= v) {
      out += s;
      x -= v;
    }
  }
  return out;
}

export function uid(prefix = 'p'): string {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`;
}

export interface TextSegment {
  text: string;
  bold: boolean;
}

/** Split "The **logo** options" into segments for rendering bold key topics. */
export function splitBold(text: string): TextSegment[] {
  const out: TextSegment[] = [];
  const re = /\*\*([^*]+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const src = (text || '').replace(/\*\*\s*\*\*/g, '');
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ text: src.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ text: src.slice(last), bold: false });
  return out.length ? out : [{ text: '', bold: false }];
}

export function stripBold(text: string): string {
  return (text || '').replace(/\*\*([^*]+?)\*\*/g, '$1');
}

export function normalizeHeader(h: Partial<RodHeader> | undefined, fallback?: Partial<RodHeader>): RodHeader {
  const f = fallback || {};
  return {
    department: (h?.department || f.department || 'Department of Sports').toString().trim(),
    ministry: (h?.ministry || f.ministry || 'Ministry of Youth Affairs and Sports').toString().trim(),
    event: (h?.event || f.event || 'India Sports Expo 2027').toString().trim(),
    committee: (h?.committee || f.committee || 'Committee Meeting').toString().trim(),
    date: (h?.date || f.date || '').toString().trim(),
    mode: (h?.mode || f.mode || 'Virtual Meeting').toString().trim(),
  };
}

/** Validate + normalise whatever the model returned into a clean RodDoc. */
export function normalizeRod(raw: any, fallbackHeader?: Partial<RodHeader>): RodDoc {
  const src = raw && typeof raw === 'object' ? raw : {};
  const header = normalizeHeader(src.header, fallbackHeader);
  const parasIn: any[] = Array.isArray(src.paragraphs)
    ? src.paragraphs
    : Array.isArray(src.body)
      ? src.body
      : [];
  const paragraphs: RodParagraph[] = parasIn
    .map((p, i) => {
      if (typeof p === 'string') return { id: uid('p'), text: p.trim() };
      const text = String(p?.text ?? p?.paragraph ?? p?.content ?? '').trim();
      let subItems: string[] | undefined;
      const subs = p?.subItems ?? p?.sub_items ?? p?.subitems ?? p?.items;
      if (Array.isArray(subs) && subs.length) {
        subItems = subs
          .map((s: any) => String(typeof s === 'string' ? s : (s?.text ?? '')).replace(/^\s*(?:[ivxlcdm]+|[a-z])[.)]\s*/i, '').trim())
          .filter(Boolean);
        if (!subItems.length) subItems = undefined;
      }
      return subItems ? { id: uid('p'), text, subItems } : { id: uid('p'), text };
    })
    .filter((p) => p.text.length > 0 || (p.subItems && p.subItems.length > 0));
  // If the model appended sub-items as separate paragraphs starting with i., ii., attach them to previous.
  const merged: RodParagraph[] = [];
  for (const p of paragraphs) {
    const m = /^\s*(?:\(?(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)[.)]|[-•])\s+(.*)$/i.exec(p.text);
    if (m && !p.subItems && merged.length && /:$/.test(merged[merged.length - 1].text.trim())) {
      const prev = merged[merged.length - 1];
      prev.subItems = [...(prev.subItems || []), m[1].trim()];
    } else if (p.text.trim() || p.subItems?.length) {
      merged.push(p);
    }
  }
  const partIn: any[] = Array.isArray(src.participants) ? src.participants : [];
  const participants: Participant[] = partIn
    .map((p: any) => ({
      sno: 0,
      name: String(typeof p === 'string' ? p : (p?.name ?? '')).trim(),
      designation: String(typeof p === 'string' ? '' : (p?.designation ?? p?.organisation ?? p?.organization ?? p?.role ?? '')).trim(),
    }))
    .filter((p: Participant) => p.name.length > 0)
    .map((p: Participant, i: number) => ({ ...p, sno: i + 1 }));
  return { header, paragraphs: merged, participants };
}

export function headerFromDetails(d: MeetingDetails): RodHeader {
  return {
    department: d.department.trim() || 'Department of Sports',
    ministry: d.ministry.trim() || 'Ministry of Youth Affairs and Sports',
    event: d.event.trim() || 'India Sports Expo 2027',
    committee: d.committee.trim() || 'Committee Meeting',
    date: formatHeaderDate(d.dateISO) || d.dateISO,
    mode: d.mode.trim() || 'Virtual Meeting',
  };
}

export function emptyRod(): RodDoc {
  return {
    header: {
      department: 'Department of Sports',
      ministry: 'Ministry of Youth Affairs and Sports',
      event: 'India Sports Expo 2027',
      committee: '',
      date: '',
      mode: 'Virtual Meeting',
    },
    paragraphs: [],
    participants: [],
  };
}

/** Plain-text rendering of any RodDoc (used for copy-to-clipboard and fallbacks). */
export function rodToPlainText(doc: RodDoc): string {
  const h = doc.header;
  const lines: string[] = [h.department, h.ministry, h.event, h.committee, `Date: ${h.date}`, `Mode: ${h.mode}`, ''];
  doc.paragraphs.forEach((p, i) => {
    lines.push(`${i + 1} ${stripBold(p.text)}`);
    p.subItems?.forEach((s, j) => lines.push(`\t${romanLower(j + 1)}. ${stripBold(s)}`));
    lines.push('');
  });
  if (doc.participants.length) {
    lines.push('*********', '', 'List of Participants');
    doc.participants.forEach((p) => lines.push(`${p.sno}\t${p.name}\t${p.designation}`));
  }
  return lines.join('\n');
}

/** Rough word count of the body (for UI stats). */
export function bodyWordCount(doc: RodDoc): number {
  return doc.paragraphs.reduce(
    (n, p) => n + stripBold(p.text).split(/\s+/).filter(Boolean).length + (p.subItems || []).reduce((k, s) => k + stripBold(s).split(/\s+/).filter(Boolean).length, 0),
    0,
  );
}

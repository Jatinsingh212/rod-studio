import type { RodDoc, RodParagraph } from '../../shared/types';
import { romanLower } from '../../shared/format';

export interface DiffPart {
  kind: 'same' | 'add' | 'del';
  text: string;
}

/** Longest-common-subsequence table for two token lists. */
function lcs(a: string[], b: string[]): Uint16Array[] {
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
  }
  return t;
}

const words = (s: string): string[] => s.match(/\S+\s*/g) || [];

/** Word-level difference between two texts. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  const ka = a.map((w) => w.trim());
  const kb = b.map((w) => w.trim());
  const t = lcs(ka, kb);
  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && ka[i] === kb[j]) {
      push('same', b[j]);
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || t[i + 1][j] >= t[i][j + 1])) push('del', a[i++]);
    else push('add', b[j++]);
  }
  return out;
}

export function paragraphPlain(p: RodParagraph | undefined): string {
  if (!p) return '';
  return [p.text, ...(p.subItems || []).map((s, i) => `${romanLower(i + 1)}. ${s}`)].join('\n');
}

export interface ParagraphChange {
  before?: RodParagraph;
  after?: RodParagraph;
}

function similarity(a: RodParagraph, b: RodParagraph): number {
  const x = new Set(paragraphPlain(a).toLowerCase().match(/[\p{L}\d]{3,}/gu) || []);
  const y = new Set(paragraphPlain(b).toLowerCase().match(/[\p{L}\d]{3,}/gu) || []);
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return common / Math.min(x.size, y.size);
}

/** Pair the paragraphs of two drafts in order, leaving added and removed ones on their own. */
export function pairParagraphs(before: RodParagraph[], after: RodParagraph[]): ParagraphChange[] {
  const n = before.length;
  const m = after.length;
  const sim = before.map((a) => after.map((b) => similarity(a, b)));
  const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const pair = sim[i][j] >= 0.3 ? sim[i][j] + best[i + 1][j + 1] : -1;
      best[i][j] = Math.max(pair, best[i + 1][j], best[i][j + 1]);
    }
  }
  const out: ParagraphChange[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (sim[i][j] >= 0.3 && best[i][j] === sim[i][j] + best[i + 1][j + 1]) out.push({ before: before[i++], after: after[j++] });
    else if (best[i + 1][j] >= best[i][j + 1]) out.push({ before: before[i++] });
    else out.push({ after: after[j++] });
  }
  while (i < n) out.push({ before: before[i++] });
  while (j < m) out.push({ after: after[j++] });
  return out;
}

export function isChanged(c: ParagraphChange): boolean {
  return paragraphPlain(c.before) !== paragraphPlain(c.after);
}

/** Build the final draft from the accepted changes (by index); everything else keeps its current text. */
export function applyChanges(current: RodDoc, revised: RodDoc, changes: ParagraphChange[], accepted: Set<number>, participants: boolean): RodDoc {
  return {
    ...current,
    paragraphs: changes.flatMap((c, i) => {
      const keep = accepted.has(i) ? c.after && { ...c.after, id: c.before?.id ?? c.after.id } : c.before;
      return keep ? [keep] : [];
    }),
    participants: participants ? revised.participants : current.participants,
    meta: revised.meta,
  };
}

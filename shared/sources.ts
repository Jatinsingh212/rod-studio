/** Helpers that prepare extracted source text for drafting. */

/** Page / slide separators inserted by the extractors and the transcriber. */
const MARKER_LINE = /^[ \t]*(?:={3,}\s*(?:PAGE|SLIDE)\s+\d+\s*={3,}|-{3}\s*Page\s+\d+\s*-{3}|\(no text on this slide\))[ \t]*$/gim;

/** Remove page/slide separators so they can never end up inside a drafted record. */
export function stripMarkers(text: string): string {
  return (text || '')
    .replace(MARKER_LINE, '')
    .replace(/^\[Speaker notes\]\s*/gim, '')
    .replace(/^Presentation title:\s*/gim, '')
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * Share a character budget fairly between sources. Short sources are always sent in full; whatever
 * they leave over is divided between the long ones, so no source is dropped because of its position.
 */
export function allocateBudget(lengths: number[], total: number): number[] {
  const out = lengths.map(() => 0);
  let open = lengths.map((_, i) => i).filter((i) => lengths[i] > 0);
  let left = Math.max(0, total);
  while (open.length) {
    const share = Math.floor(left / open.length);
    const fits = open.filter((i) => lengths[i] <= share);
    if (!fits.length) {
      for (const i of open) out[i] = share;
      break;
    }
    for (const i of fits) {
      out[i] = lengths[i];
      left -= lengths[i];
    }
    open = open.filter((i) => lengths[i] > share);
  }
  return out;
}

/** Shorten text by cutting its middle: decisions, directions and the vote of thanks come at the end. */
export function clipMiddle(text: string, max: number): string {
  if (text.length <= max) return text;
  const omitted = text.length - max;
  const head = Math.ceil(max * 0.6);
  const tail = max - head;
  return `${text.slice(0, head)}\n[... ${omitted.toLocaleString('en-IN')} characters omitted from the middle of this source ...]\n${tail ? text.slice(-tail) : ''}`;
}

export interface Coverage {
  name: string;
  used: number;
  total: number;
}

/** How much of each source fits into the model's budget. */
export function planCoverage(sources: { name: string; text: string }[], total: number): Coverage[] {
  const lengths = sources.map((s) => s.text.trim().length);
  const used = allocateBudget(lengths, total);
  return sources.map((s, i) => ({ name: s.name, used: used[i], total: lengths[i] }));
}

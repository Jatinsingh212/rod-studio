export interface BoldEdit {
  text: string;
  start: number;
  end: number;
}

/** Wrap the selected words in ** (or unwrap them). With no selection, act on the word at the cursor. */
export function toggleBold(value: string, selectionStart: number, selectionEnd: number): BoldEdit {
  let a = selectionStart;
  let b = selectionEnd;
  if (a === b) {
    while (a > 0 && /[^\s*]/.test(value[a - 1])) a--;
    while (b < value.length && /[^\s*]/.test(value[b])) b++;
  }
  while (a < b && /\s/.test(value[a])) a++;
  while (b > a && /\s/.test(value[b - 1])) b--;
  if (a === b) return { text: value, start: selectionStart, end: selectionEnd };
  const picked = value.slice(a, b);
  if (value.slice(Math.max(0, a - 2), a) === '**' && value.slice(b, b + 2) === '**') {
    return { text: value.slice(0, a - 2) + picked + value.slice(b + 2), start: a - 2, end: b - 2 };
  }
  const clean = picked.replace(/\*\*/g, '');
  if (/^\*\*[^*]+\*\*$/.test(picked)) return { text: value.slice(0, a) + clean + value.slice(b), start: a, end: a + clean.length };
  return { text: `${value.slice(0, a)}**${clean}**${value.slice(b)}`, start: a + 2, end: a + 2 + clean.length };
}

/** "Date: 8th December 2026" with the ordinal suffix as a regular superscript, as in the exemplar. */
export function DateLine({ date }: { date: string }) {
  const m = /^(\d+)(st|nd|rd|th)(.*)$/i.exec((date || '').trim());
  if (!m) return <>Date: {date || '—'}</>;
  return (
    <>
      Date: {m[1]}
      <sup className="ordinal">{m[2]}</sup>
      {m[3]}
    </>
  );
}

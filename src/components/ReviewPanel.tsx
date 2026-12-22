import { useState } from 'react';
import type { ReviewIssue } from '../../shared/review';
import { IconAlert, IconCheck, IconChevron, IconInfo } from './icons';

interface ReviewPanelProps {
  issues: ReviewIssue[];
  /** False when there is no source text to compare against. */
  traceable: boolean;
  onGo: (target: ReviewIssue['target']) => void;
}

function where(t: ReviewIssue['target']): string {
  return t.area === 'paragraph' ? `Paragraph ${t.index}` : t.area === 'header' ? 'Header' : 'Participants';
}

export function ReviewPanel({ issues, traceable, onGo }: ReviewPanelProps) {
  const [open, setOpen] = useState(true);
  const fixes = issues.filter((i) => i.level === 'fix').length;
  const checks = issues.length - fixes;
  const summary = [fixes ? `${fixes} to fix` : '', checks ? `${checks} to check` : ''].filter(Boolean).join(', ');

  return (
    <section className="panel review" aria-label="Review before export">
      <button type="button" className="review-head" onClick={() => setOpen((v) => !v)} aria-expanded={open} disabled={!issues.length}>
        <h2>Before you export</h2>
        <span className={`review-sum${fixes ? ' fix' : issues.length ? ' check' : ' ok'}`}>
          {issues.length ? summary : <><IconCheck size={13} /> Nothing to flag</>}
        </span>
        {issues.length > 0 && <IconChevron size={16} className={open ? 'open' : ''} />}
      </button>
      {open && issues.length > 0 && (
        <ul className="review-list">
          {issues.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onGo(i.target)}>
                {i.level === 'fix' ? <IconAlert size={15} className="fix" /> : <IconInfo size={15} className="check" />}
                <span>
                  <strong>{i.title}</strong> {i.detail}
                </span>
                <span className="review-where">{where(i.target)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!traceable && <p className="review-note">Figures and names are compared with your sources. This meeting has no source text, so only the style was checked.</p>}
    </section>
  );
}

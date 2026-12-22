import { useEffect, useMemo, useRef, useState } from 'react';
import type { AIStatus, AISettings, RodDoc } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { bodyWordCount } from '../../shared/format';
import { lostFigures } from '../../shared/review';
import { refineRod } from '../lib/ai';
import { applyChanges, diffWords, isChanged, pairParagraphs, paragraphPlain, type ParagraphChange } from '../lib/diff';
import { effectiveModel, isAbort, providerReady } from '../lib/providers';
import { Modal } from './Modal';
import { IconAlert, IconInfo } from './icons';

const QUICK: { label: string; instruction: string }[] = [
  { label: 'Tighten & polish', instruction: 'Tighten and polish the language for clarity and concision while keeping every fact, figure and name.' },
  { label: 'More formal tone', instruction: 'Make the tone more formal and impersonal, consistent with the exemplar Record of Discussion.' },
  { label: 'Shorten by ~15%', instruction: 'Shorten the draft by about 15% without losing any facts, figures, names or decisions.' },
  { label: 'Bold key topics', instruction: 'Ensure every substantive paragraph has a short bold **key topic** phrase (2–6 words) at first mention, and remove any other bold or markdown.' },
  { label: 'Fix flow & closing', instruction: 'Improve the transitions between paragraphs and make the opening paragraph and the vote of thanks consistent with the exemplar.' },
];

interface RefineModalProps {
  doc: RodDoc;
  settings: AISettings;
  aiStatus: AIStatus | null;
  onClose: () => void;
  onOpenSettings: () => void;
  onRefined: (doc: RodDoc) => void;
}

function Change({ change }: { change: ParagraphChange }) {
  const parts = useMemo(() => diffWords(paragraphPlain(change.before), paragraphPlain(change.after)), [change]);
  return (
    <p className="diff-text">
      {parts.map((p, i) => (p.kind === 'add' ? <ins key={i}>{p.text}</ins> : p.kind === 'del' ? <del key={i}>{p.text}</del> : <span key={i}>{p.text}</span>))}
    </p>
  );
}

export function RefineModal({ doc, settings, aiStatus, onClose, onOpenSettings, onRefined }: RefineModalProps) {
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [revised, setRevised] = useState<RodDoc | null>(null);
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  const [takePeople, setTakePeople] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const ready = providerReady(settings, aiStatus);
  const model = effectiveModel(settings, aiStatus, false);
  const providerLabel = PROVIDER_META[settings.provider].shortLabel;

  const changes = useMemo(() => (revised ? pairParagraphs(doc.paragraphs, revised.paragraphs) : []), [doc, revised]);
  const changed = changes.map((c, i) => ({ c, i })).filter(({ c }) => isChanged(c));
  const people = (d: RodDoc) => d.participants.map((p) => `${p.name} — ${p.designation}`).join('\n');
  const peopleChanged = !!revised && people(doc) !== people(revised);
  const result = revised ? applyChanges(doc, revised, changes, accepted, takePeople) : null;
  const lost = result ? lostFigures(doc, result) : [];

  const run = async () => {
    if (running || !instruction.trim()) return;
    setError('');
    setRunning(true);
    setProgress('Sending the draft for revision…');
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const res = await refineRod({ doc, instruction, settings, aiStatus, signal: ctl.signal, onProgress: setProgress });
      const pairs = pairParagraphs(doc.paragraphs, res.doc.paragraphs);
      setAccepted(new Set(pairs.flatMap((c, i) => (isChanged(c) ? [i] : []))));
      setTakePeople(false);
      setRevised(res.doc);
    } catch (e: any) {
      if (!isAbort(e)) setError(e?.message || 'Refinement failed.');
    } finally {
      setRunning(false);
    }
  };

  const toggle = (i: number) =>
    setAccepted((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  if (revised && result) {
    const count = accepted.size + (takePeople ? 1 : 0);
    const total = changed.length + (peopleChanged ? 1 : 0);
    return (
      <Modal
        title="Review the changes"
        subtitle={`Nothing has been changed yet. Untick anything you do not want. Length: ${bodyWordCount(doc).toLocaleString('en-IN')} → ${bodyWordCount(result).toLocaleString('en-IN')} words.`}
        size="lg"
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRevised(null)}>
              Back
            </button>
            <div className="grow" />
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Keep current draft
            </button>
            <button type="button" className="btn btn-primary" disabled={count === 0} onClick={() => onRefined(result)}>
              {count === total ? 'Apply all changes' : `Apply ${count} of ${total}`}
            </button>
          </>
        }
      >
        {lost.length > 0 && (
          <div className="note note-warn">
            <IconAlert size={15} />
            <div>
              <strong>Figures that would disappear:</strong> {lost.join(', ')}. Untick the paragraph if they should stay.
            </div>
          </div>
        )}
        {total === 0 && <p className="panel-note">The model returned the draft unchanged. Go back and try a more specific instruction.</p>}
        <div className="diff-list">
          {changed.map(({ c, i }) => {
            const no = c.before ? doc.paragraphs.indexOf(c.before) + 1 : 0;
            return (
              <label className={`diff-item${accepted.has(i) ? '' : ' off'}`} key={i}>
                <input type="checkbox" checked={accepted.has(i)} onChange={() => toggle(i)} />
                <div>
                  <span className="diff-title">{!c.after ? `Paragraph ${no} removed` : c.before ? `Paragraph ${no}` : 'New paragraph'}</span>
                  <Change change={c} />
                </div>
              </label>
            );
          })}
          {peopleChanged && (
            <label className={`diff-item${takePeople ? '' : ' off'}`}>
              <input type="checkbox" checked={takePeople} onChange={() => setTakePeople((v) => !v)} />
              <div>
                <span className="diff-title">List of Participants</span>
                <p className="diff-text">
                  {diffWords(people(doc), people(revised)).map((p, i) =>
                    p.kind === 'add' ? <ins key={i}>{p.text}</ins> : p.kind === 'del' ? <del key={i}>{p.text}</del> : <span key={i}>{p.text}</span>,
                  )}
                </p>
              </div>
            </label>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="Refine draft"
      subtitle="Describe a revision. You will see every change before it is applied."
      onClose={onClose}
      busy={running}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => (running ? abort.current?.abort() : onClose())}>
            {running ? 'Stop' : 'Cancel'}
          </button>
          <div className="grow" />
          <button type="button" className="btn btn-primary" onClick={run} disabled={running || !ready.ok || !instruction.trim()}>
            {running && <span className="spinner xs light" />}
            {running ? 'Refining…' : 'Suggest changes'}
          </button>
        </>
      }
    >
      {ready.ok ? (
        <p className="modal-meta">
          Revising with {providerLabel} · <code>{model || 'default'}</code>.
        </p>
      ) : (
        <div className="note note-warn">
          <IconInfo size={15} />
          <div>
            <strong>AI refinement is not configured.</strong> {ready.reason}
            <div className="note-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenSettings}>
                Open settings
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="field">
        <span className="field-label">Quick revisions</span>
        <div className="quick-list">
          {QUICK.map((q) => (
            <button
              key={q.label}
              type="button"
              className={`quick-item${instruction === q.instruction ? ' active' : ''}`}
              onClick={() => setInstruction(q.instruction)}
              disabled={running}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="refine-instruction">Instruction</label>
        <textarea
          id="refine-instruction"
          className="textarea"
          rows={3}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="e.g. Merge paragraphs 6 and 7, and soften the claim about the venue in paragraph 4."
          disabled={running}
        />
      </div>

      {running && (
        <div className="progress" role="status" aria-live="polite">
          <div className="progress-head">
            <span className="spinner" />
            <span>Refining the draft…</span>
          </div>
          <div className="progress-msg">{progress || 'Working…'}</div>
          <div className="progress-track">
            <span />
          </div>
        </div>
      )}

      {error && (
        <div className="note note-error" role="alert">
          <IconAlert size={15} />
          <div>
            <strong>Refinement failed.</strong> {error}
          </div>
        </div>
      )}
    </Modal>
  );
}

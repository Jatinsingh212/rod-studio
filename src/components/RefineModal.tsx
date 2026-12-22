import { useState } from 'react';
import type { AIStatus, AISettings, RodDoc } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { refineRod } from '../lib/ai';
import { effectiveModel, providerReady } from '../lib/providers';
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
  open: boolean;
  doc: RodDoc;
  settings: AISettings;
  aiStatus: AIStatus | null;
  onClose: () => void;
  onOpenSettings: () => void;
  onRefined: (doc: RodDoc, model: string) => void;
}

export function RefineModal({ open, doc, settings, aiStatus, onClose, onOpenSettings, onRefined }: RefineModalProps) {
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const ready = providerReady(settings, aiStatus);
  const model = effectiveModel(settings, aiStatus, false);
  const providerLabel = PROVIDER_META[settings.provider].shortLabel;

  if (!open) return null;

  const run = async () => {
    if (running || !instruction.trim()) return;
    setError('');
    setRunning(true);
    setProgress('Sending the draft for revision…');
    try {
      const res = await refineRod({ doc, instruction, settings, aiStatus, onProgress: setProgress });
      onRefined(res.doc, res.model);
    } catch (e: any) {
      setError(e?.message || 'Refinement failed.');
      setRunning(false);
    }
  };

  return (
    <Modal
      title="Refine draft"
      subtitle="Apply a targeted revision to the whole draft."
      onClose={onClose}
      busy={running}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={running}>
            Cancel
          </button>
          <div className="grow" />
          <button type="button" className="btn btn-primary" onClick={run} disabled={running || !ready.ok || !instruction.trim()}>
            {running && <span className="spinner xs light" />}
            {running ? 'Refining…' : 'Apply revision'}
          </button>
        </>
      }
    >
      {ready.ok ? (
        <p className="modal-meta">
          Revising with {providerLabel} · <code>{model || 'default'}</code>. Facts, figures and paragraph order are kept
          unless your instruction says otherwise.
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

import { useMemo, useState } from 'react';
import type { AIStatus, AISettings, MeetingDetails, RodDoc, SourceItem } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { formatHeaderDate } from '../../shared/format';
import { generateRod } from '../lib/ai';
import { effectiveModel, providerReady } from '../lib/providers';
import { Modal } from './Modal';
import { IconAlert, IconInfo } from './icons';

interface GenerateModalProps {
  open: boolean;
  details: MeetingDetails;
  sources: SourceItem[];
  settings: AISettings;
  aiStatus: AIStatus | null;
  doc: RodDoc;
  onClose: () => void;
  onOpenSettings: () => void;
  onGenerated: (doc: RodDoc, info: { generatedBy: 'ai' | 'offline'; model?: string }) => void;
}

export function GenerateModal({
  open,
  details,
  sources,
  settings,
  aiStatus,
  doc,
  onClose,
  onOpenSettings,
  onGenerated,
}: GenerateModalProps) {
  const [instructions, setInstructions] = useState(details.extraInstructions || '');
  const [running, setRunning] = useState<null | 'ai' | 'offline'>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const usable = useMemo(() => sources.filter((s) => s.text.trim().length > 0), [sources]);
  const totalChars = usable.reduce((n, s) => n + s.text.trim().length, 0);
  const ready = providerReady(settings, aiStatus);
  const model = effectiveModel(settings, aiStatus, false);
  const providerLabel = PROVIDER_META[settings.provider].shortLabel;
  const hasDraft = doc.paragraphs.some((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim()));
  const dateLabel = formatHeaderDate(details.dateISO) || details.dateISO;

  if (!open) return null;

  const run = async (forceOffline: boolean) => {
    if (running) return;
    setError('');
    setRunning(forceOffline ? 'offline' : 'ai');
    setProgress(forceOffline ? 'Composing from your sources…' : 'Preparing the request…');
    try {
      const res = await generateRod({
        details,
        sources,
        instructions,
        settings,
        aiStatus,
        forceOffline,
        onProgress: setProgress,
      });
      onGenerated(res.doc, { generatedBy: res.generatedBy, model: res.model });
    } catch (e: any) {
      setError(e?.message || 'Drafting failed.');
      setRunning(null);
    }
  };

  return (
    <Modal
      title="Generate draft"
      subtitle="Draft the Record of Discussion from your meeting details and sources."
      onClose={onClose}
      busy={!!running}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={!!running}>
            Cancel
          </button>
          <div className="grow" />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => run(true)}
            disabled={!!running || usable.length === 0}
            title="Reformat an existing RoD or compose a plain draft from notes without AI"
          >
            {running === 'offline' && <span className="spinner xs" />}
            Compose offline
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => run(false)}
            disabled={!!running || !ready.ok || usable.length === 0}
          >
            {running === 'ai' && <span className="spinner xs light" />}
            {running === 'ai' ? 'Drafting…' : 'Draft with AI'}
          </button>
        </>
      }
    >
      <dl className="kv">
        <div>
          <dt>Meeting</dt>
          <dd>
            {details.committee || 'Committee meeting'}
            <span className="kv-sub">
              {dateLabel} · {details.mode}
            </span>
          </dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd>
            {usable.length} of {sources.length} with text
            <span className="kv-sub">{totalChars.toLocaleString('en-IN')} characters</span>
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>
            <code>{model || 'default'}</code>
            <span className="kv-sub">{providerLabel}</span>
          </dd>
        </div>
      </dl>

      {usable.length === 0 && (
        <div className="note note-warn">
          <IconAlert size={15} />
          <div>No source text yet. Add files or paste notes in Sources first.</div>
        </div>
      )}

      {usable.length > 0 && !ready.ok && (
        <div className="note note-warn">
          <IconInfo size={15} />
          <div>
            <strong>AI drafting is not configured.</strong> {ready.reason}
            <div className="note-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenSettings}>
                Open settings
              </button>
            </div>
          </div>
        </div>
      )}

      {usable.length > 0 && ready.ok && settings.provider === 'groq' && (
        <div className="note note-muted">
          <IconInfo size={15} />
          <div>
            Groq&apos;s free tier allows 8,000 tokens per minute. Sources are trimmed to about 12,000 characters and the
            long exemplar is omitted to fit the limit.
          </div>
        </div>
      )}

      {hasDraft && (
        <div className="note note-muted">
          <IconInfo size={15} />
          <div>This replaces the current draft. Meeting details and sources are kept.</div>
        </div>
      )}

      <div className="field">
        <label htmlFor="gen-instructions">
          Instructions <span className="opt">optional</span>
        </label>
        <textarea
          id="gen-instructions"
          className="textarea"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="e.g. Emphasise the curtain raiser; treat budget figures as proposals."
          disabled={!!running}
        />
      </div>

      {running && (
        <div className="progress" role="status" aria-live="polite">
          <div className="progress-head">
            <span className="spinner" />
            <span>{running === 'offline' ? 'Composing offline draft…' : 'Drafting the Record of Discussion…'}</span>
          </div>
          <div className="progress-msg">{progress || 'Working…'}</div>
          <div className="progress-track">
            <span />
          </div>
          {running === 'ai' && <p className="progress-hint">Usually 20–90 seconds, depending on the model and source length.</p>}
        </div>
      )}

      {error && (
        <div className="note note-error" role="alert">
          <IconAlert size={15} />
          <div>
            <strong>Drafting failed.</strong> {error}
            <div className="note-actions">
              <span className="note-hint">Try again, switch provider in Settings, or compose offline.</span>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

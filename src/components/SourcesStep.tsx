import { useMemo, useRef, useState, type Dispatch, type DragEvent, type SetStateAction } from 'react';
import type { AIStatus, AISettings, SourceItem, SourceKind } from '../../shared/types';
import { uid } from '../../shared/format';
import { addFiles, transcribeSource } from '../lib/extract';
import { visionReady } from '../lib/providers';
import type { ToastMessage } from '../types';
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconInfo,
  IconPlus,
  IconScan,
  IconTrash,
  IconUpload,
} from './icons';

interface SourcesStepProps {
  sources: SourceItem[];
  setSources: Dispatch<SetStateAction<SourceItem[]>>;
  settings: AISettings;
  aiStatus: AIStatus | null;
  onToast: (kind: ToastMessage['kind'], text: string) => void;
  onBack: () => void;
  onNext: () => void;
  onLoadSample: () => void;
  onOpenSettings: () => void;
}

const KIND_LABEL: Record<SourceKind, string> = {
  pdf: 'PDF',
  pptx: 'PPTX',
  docx: 'DOCX',
  image: 'IMAGE',
  text: 'TEXT',
  unknown: 'FILE',
};

function effectiveStatus(s: SourceItem): SourceItem['status'] {
  if (s.text.trim()) return 'ready';
  if (s.status === 'error') return 'error';
  if (s.kind === 'image' || s.needsOcr) return 'needs-ocr';
  return s.status === 'ready' ? 'empty' : s.status;
}

const STATUS_LABEL: Record<SourceItem['status'], string> = {
  ready: 'Ready',
  'needs-ocr': 'Needs transcription',
  transcribing: 'Transcribing',
  error: 'Failed',
  empty: 'No text',
};

function rowsFor(text: string): number {
  const lines = (text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 105)), 0);
  return Math.max(4, Math.min(16, lines + 1));
}

export function SourcesStep({
  sources,
  setSources,
  settings,
  aiStatus,
  onToast,
  onBack,
  onNext,
  onLoadSample,
  onOpenSettings,
}: SourcesStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [transcribe, setTranscribe] = useState<{ id: string; msg: string } | null>(null);

  const vision = useMemo(() => visionReady(settings, aiStatus), [settings, aiStatus]);
  const withText = sources.filter((s) => s.text.trim().length > 0).length;
  const needOcr = sources.filter((s) => !s.text.trim() && (s.kind === 'image' || s.needsOcr)).length;
  const totalChars = sources.reduce((n, s) => n + s.text.trim().length, 0);

  const handleFiles = async (list: File[]) => {
    if (!list.length || busy) return;
    setBusy(true);
    try {
      const items = await addFiles(list);
      setSources((prev) => [...prev, ...items]);
      const need = items.filter((i) => i.status === 'needs-ocr').length;
      const errs = items.filter((i) => i.status === 'error').length;
      onToast(
        errs && !need ? 'error' : 'info',
        `Added ${items.length} file${items.length === 1 ? '' : 's'}${need ? ` · ${need} need transcription` : ''}${errs ? ` · ${errs} could not be read` : ''}.`,
      );
    } catch (e: any) {
      onToast('error', e?.message || 'Could not add the files.');
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(Array.from(e.dataTransfer.files || []));
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragging) setDragging(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const addPasted = () => {
    const n = sources.filter((s) => s.pasted).length + 1;
    const item: SourceItem = {
      id: uid('s'),
      name: `Pasted notes ${n}`,
      kind: 'text',
      text: '',
      status: 'empty',
      pasted: true,
    };
    setSources((prev) => [item, ...prev]);
  };

  const removeSource = (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id));
  };

  const updateText = (id: string, text: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, text, chars: text.length, status: text.trim() ? 'ready' : s.status === 'ready' ? 'empty' : s.status } : s)),
    );
  };

  const handleTranscribe = async (s: SourceItem) => {
    if (transcribe) return;
    setTranscribe({ id: s.id, msg: 'Preparing…' });
    try {
      const text = await transcribeSource(s, settings, aiStatus, (msg) => setTranscribe({ id: s.id, msg }));
      if (!text) {
        onToast('error', 'Empty transcription. Try a clearer image, or type the key points.');
        return;
      }
      setSources((prev) =>
        prev.map((x) => (x.id === s.id ? { ...x, text, chars: text.length, status: 'ready', error: undefined } : x)),
      );
      onToast('success', `Transcribed “${s.name}”.`);
    } catch (e: any) {
      onToast('error', e?.message || 'Transcription failed.');
    } finally {
      setTranscribe(null);
    }
  };

  return (
    <section className="step-panel">
      <div className="page-head">
        <div>
          <h1>Sources</h1>
          <p className="page-sub">Minutes, decks, transcripts, or photos of handwritten notes.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" onClick={addPasted}>
            <IconPlus size={15} /> Paste notes
          </button>
        </div>
      </div>

      <div
        className={`dropzone${dragging ? ' dragging' : ''}${busy ? ' busy' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !busy) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        aria-label="Upload meeting files"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.pptx,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.vtt,.srt,.png,.jpg,.jpeg,.webp,.gif,.bmp,.heic,.heif"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            void handleFiles(files);
          }}
        />
        <div className="drop-icon">{busy ? <span className="spinner" /> : <IconUpload size={18} />}</div>
        <div className="drop-copy">
          <div className="drop-title">{busy ? 'Extracting text…' : 'Drop files or click to browse'}</div>
          <div className="drop-sub">PDF (including scanned) · PPTX · DOCX · TXT / MD · JPG, PNG, WEBP — up to 12 files, 25 MB each</div>
        </div>
      </div>

      {sources.length === 0 && !busy && (
        <p className="sources-empty">
          No sources yet, or{' '}
          <button type="button" className="link-btn" onClick={onLoadSample}>
            load the sample meeting
          </button>
          .
        </p>
      )}

      {sources.length > 0 && (
        <div className="sources-bar">
          <span>
            {withText} of {sources.length} source{sources.length === 1 ? '' : 's'} with text
          </span>
          {needOcr > 0 && <span className="warn-text">{needOcr} need transcription</span>}
          <span>{totalChars.toLocaleString('en-IN')} characters</span>
        </div>
      )}

      <div className="source-list">
        {sources.map((s) => {
          const st = effectiveStatus(s);
          const isTranscribing = transcribe?.id === s.id;
          const chars = s.text.trim().length;
          const metaBits = [
            s.pages ? `${s.pages} page${s.pages === 1 ? '' : 's'}` : '',
            s.slides ? `${s.slides} slide${s.slides === 1 ? '' : 's'}` : '',
            s.pasted ? 'typed / pasted' : '',
            chars ? `${chars.toLocaleString('en-IN')} characters` : '',
          ].filter(Boolean);
          return (
            <article className={`source-card status-${st}`} key={s.id}>
              <div className="source-head">
                <span className="kind-badge">{KIND_LABEL[s.kind] || 'FILE'}</span>
                <div className="source-title">
                  <div className="source-name" title={s.name}>
                    {s.name}
                  </div>
                  {metaBits.length > 0 && <div className="source-meta">{metaBits.join(' · ')}</div>}
                </div>
                <span className={`source-status st-${isTranscribing ? 'transcribing' : st}`}>
                  {isTranscribing ? <span className="spinner xs" /> : <span className="status-dot" />}
                  {isTranscribing ? 'Transcribing' : STATUS_LABEL[st]}
                </span>
                <div className="source-actions">
                  {(s.kind === 'image' || s.needsOcr) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleTranscribe(s)}
                      disabled={!!transcribe}
                    >
                      {isTranscribing ? <span className="spinner xs" /> : <IconScan size={14} />}
                      {isTranscribing ? 'Working…' : s.text.trim() ? 'Re-transcribe' : 'Transcribe'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => removeSource(s.id)}
                    aria-label={`Remove ${s.name}`}
                    title="Remove source"
                    disabled={isTranscribing}
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
              </div>

              {s.kind === 'image' && s.previewUrl && (
                <div className="source-thumb">
                  <img src={s.previewUrl} alt={`Preview of ${s.name}`} />
                </div>
              )}

              {isTranscribing && transcribe && (
                <div className="transcribe-progress" role="status">
                  <span className="spinner xs" /> {transcribe.msg}
                </div>
              )}

              {st === 'needs-ocr' && !s.text.trim() && !isTranscribing && (
                <div className="note note-warn">
                  <IconInfo size={15} />
                  <div>
                    {s.kind === 'image' ? 'Image not transcribed yet. ' : 'Scanned PDF with no text layer. '}
                    {vision.ok
                      ? 'Transcribe it, or type the key points below.'
                      : 'Transcription needs a vision model — set one in Settings, or type the key points below.'}
                    {!vision.ok && (
                      <>
                        {' '}
                        <button type="button" className="link-btn" onClick={onOpenSettings}>
                          Settings
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {st === 'error' && s.error && (
                <div className="note note-error">
                  <IconAlert size={15} />
                  <div>{s.error}</div>
                </div>
              )}

              {st === 'empty' && !s.text.trim() && (
                <div className="note note-muted">
                  <IconInfo size={15} />
                  <div>No text yet — type or paste it below.</div>
                </div>
              )}

              <textarea
                className="textarea source-text"
                rows={rowsFor(s.text)}
                value={s.text}
                spellCheck={false}
                placeholder={
                  s.kind === 'image'
                    ? 'Transcribed notes appear here, or type what the image says…'
                    : s.pasted
                      ? 'Paste transcript, minutes or notes…'
                      : 'Extracted text appears here. Edit or trim as needed…'
                }
                onChange={(e) => updateText(s.id, e.target.value)}
                aria-label={`Text of ${s.name}`}
              />
            </article>
          );
        })}
      </div>

      <div className="step-actions">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <IconArrowLeft size={15} /> Back
        </button>
        <div className="step-actions-right">
          {sources.length > 0 && withText === 0 && (
            <span className="hint warn-text">Add or transcribe at least one source with text.</span>
          )}
          <button type="button" className="btn btn-primary" onClick={onNext}>
            Draft &amp; export <IconArrowRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type SetStateAction } from 'react';
import type { MeetingDetails, RodDoc, RodHeader, RodParagraph, SourceItem } from '../../shared/types';
import { bodyWordCount, headerFromDetails, romanLower, rodToPlainText, uid } from '../../shared/format';
import { conflictingDates, reviewRod, type ReviewIssue } from '../../shared/review';
import { api, downloadBlob } from '../lib/api';
import { toggleBold } from '../lib/bold';
import type { ShowToast } from '../types';
import { ReviewPanel } from './ReviewPanel';
import { RodPreview } from './RodPreview';
import {
  IconBold,
  IconRedo,
  IconUndo,
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconCopy,
  IconDownload,
  IconFilePlus,
  IconInfo,
  IconFileText,
  IconMinus,
  IconPen,
  IconPlus,
  IconPrinter,
  IconTrash,
  IconX,
} from './icons';

interface EditorStepProps {
  doc: RodDoc;
  /** Pass a key when called from a text field, so typing undoes in sensible steps. */
  setDoc: (action: SetStateAction<RodDoc>, key?: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  details: MeetingDetails;
  sources: SourceItem[];
  onBack: () => void;
  onOpenGenerate: () => void;
  onOpenRefine: () => void;
  onToast: ShowToast;
}

const ZOOM_MIN = 0.45;
const ZOOM_MAX = 1.15;
const PAPER_W = 816;

function rowsFor(text: string, min = 2, max = 14, cpl = 76): number {
  const lines = (text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / cpl)), 0);
  return Math.max(min, Math.min(max, lines));
}

function clampZoom(z: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z * 100) / 100));
}

export function EditorStep({
  doc,
  setDoc,
  undo,
  redo,
  canUndo,
  canRedo,
  details,
  sources,
  onBack,
  onOpenGenerate,
  onOpenRefine,
  onToast,
}: EditorStepProps) {
  const [exporting, setExporting] = useState<'docx' | 'pdf' | null>(null);
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(0.8);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const shellRef = useRef<HTMLDivElement>(null);
  const userZoomed = useRef(false);

  const fitZoom = useCallback(() => {
    const el = shellRef.current;
    if (!el) return;
    const w = el.clientWidth - 48;
    if (w > 0) setZoom(clampZoom(w / PAPER_W));
  }, []);

  useEffect(() => {
    fitZoom();
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!userZoomed.current) fitZoom();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitZoom]);

  // Re-fit when switching back to the preview on narrow screens.
  useEffect(() => {
    if (view === 'preview') {
      const t = window.setTimeout(fitZoom, 30);
      return () => window.clearTimeout(t);
    }
  }, [view, fitZoom]);

  const changeZoom = (delta: number) => {
    userZoomed.current = true;
    setZoom((z) => clampZoom(z + delta));
  };

  const handleFit = () => {
    userZoomed.current = false;
    fitZoom();
  };

  /* ---------------- doc mutations ---------------- */
  const updateHeader = (patch: Partial<RodHeader>) =>
    setDoc((d) => ({ ...d, header: { ...d.header, ...patch } }), `header:${Object.keys(patch)[0]}`);

  const updatePara = (id: string, patch: Partial<RodParagraph>) =>
    setDoc((d) => ({ ...d, paragraphs: d.paragraphs.map((p) => (p.id === id ? { ...p, ...patch } : p)) }), `para:${id}`);

  /** Add an empty paragraph after `afterId` (or at the end) and put the cursor in it. */
  const addPara = (afterId?: string) => {
    const id = uid('p');
    setDoc((d) => {
      const at = afterId ? d.paragraphs.findIndex((p) => p.id === afterId) + 1 : d.paragraphs.length;
      return { ...d, paragraphs: [...d.paragraphs.slice(0, at), { id, text: '' }, ...d.paragraphs.slice(at)] };
    });
    window.setTimeout(() => document.getElementById(`para-${id}`)?.focus(), 0);
  };

  const removePara = (id: string) => {
    const no = doc.paragraphs.findIndex((p) => p.id === id) + 1;
    setDoc((d) => ({ ...d, paragraphs: d.paragraphs.filter((p) => p.id !== id) }));
    onToast('info', `Paragraph ${no} deleted.`, { label: 'Undo', run: undo });
  };

  const boldPara = (id: string) => {
    const el = document.getElementById(`para-${id}`) as HTMLTextAreaElement | null;
    if (!el) return;
    const next = toggleBold(el.value, el.selectionStart, el.selectionEnd);
    if (next.text !== el.value) updatePara(id, { text: next.text });
    el.focus();
    window.setTimeout(() => el.setSelectionRange(next.start, next.end), 0);
  };

  const onParaKey = (id: string) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      boldPara(id);
    }
  };

  const movePara = (id: string, dir: -1 | 1) =>
    setDoc((d) => {
      const i = d.paragraphs.findIndex((p) => p.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= d.paragraphs.length) return d;
      const arr = [...d.paragraphs];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...d, paragraphs: arr };
    });

  const addSub = (id: string) =>
    setDoc((d) => ({
      ...d,
      paragraphs: d.paragraphs.map((p) => (p.id === id ? { ...p, subItems: [...(p.subItems || []), ''] } : p)),
    }));

  const updateSub = (id: string, idx: number, text: string) =>
    setDoc((d) => ({
      ...d,
      paragraphs: d.paragraphs.map((p) =>
        p.id === id ? { ...p, subItems: (p.subItems || []).map((s, i) => (i === idx ? text : s)) } : p,
      ),
    }), `sub:${id}:${idx}`);

  const removeSub = (id: string, idx: number) =>
    setDoc((d) => ({
      ...d,
      paragraphs: d.paragraphs.map((p) => {
        if (p.id !== id) return p;
        const next = (p.subItems || []).filter((_, i) => i !== idx);
        return next.length ? { ...p, subItems: next } : { id: p.id, text: p.text };
      }),
    }));

  const addParticipant = () =>
    setDoc((d) => ({
      ...d,
      participants: [...d.participants, { sno: d.participants.length + 1, name: '', designation: '' }],
    }));

  const updateParticipant = (idx: number, patch: { name?: string; designation?: string }) =>
    setDoc((d) => ({
      ...d,
      participants: d.participants.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }), `person:${idx}:${Object.keys(patch)[0]}`);

  const removeParticipant = (idx: number) =>
    setDoc((d) => ({
      ...d,
      participants: d.participants.filter((_, i) => i !== idx).map((p, i) => ({ ...p, sno: i + 1 })),
    }));

  /* ---------------- export ---------------- */
  const hasContent =
    doc.paragraphs.some((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim())) ||
    doc.participants.some((p) => p.name.trim());

  const handleExport = async (kind: 'docx' | 'pdf') => {
    if (exporting) return;
    if (!doc.paragraphs.some((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim()))) {
      onToast('error', 'Add at least one paragraph before exporting.');
      return;
    }
    setExporting(kind);
    try {
      const { blob, filename } = await api.exportDoc(kind, doc);
      downloadBlob(blob, filename);
      const fixes = issues.filter((i) => i.level === 'fix').length;
      onToast(
        fixes ? 'info' : 'success',
        `${kind === 'pdf' ? 'PDF' : 'Word file'} downloaded — ${filename}${fixes ? `. ${fixes} point${fixes === 1 ? '' : 's'} still to fix before you issue it.` : ''}`,
      );
    } catch (e: any) {
      onToast('error', e?.message || `Could not build the ${kind.toUpperCase()} file.`);
    } finally {
      setExporting(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rodToPlainText(doc));
      setCopied(true);
      onToast('success', 'Copied as plain text.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('error', 'Clipboard is unavailable in this browser. Use Word or PDF export instead.');
    }
  };

  const handlePrint = () => {
    if (!hasContent) {
      onToast('error', 'Add at least one paragraph before printing.');
      return;
    }
    window.print();
  };

  /* ---------------- derived stats ---------------- */
  const filledParas = doc.paragraphs.filter((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim())).length;
  const words = bodyWordCount(doc);
  const gen = doc.meta?.generatedBy;
  const genLabel =
    gen === 'ai'
      ? `Drafted with ${doc.meta?.model || 'AI'}`
      : gen === 'offline'
        ? 'Composed offline'
        : gen === 'sample'
          ? 'Reference exemplar'
          : gen === 'offline+ai'
            ? 'Offline draft, refined with AI'
            : '';

  /* ---------------- review ---------------- */
  // Deferred so that long documents stay responsive while typing.
  const reviewedDoc = useDeferredValue(doc);
  const sourcesWithText = useMemo(() => sources.filter((s) => s.text.trim()), [sources]);
  const wantedHeader = headerFromDetails(details);
  if (!details.committee.trim()) wantedHeader.committee = doc.header.committee;
  // Never offer to overwrite the header with a date the sources contradict.
  const detailsTrusted = useMemo(() => conflictingDates(details.dateISO, sourcesWithText).length === 0, [details.dateISO, sourcesWithText]);
  const headerDiffers = detailsTrusted && (Object.keys(wantedHeader) as (keyof RodHeader)[]).some((k) => wantedHeader[k].trim() !== doc.header[k].trim());
  const issues = useMemo(() => reviewRod(reviewedDoc, details, sourcesWithText), [reviewedDoc, details, sourcesWithText]);
  const flagged = useMemo(() => {
    const m = new Map<string, ReviewIssue['level']>();
    for (const i of issues) if (i.target.area === 'paragraph' && m.get(i.target.id) !== 'fix') m.set(i.target.id, i.level);
    return m;
  }, [issues]);

  const goTo = (t: ReviewIssue['target']) => {
    setView('edit');
    window.setTimeout(() => {
      const el = document.getElementById(t.area === 'paragraph' ? `para-${t.id}` : t.area === 'header' ? 'h-dept' : 'participants');
      el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      el?.focus({ preventScroll: true });
    }, 0);
  };
  const trimmed = doc.meta?.trimmed || [];

  return (
    <section className="editor-step" data-view={view}>
      <div className="page-head">
        <h1>Draft &amp; export</h1>
        <div className="editor-actions">
          <button type="button" className="btn btn-secondary" onClick={onOpenRefine} disabled={!hasContent}>
            <IconPen size={15} /> Refine
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenGenerate}>
            <IconFilePlus size={15} /> {hasContent ? 'Regenerate' : 'Generate draft'}
          </button>
        </div>
      </div>

      <div className="docbar">
        <div className="docbar-info">
          <span>
            <strong>{filledParas}</strong> paragraph{filledParas === 1 ? '' : 's'}
          </span>
          <span className="sep" aria-hidden="true" />
          <span>
            <strong>{words.toLocaleString('en-IN')}</strong> words
          </span>
          <span className="sep" aria-hidden="true" />
          <span>
            <strong>{doc.participants.length}</strong> participant{doc.participants.length === 1 ? '' : 's'}
          </span>
          {genLabel && (
            <span className="docbar-gen hide-md" title={doc.meta?.sources?.join(', ')}>
              {genLabel}
            </span>
          )}
        </div>
        <div className="docbar-actions">
          <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={undo} disabled={!canUndo} title="Undo" aria-label="Undo">
            <IconUndo size={15} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={redo} disabled={!canRedo} title="Redo" aria-label="Redo">
            <IconRedo size={15} />
          </button>
          <span className="docbar-divider" aria-hidden="true" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopy} disabled={!hasContent} title="Copy as plain text">
            <IconCopy size={14} /> <span className="hide-sm">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handlePrint} disabled={!hasContent} title="Print">
            <IconPrinter size={14} /> <span className="hide-sm">Print</span>
          </button>
          <span className="docbar-divider" aria-hidden="true" />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleExport('docx')} disabled={exporting !== null || !hasContent}>
            {exporting === 'docx' ? <span className="spinner xs" /> : <IconFileText size={14} />} Word
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => handleExport('pdf')} disabled={exporting !== null || !hasContent}>
            {exporting === 'pdf' ? <span className="spinner xs light" /> : <IconDownload size={14} />} PDF
          </button>
        </div>
      </div>

      <div className="view-switch" role="group" aria-label="Editor view">
        <button type="button" className={view === 'edit' ? 'active' : ''} aria-pressed={view === 'edit'} onClick={() => setView('edit')}>
          Edit
        </button>
        <button type="button" className={view === 'preview' ? 'active' : ''} aria-pressed={view === 'preview'} onClick={() => setView('preview')}>
          Preview
        </button>
      </div>

      <div className="editor-layout">
        {/* ------------------------------ editor column ------------------------------ */}
        <div className="editor-col">
          {trimmed.length > 0 && (
            <div className="note note-warn">
              <IconInfo size={15} />
              <div>
                This draft was written without all of {trimmed.map((t) => `“${t.name}” (${Math.round((t.used / t.total) * 100)}% read)`).join(', ')}. Check those sources for anything missing.
              </div>
            </div>
          )}
          {gen === 'offline' && doc.meta?.notes && (
            <div className="note note-muted">
              <IconInfo size={15} />
              <div>{doc.meta.notes}</div>
            </div>
          )}

          {hasContent && <ReviewPanel issues={issues} traceable={sourcesWithText.length > 0} onGo={goTo} />}

          <section className="panel">
            <div className="panel-head">
              <h2>Header block</h2>
              <span className="panel-hint">Six centred bold lines</span>
            </div>
            {headerDiffers && (
              <div className="note note-muted">
                <IconInfo size={15} />
                <div>
                  This header differs from Meeting details.{' '}
                  <button type="button" className="link-btn" onClick={() => setDoc((d) => ({ ...d, header: wantedHeader }))}>
                    Use meeting details
                  </button>
                </div>
              </div>
            )}
            <div className="form-grid tight">
              <div className="field">
                <label htmlFor="h-dept">Department</label>
                <input id="h-dept" className="input" value={doc.header.department} onChange={(e) => updateHeader({ department: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="h-ministry">Ministry</label>
                <input id="h-ministry" className="input" value={doc.header.ministry} onChange={(e) => updateHeader({ ministry: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="h-event">Event / Programme</label>
                <input id="h-event" className="input" value={doc.header.event} onChange={(e) => updateHeader({ event: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="h-committee">Committee / Meeting</label>
                <input id="h-committee" className="input" value={doc.header.committee} onChange={(e) => updateHeader({ committee: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="h-date">Date</label>
                <input id="h-date" className="input" value={doc.header.date} onChange={(e) => updateHeader({ date: e.target.value })} placeholder="8th December 2026" />
              </div>
              <div className="field">
                <label htmlFor="h-mode">Mode</label>
                <input id="h-mode" className="input" value={doc.header.mode} onChange={(e) => updateHeader({ mode: e.target.value })} placeholder="Virtual Meeting" />
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>
                Paragraphs <span className="count">{doc.paragraphs.length}</span>
              </h2>
              <span className="panel-hint">
                Select a key topic and press <kbd>Ctrl</kbd> <kbd>B</kbd> to bold it
              </span>
            </div>

            {doc.paragraphs.length === 0 ? (
              <div className="empty-block">
                <p>No paragraphs yet. Generate a draft from your sources, or write the first one yourself.</p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenGenerate}>
                    <IconFilePlus size={14} /> Generate draft
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => addPara()}>
                    <IconPlus size={14} /> Add paragraph
                  </button>
                </div>
              </div>
            ) : (
              <div className="para-list">
                {doc.paragraphs.map((p, idx) => (
                  <div className={`para-item${flagged.has(p.id) ? ` flag-${flagged.get(p.id)}` : ''}`} key={p.id}>
                    <div className="para-head">
                      <span className="para-no">{idx + 1}.</span>
                      <div className="para-tools">
                        <button
                          type="button"
                          className="icon-btn"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => boldPara(p.id)}
                          aria-label={`Bold the selected words in paragraph ${idx + 1}`}
                          title="Bold selection (Ctrl+B)"
                        >
                          <IconBold size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => addPara(p.id)}
                          aria-label={`Insert a paragraph after ${idx + 1}`}
                          title="Insert paragraph below"
                        >
                          <IconPlus size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => movePara(p.id, -1)}
                          disabled={idx === 0}
                          aria-label={`Move paragraph ${idx + 1} up`}
                          title="Move up"
                        >
                          <IconArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => movePara(p.id, 1)}
                          disabled={idx === doc.paragraphs.length - 1}
                          aria-label={`Move paragraph ${idx + 1} down`}
                          title="Move down"
                        >
                          <IconArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => removePara(p.id)}
                          aria-label={`Delete paragraph ${idx + 1}`}
                          title="Delete paragraph"
                        >
                          <IconTrash size={14} />
                        </button>
                      </div>
                    </div>
                    <textarea
                      id={`para-${p.id}`}
                      className="para-input"
                      onKeyDown={onParaKey(p.id)}
                      rows={rowsFor(p.text, 3, 12, 72)}
                      value={p.text}
                      placeholder="Paragraph text…"
                      onChange={(e) => updatePara(p.id, { text: e.target.value })}
                      aria-label={`Paragraph ${idx + 1}`}
                    />
                    {(p.subItems || []).map((s, si) => (
                      <div className="sub-row" key={si}>
                        <span className="sub-num">{romanLower(si + 1)}.</span>
                        <textarea
                          className="para-input sub-input"
                          rows={rowsFor(s, 1, 6, 66)}
                          value={s}
                          placeholder="Sub-item text…"
                          onChange={(e) => updateSub(p.id, si, e.target.value)}
                          aria-label={`Paragraph ${idx + 1} sub-item ${si + 1}`}
                        />
                        <button
                          type="button"
                          className="icon-btn danger sub-remove"
                          onClick={() => removeSub(p.id, si)}
                          aria-label={`Remove sub-item ${si + 1}`}
                          title="Remove sub-item"
                        >
                          <IconX size={14} />
                        </button>
                      </div>
                    ))}
                    <div className="para-foot">
                      <button type="button" className="link-btn" onClick={() => addSub(p.id)}>
                        <IconPlus size={13} /> Sub-item
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {doc.paragraphs.length > 0 && (
              <button type="button" className="btn-add" onClick={() => addPara()}>
                <IconPlus size={15} /> Add paragraph
              </button>
            )}
          </section>

          <section className="panel" id="participants" tabIndex={-1}>
            <div className="panel-head">
              <h2>
                List of Participants <span className="count">{doc.participants.length}</span>
              </h2>
              <span className="panel-hint">Appears after the divider</span>
            </div>
            {doc.participants.length === 0 ? (
              <p className="panel-note">No participants added yet.</p>
            ) : (
              <div className="part-list">
                <div className="part-row part-row-head" aria-hidden="true">
                  <span />
                  <span>Name</span>
                  <span>Designation / Organisation</span>
                  <span />
                </div>
                {doc.participants.map((p, i) => (
                  <div className="part-row" key={i}>
                    <span className="part-sno">{i + 1}</span>
                    <input
                      className="input"
                      value={p.name}
                      placeholder="Shri …"
                      onChange={(e) => updateParticipant(i, { name: e.target.value })}
                      aria-label={`Participant ${i + 1} name`}
                    />
                    <input
                      className="input"
                      value={p.designation}
                      placeholder="Designation / Organisation"
                      onChange={(e) => updateParticipant(i, { designation: e.target.value })}
                      aria-label={`Participant ${i + 1} designation`}
                    />
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => removeParticipant(i)}
                      aria-label={`Remove participant ${i + 1}`}
                      title="Remove participant"
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="btn-add" onClick={addParticipant}>
              <IconPlus size={15} /> Add participant
            </button>
          </section>

          <div className="editor-back-row">
            <button type="button" className="btn btn-ghost" onClick={onBack}>
              <IconArrowLeft size={15} /> Back to sources
            </button>
          </div>
        </div>

        {/* ------------------------------ preview column ------------------------------ */}
        <div className="preview-col">
          <div className="preview-bar">
            <div className="preview-heading">
              <span className="preview-label">Preview</span>
              <span className="preview-meta">Letter · Arial 12 pt</span>
            </div>
            <div className="zoom-controls">
              <button type="button" className="icon-btn" onClick={() => changeZoom(-0.08)} aria-label="Zoom out" title="Zoom out">
                <IconMinus size={14} />
              </button>
              <span className="zoom-val">{Math.round(zoom * 100)}%</span>
              <button type="button" className="icon-btn" onClick={() => changeZoom(0.08)} aria-label="Zoom in" title="Zoom in">
                <IconPlus size={14} />
              </button>
              <button type="button" className="link-btn fit-btn" onClick={handleFit} title="Fit page to panel width">
                Fit
              </button>
            </div>
          </div>
          <div className="preview-shell" ref={shellRef}>
            <div className="preview-paper-holder print-target" style={{ zoom } as CSSProperties}>
              <RodPreview doc={doc} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

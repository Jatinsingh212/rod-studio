import { useRef, useState } from 'react';
import { formatHeaderDate } from '../../shared/format';
import type { ShowToast } from '../types';
import { downloadBlob } from '../lib/api';
import { buildBackup, deleteMeeting, listMeetings, loadMeeting, restoreBackup, type Meeting } from '../lib/storage';
import { Modal } from './Modal';
import { IconPlus, IconTrash } from './icons';

interface MeetingsModalProps {
  activeId: string;
  onClose: () => void;
  onOpen: (m: Meeting) => void;
  onNew: () => void;
  onLoadSample: () => void;
  onToast: ShowToast;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function MeetingsModal({ activeId, onClose, onOpen, onNew, onLoadSample, onToast }: MeetingsModalProps) {
  const [list, setList] = useState(listMeetings);
  const [confirming, setConfirming] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const open = (id: string) => {
    if (id === activeId) return onClose();
    const m = loadMeeting(id);
    if (m) onOpen(m);
    else onToast('error', 'This meeting could not be read from storage.');
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { added, skipped } = restoreBackup(await file.text());
      if (added) onToast('success', `Restored ${plural(added, 'meeting')}.${skipped ? ` ${skipped} already here.` : ''}`);
      else onToast('info', skipped ? 'Everything in this backup is already here.' : 'This backup holds no meetings.');
    } catch (e: any) {
      onToast('error', e?.message || 'The backup could not be read.');
    }
    setList(listMeetings());
  };

  return (
    <Modal
      title="Meetings"
      subtitle="Every meeting is kept in this browser. Download a backup before clearing site data or changing computers."
      size="lg"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!list.length}
            onClick={() => downloadBlob(new Blob([buildBackup()], { type: 'application/json' }), `ROD Studio backup ${new Date().toISOString().slice(0, 10)}.json`)}
          >
            Download backup
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            Restore backup
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".json,application/json"
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="grow" />
          <button type="button" className="btn btn-primary" onClick={onNew}>
            <IconPlus size={15} /> New meeting
          </button>
        </>
      }
    >
      {list.length === 0 ? (
        <p className="panel-note">
          Nothing saved yet. Fill in this meeting’s details, or{' '}
          <button type="button" className="link-btn" onClick={onLoadSample}>
            open the sample
          </button>{' '}
          to look around.
        </p>
      ) : (
        <ul className="meeting-list">
          {list.map((m) => (
            <li key={m.id} className={m.id === activeId ? 'active' : ''}>
              {confirming === m.id ? (
                <div className="meeting-confirm" role="alert">
                  <span>Delete “{m.title || 'Untitled meeting'}” for good? Its sources and draft go too.</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(null)}>
                    Keep it
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      deleteMeeting(m.id);
                      setConfirming(null);
                      setList(listMeetings());
                    }}
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <>
                  <button type="button" className="meeting-open" onClick={() => open(m.id)}>
                    <span className="meeting-title">
                      {m.title || 'Untitled meeting'}
                      {m.id === activeId && <span className="count">Open now</span>}
                    </span>
                    <span className="meeting-meta">
                      {[
                        formatHeaderDate(m.dateISO),
                        plural(m.sources, 'source'),
                        m.paragraphs ? `${plural(m.paragraphs, 'paragraph')} drafted` : 'not drafted yet',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => setConfirming(m.id)}
                    disabled={m.id === activeId}
                    aria-label={`Delete ${m.title || 'untitled meeting'}`}
                    title={m.id === activeId ? 'Open another meeting before deleting this one' : 'Delete meeting'}
                  >
                    <IconTrash size={15} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

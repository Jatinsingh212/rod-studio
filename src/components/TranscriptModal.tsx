import { useState } from 'react';
import type { SourceItem } from '../../shared/types';
import { Modal } from './Modal';

/** A photo beside its transcription, so handwriting can be checked line by line. */
export function TranscriptModal({ source, onChange, onClose }: { source: SourceItem; onChange: (text: string) => void; onClose: () => void }) {
  const [large, setLarge] = useState(false);
  return (
    <Modal title={source.name} subtitle="Correct the text against the photo. Names, dates and amounts matter most." size="xl" onClose={onClose}>
      <div className="transcript">
        <div className={`transcript-photo${large ? ' large' : ''}`}>
          <button type="button" onClick={() => setLarge((v) => !v)} aria-label={large ? 'Fit photo to width' : 'Enlarge photo'}>
            <img src={source.previewUrl} alt={source.name} />
          </button>
        </div>
        <textarea
          className="textarea"
          value={source.text}
          spellCheck={false}
          placeholder="Not transcribed yet. You can type the notes here."
          onChange={(e) => onChange(e.target.value)}
          aria-label={`Text of ${source.name}`}
        />
      </div>
    </Modal>
  );
}

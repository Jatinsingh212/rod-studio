import type { SaveState, Step } from '../types';
import { IconAlert, IconCheck, IconFileText } from './icons';

const STEPS: { n: Step; title: string }[] = [
  { n: 1, title: 'Meeting details' },
  { n: 2, title: 'Sources' },
  { n: 3, title: 'Draft & export' },
];

interface StepperProps {
  step: Step;
  /** Steps whose essentials are filled in. */
  done: Record<Step, boolean>;
  save: SaveState;
  onGo: (step: Step) => void;
  onLoadSample: () => void;
}

function SaveStatus({ save }: { save: SaveState }) {
  if (save.status === 'failed') {
    return (
      <span className="save-status failed" role="alert">
        <IconAlert size={13} /> Not saved — browser storage is full
      </span>
    );
  }
  const time = save.at ? new Date(save.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <span className="save-status">
      {save.status === 'saving' ? 'Saving…' : time ? <><IconCheck size={13} /> Saved {time}</> : null}
    </span>
  );
}

export function Stepper({ step, done: complete, save, onGo, onLoadSample }: StepperProps) {
  return (
    <nav className="steps" aria-label="Progress">
      <div className="steps-inner">
        <ol>
          {STEPS.map((s) => {
            const done = complete[s.n] && step !== s.n;
            const active = step === s.n;
            return (
              <li key={s.n}>
                <button
                  type="button"
                  className={`step-tab${active ? ' active' : ''}${done ? ' done' : ''}`}
                  onClick={() => onGo(s.n)}
                  aria-current={active ? 'step' : undefined}
                >
                  <span className="step-n">{done ? <IconCheck size={12} /> : s.n}</span>
                  {s.title}
                  {done && <span className="sr-only"> (complete)</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <SaveStatus save={save} />
        <button
          type="button"
          className="steps-sample"
          onClick={onLoadSample}
          title="Load the exemplar RoD, notes and deck"
          aria-label="Load sample meeting"
        >
          <IconFileText size={14} />
          <span>Load sample</span>
        </button>
      </div>
    </nav>
  );
}

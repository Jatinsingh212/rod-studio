import type { Step } from '../types';
import { IconCheck, IconFileText } from './icons';

const STEPS: { n: Step; title: string }[] = [
  { n: 1, title: 'Meeting details' },
  { n: 2, title: 'Sources' },
  { n: 3, title: 'Draft & export' },
];

interface StepperProps {
  step: Step;
  onGo: (step: Step) => void;
  canGo: (step: Step) => boolean;
  onLoadSample: () => void;
}

export function Stepper({ step, onGo, canGo, onLoadSample }: StepperProps) {
  return (
    <nav className="steps" aria-label="Progress">
      <div className="steps-inner">
        <ol>
          {STEPS.map((s) => {
            const done = step > s.n;
            const active = step === s.n;
            const enabled = canGo(s.n);
            return (
              <li key={s.n}>
                <button
                  type="button"
                  className={`step-tab${active ? ' active' : ''}${done ? ' done' : ''}`}
                  onClick={() => onGo(s.n)}
                  disabled={!enabled}
                  aria-current={active ? 'step' : undefined}
                >
                  <span className="step-n">{done ? <IconCheck size={12} /> : s.n}</span>
                  {s.title}
                </button>
              </li>
            );
          })}
        </ol>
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

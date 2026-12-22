import type { MeetingDetails } from '../../shared/types';
import { formatHeaderDate } from '../../shared/format';
import { DateLine } from './DateText';
import { IconArrowRight } from './icons';

const MODES = ['Virtual Meeting', 'In-person Meeting', 'Hybrid Mode', 'Video Conference'];

interface DetailsStepProps {
  details: MeetingDetails;
  onChange: (next: MeetingDetails) => void;
  onNext: () => void;
}

export function DetailsStep({ details, onChange, onNext }: DetailsStepProps) {
  const set = (patch: Partial<MeetingDetails>) => onChange({ ...details, ...patch });
  const headerDate = formatHeaderDate(details.dateISO) || 'Date';
  const modes = MODES.includes(details.mode) || !details.mode ? MODES : [details.mode, ...MODES];

  return (
    <section className="step-panel">
      <div className="page-head">
        <div>
          <h1>Meeting details</h1>
          <p className="page-sub">These six lines open every Record of Discussion.</p>
        </div>
      </div>

      <div className="details-layout">
        <div className="details-main">
          <div className="panel">
            <div className="panel-head">
              <h2>Header block</h2>
              <span className="panel-hint">Appears centred at the top of page 1</span>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="f-dept">Department</label>
                <input
                  id="f-dept"
                  className="input"
                  value={details.department}
                  onChange={(e) => set({ department: e.target.value })}
                  placeholder="Department of Sports"
                />
              </div>
              <div className="field">
                <label htmlFor="f-ministry">Ministry</label>
                <input
                  id="f-ministry"
                  className="input"
                  value={details.ministry}
                  onChange={(e) => set({ ministry: e.target.value })}
                  placeholder="Ministry of Youth Affairs and Sports"
                />
              </div>
              <div className="field">
                <label htmlFor="f-event">Event / Programme</label>
                <input
                  id="f-event"
                  className="input"
                  value={details.event}
                  onChange={(e) => set({ event: e.target.value })}
                  placeholder="India Sports Expo 2027"
                />
              </div>
              <div className="field">
                <label htmlFor="f-committee">Committee / Meeting</label>
                <input
                  id="f-committee"
                  className="input"
                  value={details.committee}
                  onChange={(e) => set({ committee: e.target.value })}
                  placeholder="Event Planning and Execution Committee Meeting"
                />
              </div>
              <div className="field">
                <label htmlFor="f-date">Date</label>
                <input
                  id="f-date"
                  type="date"
                  className="input"
                  value={details.dateISO}
                  onChange={(e) => set({ dateISO: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="f-mode">Mode</label>
                <select id="f-mode" className="input select" value={details.mode} onChange={(e) => set({ mode: e.target.value })}>
                  {modes.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field span-2">
                <label htmlFor="f-venue">
                  Venue <span className="opt">optional — mentioned in the opening paragraph</span>
                </label>
                <input
                  id="f-venue"
                  className="input"
                  value={details.venue || ''}
                  onChange={(e) => set({ venue: e.target.value })}
                  placeholder="e.g. Bharat Mandapam, New Delhi"
                />
              </div>
            </div>

            <hr className="rule" />

            <div className="panel-head">
              <h2>Chairperson &amp; instructions</h2>
              <span className="panel-hint">Optional</span>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="f-chair">Chairperson</label>
                <input
                  id="f-chair"
                  className="input"
                  value={details.chairName || ''}
                  onChange={(e) => set({ chairName: e.target.value })}
                  placeholder="e.g. Shri R. Vineel Krishna"
                />
              </div>
              <div className="field">
                <label htmlFor="f-chair-desig">Designation</label>
                <input
                  id="f-chair-desig"
                  className="input"
                  value={details.chairDesignation || ''}
                  onChange={(e) => set({ chairDesignation: e.target.value })}
                  placeholder="e.g. Joint Secretary, Department of Sports"
                />
              </div>
              <div className="field span-2">
                <label htmlFor="f-extra">
                  Drafting instructions <span className="opt">optional</span>
                </label>
                <textarea
                  id="f-extra"
                  className="textarea"
                  rows={3}
                  value={details.extraInstructions || ''}
                  onChange={(e) => set({ extraInstructions: e.target.value })}
                  placeholder="e.g. Focus on the curtain raiser and outreach; treat budget figures as proposals."
                />
              </div>
            </div>
          </div>

          <div className="step-actions">
            {!details.committee.trim() && <span className="hint">Add the committee or meeting name to complete the header.</span>}
            <button type="button" className="btn btn-primary push" onClick={onNext}>
              Sources <IconArrowRight size={15} />
            </button>
          </div>
        </div>

        <aside className="details-aside" aria-label="Header preview">
          <div className="aside-head">
            <span className="preview-label">Header preview</span>
            <span className="preview-meta">Arial 12 pt</span>
          </div>
          <div className="hp-sheet">
            <div className="hp-lines">
              <div>{details.department || '—'}</div>
              <div>{details.ministry || '—'}</div>
              <div>{details.event || '—'}</div>
              <div>{details.committee || '—'}</div>
              <div>
                <DateLine date={headerDate} />
              </div>
              <div>Mode: {details.mode || '—'}</div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

import { STYLE_GUIDE } from '../../shared/styleGuide';
import { Modal } from './Modal';

interface StyleGuideModalProps {
  open: boolean;
  onClose: () => void;
  onLoadSample: () => void;
}

export function StyleGuideModal({ open, onClose, onLoadSample }: StyleGuideModalProps) {
  if (!open) return null;
  return (
    <Modal
      size="lg"
      title="ROD style guide"
      subtitle="House style distilled from the exemplar Record of Discussion (8 December 2026)."
      onClose={onClose}
      footer={
        <>
          <span className="note-hint grow">Applied automatically to every AI draft.</span>
          <button type="button" className="btn btn-secondary" onClick={onLoadSample}>
            Load exemplar RoD
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <p className="sg-summary">{STYLE_GUIDE.summary}</p>

      <section className="sg-section">
        <h3>Anatomy of a Record of Discussion</h3>
        <ol className="sg-anatomy">
          {STYLE_GUIDE.anatomy.map((a, i) => (
            <li key={i}>
              <strong>{a.part}</strong>
              <span>{a.description}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="sg-two">
        <section className="sg-section">
          <h3>{STYLE_GUIDE.layout.title}</h3>
          <ul className="sg-list">
            {STYLE_GUIDE.layout.items.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
        <section className="sg-section">
          <h3>{STYLE_GUIDE.writing.title}</h3>
          <ul className="sg-list">
            {STYLE_GUIDE.writing.items.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      </div>

      <section className="sg-section">
        <h3>Vocabulary — write / not</h3>
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead>
              <tr>
                <th>Write</th>
                <th>Not</th>
              </tr>
            </thead>
            <tbody>
              {STYLE_GUIDE.vocabulary.map((v, i) => (
                <tr key={i}>
                  <td>{v.prefer}</td>
                  <td className="muted">{v.instead}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="sg-two">
        <section className="sg-section">
          <h3>Spelling &amp; usage</h3>
          <ul className="sg-list">
            {STYLE_GUIDE.spelling.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
        <section className="sg-section">
          <h3>Abbreviations</h3>
          <dl className="sg-abbr">
            {STYLE_GUIDE.abbreviations.map((a) => (
              <div key={a.short}>
                <dt>{a.short}</dt>
                <dd>{a.full}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="sg-section">
        <h3>Reading each type of source</h3>
        <div className="sg-playbook">
          {STYLE_GUIDE.sourcePlaybook.map((p) => (
            <div className="sg-source" key={p.source}>
              <h4>{p.source}</h4>
              <ul className="sg-list">
                {p.approach.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="sg-section">
        <h3>Never</h3>
        <ul className="sg-list sg-never">
          {STYLE_GUIDE.avoid.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </section>
    </Modal>
  );
}

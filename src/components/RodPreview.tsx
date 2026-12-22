import type { RodDoc } from '../../shared/types';
import { romanLower, splitBold } from '../../shared/format';
import { DateLine } from './DateText';

function RichText({ text }: { text: string }) {
  return (
    <>
      {splitBold(text || '').map((seg, i) =>
        seg.bold ? <strong key={i}>{seg.text}</strong> : <span key={i}>{seg.text}</span>,
      )}
    </>
  );
}

/** Live paper preview of the RoD, styled to mirror the exemplar layout. */
export function RodPreview({ doc }: { doc: RodDoc }) {
  const h = doc.header;
  const paras = doc.paragraphs.filter((p) => (p.text || '').trim() || (p.subItems || []).some((s) => s.trim()));
  const hasBody = paras.length > 0 || doc.participants.length > 0;

  return (
    <div className="paper" id="rod-paper">
      <div className="pv-header">
        <div>{h.department}</div>
        <div>{h.ministry}</div>
        <div>{h.event}</div>
        <div>{h.committee}</div>
        <div>
          <DateLine date={h.date} />
        </div>
        <div>Mode: {h.mode}</div>
      </div>

      {!hasBody && (
        <div className="pv-empty">
          <div className="pv-empty-rule" />
          <p className="pv-empty-title">Nothing drafted yet</p>
          <p>Generate a draft from your sources, or start typing in the editor.</p>
        </div>
      )}

      {paras.map((p, i) => {
        const subs = (p.subItems || []).filter((s) => s.trim());
        return (
          <div className="pv-para" key={p.id || i}>
            <span className="pv-num">{i + 1}</span>
            <div className="pv-para-body">
              {p.text.trim() && (
                <div className="pv-text">
                  <RichText text={p.text} />
                </div>
              )}
              {subs.length > 0 && (
                <div className="pv-subs">
                  {subs.map((s, j) => (
                    <div className="pv-sub" key={j}>
                      <span className="pv-sub-num">{romanLower(j + 1)}.</span>
                      <span className="pv-sub-text">
                        <RichText text={s} />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {hasBody && (
        <>
          <div className="pv-divider">*********</div>
          <div className="pv-lop">List of Participants</div>
          {doc.participants.length > 0 && (
            <table className="pv-table">
              <colgroup>
                <col style={{ width: '10.8%' }} />
                <col style={{ width: '35.46%' }} />
                <col style={{ width: '53.74%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>S. No.</th>
                  <th>Name</th>
                  <th>Designation /Organisation</th>
                </tr>
              </thead>
              <tbody>
                {doc.participants.map((p, i) => (
                  <tr key={i}>
                    <td className="c-sno">{p.sno || i + 1}</td>
                    <td>{p.name}</td>
                    <td>{p.designation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}

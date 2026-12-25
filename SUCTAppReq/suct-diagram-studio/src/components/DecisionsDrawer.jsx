import { X } from 'lucide-react';

export default function DecisionsDrawer({
  decisions,
  decisionNotes,
  onUpdateNote,
  onClose,
  subtitle,
}) {
  const countLabel = `${decisions.length} Open ${decisions.length === 1 ? 'Decision' : 'Decisions'}`;

  return (
    <aside className="exp-drawer" aria-label="Open SUCT Decisions">
      <div className="exp-drawer-head">
        <div>
          <span className="exp-tag">Requirement Elicitation</span>
          <h3>{countLabel}</h3>
        </div>
        <button
          type="button"
          className="exp-icon-btn"
          onClick={onClose}
          title="Close"
        >
          <X size={15} />
        </button>
      </div>
      <div className="exp-drawer-body">
        {subtitle && <p className="exp-muted">{subtitle}</p>}
        {decisions.map((d, i) => {
          const state = decisionNotes[d.id] || {};
          return (
            <div key={d.id} className="exp-decision-item">
              <div className="dm-section-head">
                <span className="exp-decision-num">
                  {i + 1}. {d.pillar}
                </span>
                <label className="exp-resolve-chk">
                  <input
                    type="checkbox"
                    checked={Boolean(state.resolved)}
                    onChange={(e) =>
                      onUpdateNote(d.id, { resolved: e.target.checked })
                    }
                  />
                  <span>{state.resolved ? 'Decided' : 'Open'}</span>
                </label>
              </div>
              <strong>{d.question}</strong>
              <p>{d.options}</p>
              <input
                type="text"
                className="exp-decision-note"
                placeholder="Write SUCT decision note..."
                value={state.note || ''}
                onChange={(e) =>
                  onUpdateNote(d.id, { note: e.target.value })
                }
              />
            </div>
          );
        })}
      </div>
    </aside>
  );
}

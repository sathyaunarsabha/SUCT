import { useEffect, useState } from 'react';
import { api, type MergeAuditEntry, type Stats } from '../api';

const CARDS = [
  ['person', 'Canonical persons'],
  ['source_records', 'Staged raw rows'],
  ['person_identifiers', 'Legacy identifiers'],
  ['match_candidates', 'Pending match candidates'],
  ['review_items', 'Pending review items'],
  ['person_names', 'Recorded names'],
  ['field_provenance', 'Field provenance entries'],
  ['import_batches', 'Import batches'],
] as const;

type Props = {
  stats: Stats | null;
  onOpenPerson: (personId: string) => void;
  onChanged: () => void;
};

export function Dashboard({ stats, onOpenPerson, onChanged }: Props) {
  const [audit, setAudit] = useState<MergeAuditEntry[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setAudit(await api.mergeAudit());
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const undo = async (id: number) => {
    try {
      await api.undoMerge(id);
      await load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <section>
      <h2>Overview</h2>
      {error && <p className="error">{error}</p>}
      <div className="stat-grid">
        {CARDS.map(([key, label]) => (
          <div className="stat-card" key={key}>
            <div className="stat-value">{stats ? stats[key] : '—'}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      <h3>Merge history &amp; undo</h3>
      {audit.length === 0 ? (
        <p className="muted">No merges performed yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Survivor</th>
              <th>Merged into survivor</th>
              <th>When</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {audit.map((item) => (
              <tr key={item.id}>
                <td>
                  <button className="link" onClick={() => onOpenPerson(item.survivor_person_id)}>
                    {item.survivor_name} ({item.survivor_code})
                  </button>
                </td>
                <td>
                  {item.merged_name} ({item.merged_code})
                </td>
                <td>{item.created_at}</td>
                <td>
                  <button className="danger" onClick={() => void undo(item.id)}>
                    Undo
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

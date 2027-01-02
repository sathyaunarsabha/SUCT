import { useEffect, useState } from 'react';
import { api, type Person, type ReviewItem } from '../api';
import { humanPairs, labelOf, ORIGIN_LABELS, REVIEW_LABELS } from '../labels';
import { PersonPicker } from './PersonPicker';

type Props = {
  onOpenPerson: (personId: string) => void;
  onChanged: () => void;
};

const TABS = [
  ['unmatched_id', 'Unmatched IDs'],
  ['ambiguous_id', 'Ambiguous IDs'],
  ['sbi_name_match', 'SBI donor names'],
  ['master_doubts', 'MASTER doubts'],
  ['form_image_no_id', 'Form images without ID'],
  ['relationship_candidate', 'Possible relationships'],
  ['missing_from_master', 'Missing from MASTER'],
  ['mysql_match_candidate', 'PHP/MySQL matches'],
  ['donation_unverified', 'Unverified donations'],
] as const;

export function ReviewQueue({ onOpenPerson, onChanged }: Props) {
  const [tab, setTab] = useState<string>('unmatched_id');
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [active, setActive] = useState<ReviewItem | null>(null);
  const [picked, setPicked] = useState<Person | null>(null);
  const [notes, setNotes] = useState('');
  const [originCode, setOriginCode] = useState('');
  const [error, setError] = useState('');

  const load = async (type = tab) => {
    setError('');
    try {
      const list = await api.reviewItems(type, 300);
      setItems(list);
      setActive((prev) => list.find((i) => i.id === prev?.id) ?? list[0] ?? null);
      setPicked(null);
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void load();
  }, [tab]);

  const resolve = async () => {
    if (!active) return;
    if (!picked && active.item_type !== 'master_doubts') {
      setError('Select a canonical person first, or dismiss this item.');
      return;
    }
    try {
      await api.resolveItem(active.id, picked?.person_id, notes);
      setNotes('');
      await load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  const createFromRow = async () => {
    if (!active?.source_record_id) return;
    try {
      const result = await api.createFromSource(active.source_record_id, originCode || undefined);
      setError('');
      await load();
      onChanged();
      onOpenPerson(result.person_id);
    } catch (e) {
      setError(String(e));
    }
  };

  const dismiss = async () => {
    if (!active) return;
    try {
      await api.dismissItem(active.id, notes);
      setNotes('');
      await load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  let payload: Record<string, unknown> = {};
  if (active) {
    try {
      payload = JSON.parse(active.payload_json);
    } catch {
      payload = { text: active.payload_json };
    }
  }

  return (
    <section>
      <h2>Review queues</h2>
      <div className="tabs">
        {TABS.map(([code, label]) => (
          <button key={code} className={tab === code ? 'tab active' : 'tab'} onClick={() => setTab(code)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <p className="muted">{items.length} pending items in this queue.</p>

      <div className="split">
        <div className="list-pane">
          {items.map((item) => {
            let summary = '';
            try {
              const p = JSON.parse(item.payload_json) as Record<string, unknown>;
              summary = String(
                p.identifier_value ?? p.sbi_name ?? p.reason ?? p.text ?? '',
              ).slice(0, 100);
            } catch {
              summary = item.payload_json.slice(0, 100);
            }
            return (
              <button
                key={item.id}
                className={`list-item ${active?.id === item.id ? 'active' : ''}`}
                onClick={() => {
                  setActive(item);
                  setPicked(null);
                }}
              >
                <span className="badge">#{item.id}</span>
                <span>
                  {summary || '(no summary)'}
                  <br />
                  <span className="muted">source record {item.source_record_id ?? '—'}</span>
                </span>
              </button>
            );
          })}
          {items.length === 0 && <p className="muted">Queue clear.</p>}
        </div>

        <div className="detail-pane">
          {active ? (
            <>
              <h3>{labelOf(REVIEW_LABELS, active.item_type)} — item #{active.id}</h3>
              <p className="muted small-text">Queue: {active.item_type} · Source record {active.source_record_id ?? '—'}</p>
              <table className="kv">
                <tbody>
                  {humanPairs(payload).map(([k, val]) => (
                    <tr key={k}>
                      <th>{k}</th>
                      <td>{val}</td>
                    </tr>
                  ))}
                  {humanPairs(payload).length === 0 && (
                    <tr><td colSpan={2} className="muted">No details in this item.</td></tr>
                  )}
                </tbody>
              </table>
              {active.person_id && (
                <p>
                  Linked member:{' '}
                  <button className="link" onClick={() => onOpenPerson(active.person_id!)}>
                    Open Member 360
                  </button>
                </p>
              )}

              {active.source_record_id && (
                <div className="manual-merge">
                  <h4>Promote staged row to a new canonical person</h4>
                  <div className="toolbar">
                    <label>
                      Origin override (optional):{' '}
                      <select value={originCode} onChange={(e) => setOriginCode(e.target.value)}>
                        <option value="">auto (earliest date + priority)</option>
                        {['THU', 'GUR', 'PAT', 'MYG', 'NPT', 'DON', 'VOL', 'STF', 'TRS', 'GEN'].map((c) => (
                          <option key={c} value={c}>
                            {labelOf(ORIGIN_LABELS, c)} ({c})
                          </option>
                        ))}
                      </select>
                    </label>
                    <button onClick={() => void createFromRow()}>
                      Create from row #{active.source_record_id}
                    </button>
                  </div>
                </div>
              )}

              {active.item_type !== 'master_doubts' && (
                <div className="manual-merge">
                  <h4>Or link to an existing canonical person</h4>
                  <PersonPicker label="Existing person" onSelect={setPicked} />
                  {picked && (
                    <p>
                      Selected: <strong>{picked.full_name}</strong> ({picked.member_code})
                    </p>
                  )}
                </div>
              )}

              <label className="field-label">Review notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional decision note"
              />
              <div className="actions">
                <button className="primary" onClick={() => void resolve()}>
                  Resolve{picked ? ` → ${picked.member_code}` : ''}
                </button>
                <button className="danger" onClick={() => void dismiss()}>
                  Dismiss
                </button>
              </div>
            </>
          ) : (
            <p className="muted">Select an item to review.</p>
          )}
        </div>
      </div>
    </section>
  );
}

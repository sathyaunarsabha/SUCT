import { useEffect, useState } from 'react';
import { api, type MergeAuditEntry, type Overview } from '../api';
import { fmt, fmtMoney } from '../labels';

type Props = {
  onOpenPerson: (personId: string) => void;
  onChanged: () => void;
  onOpenDirectory: (filters?: { hasReview?: boolean; origin?: string; role?: string }) => void;
};

function Breakdown({
  title, subtitle, rows, onRowClick,
}: {
  title: string;
  subtitle?: string;
  rows: Array<{ label: string; count: number; code?: string }>;
  onRowClick?: (row: { label: string; count: number; code?: string }) => void;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="card">
      <h3>{title}</h3>
      {subtitle && <p className="muted small-text">{subtitle}</p>}
      <div className="bar-list">
        {rows.map((r) => (
          <div className="bar-row" key={r.label}>
            {onRowClick ? (
              <button className="bar-label link" onClick={() => onRowClick(r)}>{r.label}</button>
            ) : <span className="bar-label">{r.label}</span>}
            <div className="bar-track"><div className="bar-fill" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            <span className="bar-count">{r.count.toLocaleString('en-IN')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Overview({ onOpenPerson, onChanged, onOpenDirectory }: Props) {
  const [data, setData] = useState<Overview | null>(null);
  const [audit, setAudit] = useState<MergeAuditEntry[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [ov, au] = await Promise.all([api.overview(), api.mergeAudit()]);
      setData(ov);
      setAudit(au);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  };
  useEffect(() => { void load(); }, []);

  const undo = async (id: number) => {
    try {
      await api.undoMerge(id);
      await load();
      onChanged();
    } catch (e) { setError(String(e)); }
  };

  const c = data?.counts;
  const cov = data?.coverage;
  const don = data?.donations;

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Overview</h2>
          <p className="muted">What is in the canonical member database and what still needs a human decision.</p>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="stat-grid">
        <button className="stat-card clickable" onClick={() => onOpenDirectory()}>
          <div className="stat-value">{fmt(c?.persons)}</div>
          <div className="stat-label">Canonical members → browse</div>
        </button>
        <button className="stat-card clickable" onClick={() => onOpenDirectory({ hasReview: true })}>
          <div className="stat-value warn-text">{fmt(c?.pending_reviews)}</div>
          <div className="stat-label">Pending review items</div>
        </button>
        <button className="stat-card clickable" onClick={() => onOpenDirectory({ hasReview: true })}>
          <div className="stat-value warn-text">{fmt(c?.pending_candidates)}</div>
          <div className="stat-label">Possible duplicate matches</div>
        </button>
        <div className="stat-card">
          <div className="stat-value">{fmt(c?.identifiers)}</div>
          <div className="stat-label">Legacy identifiers kept</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{fmt(c?.donations)}</div>
          <div className="stat-label">Donation records ({fmtMoney(don?.total ?? null)})</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{fmt(c?.documents)}</div>
          <div className="stat-label">Form images linked</div>
        </div>
      </div>

      <div className="info-strip">
        <div><strong>Identity coverage</strong></div>
        <div>Trust ID: <strong>{fmt(cov?.trust_id)}</strong></div>
        <div>Tirunelveli/Kutralam ID: <strong>{fmt(cov?.center_id)}</strong></div>
        <div>Member + SBI name: <strong>{fmt(cov?.sbi_names)}</strong></div>
        <div>Members with pending issues: <strong>{fmt(cov?.flagged)}</strong></div>
        <div>Receipts: <strong>{fmt(don?.with_receipt)}</strong> · Form 10BE: <strong>{fmt(don?.with_10be)}</strong></div>
      </div>

      <div className="card-grid">
        <Breakdown
          title="Members by origin"
          subtitle="Origin = earliest verified role, never renumbered"
          rows={(data?.by_origin ?? []).map((o) => ({ label: o.label, count: o.count, code: o.code }))}
          onRowClick={(r) => onOpenDirectory({ origin: r.code })}
        />
        <Breakdown
          title="Roles recorded"
          subtitle="A person can hold multiple overlapping roles"
          rows={(data?.by_role ?? []).map((r) => ({ label: r.label, count: r.count, code: r.code }))}
          onRowClick={(r) => onOpenDirectory({ role: r.code })}
        />
        <Breakdown
          title="Pending review queues"
          subtitle="Items waiting for human confirmation"
          rows={(data?.review_by_type ?? []).map((r) => ({ label: r.label, count: r.count }))}
          onRowClick={() => onOpenDirectory({ hasReview: true })}
        />
        <Breakdown
          title="Batches & centers"
          subtitle="Distinct people in each batch/facility"
          rows={(data?.by_batch ?? []).map((b) => ({
            label: [b.batch, b.facility].filter(Boolean).join(' · '), count: b.n,
          }))}
        />
      </div>

      <div className="card-grid">
        <div className="card">
          <h3>Legacy ID namespaces</h3>
          <div className="simple-list">
            {(data?.id_types ?? []).map((i) => (
              <div key={i.code}><span>{i.label}</span><strong>{i.count.toLocaleString('en-IN')}</strong></div>
            ))}
          </div>
        </div>
        <div className="card">
          <h3>Name sources &amp; form images</h3>
          <div className="simple-list">
            {(data?.name_sources ?? []).map((n) => (
              <div key={n.code}><span>{n.label}</span><strong>{n.count.toLocaleString('en-IN')}</strong></div>
            ))}
            {(data?.documents_by_status ?? []).map((d) => (
              <div key={d.status}><span>Form image · {d.status.replace(/_/g, ' ')}</span><strong>{d.n}</strong></div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Recent imports</h3>
        <table>
          <thead><tr><th>Source</th><th>File</th><th>Rows</th><th>Status</th><th>When</th></tr></thead>
          <tbody>
            {(data?.recent_imports ?? []).map((b) => (
              <tr key={b.id}>
                <td><span className="badge">{b.source_code}</span></td>
                <td>{b.file_name}</td>
                <td>{b.row_count}</td>
                <td>{b.status}</td>
                <td className="muted">{b.imported_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Merge history &amp; undo</h3>
        {audit.length === 0 ? (
          <p className="muted">No merges performed yet.</p>
        ) : (
          <table>
            <thead><tr><th>Survivor</th><th>Merged into survivor</th><th>When</th><th /></tr></thead>
            <tbody>
              {audit.map((item) => (
                <tr key={item.id}>
                  <td><button className="link" onClick={() => onOpenPerson(item.survivor_person_id)}>
                    {item.survivor_name} ({item.survivor_code})
                  </button></td>
                  <td>{item.merged_name} ({item.merged_code})</td>
                  <td>{item.created_at}</td>
                  <td><button className="danger" onClick={() => void undo(item.id)}>Undo</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

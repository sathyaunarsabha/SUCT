import { useEffect, useState } from 'react';
import { api, type BrowseMeta, type DirectoryResponse } from '../api';
import { fmt, labelOf, ORIGIN_LABELS } from '../labels';

type Props = {
  onOpenPerson: (personId: string) => void;
  initial?: { hasReview?: boolean; origin?: string; role?: string; hasMultiBatch?: boolean };
};

const PAGE_SIZE = 50;

export function Directory({ onOpenPerson, initial }: Props) {
  const [meta, setMeta] = useState<BrowseMeta | null>(null);
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [q, setQ] = useState('');
  const [origin, setOrigin] = useState(initial?.origin ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [batch, setBatch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [hasReview, setHasReview] = useState(initial?.hasReview ?? false);
  const [hasTrustId, setHasTrustId] = useState(false);
  const [hasCenterId, setHasCenterId] = useState(false);
  const [hasMultiBatch, setHasMultiBatch] = useState(initial?.hasMultiBatch ?? false);
  const [spiritual, setSpiritual] = useState('');
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void api.browseMeta().then(setMeta).catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError('');
    void api.directory({
      q, origin, role, batch, status, sort,
      has_review: hasReview, has_trust_id: hasTrustId, has_center_id: hasCenterId,
      has_multi_batch: hasMultiBatch, spiritual_status: spiritual,
      limit: PAGE_SIZE, offset,
    })
      .then(setData)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [q, origin, role, batch, status, spiritual, sort, hasReview, hasTrustId, hasCenterId, hasMultiBatch, offset]);

  const reset = () => {
    setQ(''); setOrigin(''); setRole(''); setBatch(''); setStatus('');
    setSort('name'); setHasReview(false); setHasTrustId(false); setHasCenterId(false);
    setHasMultiBatch(false); setSpiritual('');
    setOffset(0);
  };

  const change = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setOffset(0);
  };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Members</h2>
          <p className="muted">
            Browse all canonical persons. Search by name, member code, phone, or any legacy ID.
          </p>
        </div>
        <span className="count-pill">{total.toLocaleString('en-IN')} members</span>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="filters">
        <label className="grow">
          <span className="field-label">Search</span>
          <input
            type="search"
            value={q}
            onChange={(e) => change(setQ)(e.target.value)}
            placeholder="Name, SUCT code, phone, trust/center ID…"
          />
        </label>
        <label>
          <span className="field-label">Origin</span>
          <select value={origin} onChange={(e) => change(setOrigin)(e.target.value)}>
            <option value="">All origins</option>
            {meta?.origins.map((o) => (
              <option key={o.code} value={o.code}>{o.label} ({o.code})</option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Role</span>
          <select value={role} onChange={(e) => change(setRole)(e.target.value)}>
            <option value="">All roles</option>
            {meta?.roles.map((r) => (
              <option key={r.code} value={r.code}>{r.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Batch</span>
          <select value={batch} onChange={(e) => change(setBatch)(e.target.value)}>
            <option value="">All batches</option>
            {meta?.batches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label>
          <span className="field-label">Status</span>
          <select value={status} onChange={(e) => change(setStatus)(e.target.value)}>
            <option value="">Any</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <label>
          <span className="field-label">Spiritual</span>
          <select value={spiritual} onChange={(e) => change(setSpiritual)(e.target.value)}>
            <option value="">Any</option>
            <option value="none">None</option>
            <option value="pending">Spiritual Pending</option>
            <option value="active">Spiritual Active</option>
            <option value="rejected">Rejected</option>
            <option value="on_hold">On hold</option>
          </select>
        </label>
        <label>
          <span className="field-label">Sort by</span>
          <select value={sort} onChange={(e) => change(setSort)(e.target.value)}>
            <option value="name">Name A–Z</option>
            <option value="trust_id">Trust ID number (member_code unchanged)</option>
            <option value="code">Member code</option>
            <option value="origin">Origin</option>
            <option value="recent">Recently added</option>
          </select>
        </label>
      </div>

      <div className="toggle-row">
        <label className={`toggle ${hasReview ? 'on' : ''}`}>
          <input type="checkbox" checked={hasReview} onChange={(e) => { setHasReview(e.target.checked); setOffset(0); }} />
          Has pending review
        </label>
        <label className={`toggle ${hasTrustId ? 'on' : ''}`}>
          <input type="checkbox" checked={hasTrustId} onChange={(e) => { setHasTrustId(e.target.checked); setOffset(0); }} />
          Has trust ID
        </label>
        <label className={`toggle ${hasCenterId ? 'on' : ''}`}>
          <input type="checkbox" checked={hasCenterId} onChange={(e) => { setHasCenterId(e.target.checked); setOffset(0); }} />
          Has Tirunelveli/Kutralam ID
        </label>
        <label className={`toggle ${hasMultiBatch ? 'on' : ''}`}>
          <input type="checkbox" checked={hasMultiBatch} onChange={(e) => { setHasMultiBatch(e.target.checked); setOffset(0); }} />
          In multiple batches
        </label>
        <button onClick={reset}>Reset filters</button>
        {loading && <span className="muted">Loading…</span>}
      </div>

      {items.length === 0 && !loading ? (
        <p className="empty">No members match these filters.</p>
      ) : (
        <div className="table-wrap">
          <table className="directory-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Roles / batches</th>
                <th>Legacy IDs</th>
                <th>Contact</th>
                <th>Status &amp; flags</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.person_id}>
                  <td>
                    <button className="link name-link" onClick={() => onOpenPerson(p.person_id)}>
                      {p.full_name}
                    </button>
                    <div className="sub-line">
                      <span className="code">{p.member_code}</span>
                      <span className="chip origin">{labelOf(ORIGIN_LABELS, p.origin_code)}</span>
                    </div>
                  </td>
                  <td>
                    <div className="chips">
                      {p.role_labels.length ? p.role_labels.map((r) => (
                        <span className="chip role" key={r}>{r}</span>
                      )) : <span className="muted">No role recorded</span>}
                    </div>
                    {p.batches.length > 0 && <div className="sub-line muted">{p.batches.join(', ')}</div>}
                    {p.multi_batch && <div className="chip warn">Multiple batches - verify</div>}
                  </td>
                  <td>
                    <div className="id-lines">
                      <div><span className="id-kind">Trust</span> {p.trust_ids.length ? p.trust_ids.join(', ') : <span className="muted">—</span>}</div>
                      <div><span className="id-kind">Center</span> {p.center_ids.length ? p.center_ids.join(', ') : <span className="muted">—</span>}</div>
                      {p.other_id_count > 0 && <div className="sub-line muted">+{p.other_id_count} other IDs</div>}
                    </div>
                  </td>
                  <td>
                    <div>{fmt(p.phone_normalized)}</div>
                    <div className="sub-line muted">{p.email || p.city || '—'}</div>
                  </td>
                  <td>
                    <div className="chips">
                      <span className={`chip status-${p.status}`}>{p.status}</span>
                      {(p.pending_reviews > 0 || p.pending_candidates > 0) && (
                        <span className="chip warn">
                          {p.pending_reviews + p.pending_candidates} pending
                        </span>
                      )}
                      {p.documents > 0 && <span className="chip">{p.documents} form image{p.documents > 1 ? 's' : ''}</span>}
                      {p.special_session_enabled && <span className="chip ok">Special session {new Date().getFullYear()}</span>}
                      {p.spiritual_status && p.spiritual_status !== 'none' && (
                        <span className={`chip ${p.spiritual_status === 'active' ? 'ok' : 'warn'}`}>
                          Spiritual {p.spiritual_status.replace('_', ' ')}
                        </span>
                      )}
                      {p.name_sources.includes('sbi_statement') && <span className="chip">SBI name</span>}
                    </div>
                  </td>
                  <td>
                    <button className="primary small" onClick={() => onOpenPerson(p.person_id)}>
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pager">
        <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
          ← Previous
        </button>
        <span className="muted">
          Showing {total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total.toLocaleString('en-IN')}
        </span>
        <button disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>
          Next →
        </button>
      </div>
    </section>
  );
}

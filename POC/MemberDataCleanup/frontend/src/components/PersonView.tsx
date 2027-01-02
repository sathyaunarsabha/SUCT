import { useEffect, useState, type ReactNode } from 'react';
import { api, type Person, type ProfilePerson, type RelationType } from '../api';
import {
  fmt, fmtMoney, humanPairs, ID_TYPE_LABELS, labelOf, NAME_SOURCE_LABELS,
  ORIGIN_LABELS, REVIEW_LABELS,
} from '../labels';
import { MemberEditPanel } from './MemberEditPanel';
import { PersonPicker } from './PersonPicker';

type Props = {
  initialPersonId?: string;
  onChanged: () => void;
};

type Section = 'summary' | 'timeline' | 'relationships' | 'evidence' | 'edit';

type Row = Record<string, unknown>;
const v = (row: Row, key: string): string => fmt(row[key] as string | number | null | undefined);
const str = (x: unknown): string => (x == null ? '' : String(x));
const asRows = (val: unknown): Row[] => Array.isArray(val) ? (val as Row[]) : [];
const asPairs = (val: unknown): Array<[string, string]> =>
  Array.isArray(val) ? (val as Array<[string, string]>) : [];
const reasonText = (val: unknown): string => {
  if (val && typeof val === 'object' && 'reasons' in val) {
    const r = (val as { reasons?: unknown }).reasons;
    if (Array.isArray(r)) return r.map(String).join(' · ');
  }
  return val ? JSON.stringify(val) : '—';
};

function Chip({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={`chip ${tone}`.trim()}>{children}</span>;
}

function IdList({ title, items }: { title: string; items: Row[] }) {
  return (
    <div className="id-card">
      <h4>{title}</h4>
      {items.length === 0 ? (
        <p className="muted small-text">None recorded</p>
      ) : (
        <ul className="id-items">
          {items.map((i, idx) => (
            <li key={idx}>
              <strong className="id-value">{v(i, 'identifier_value')}</strong>
              <span className="muted">{labelOf(ID_TYPE_LABELS, v(i, 'identifier_type'))} · {v(i, 'source_code')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PersonView({ initialPersonId, onChanged }: Props) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Person[]>([]);
  const [detail, setDetail] = useState<ProfilePerson | null>(null);
  const [section, setSection] = useState<Section>('summary');
  const [relationTypes, setRelationTypes] = useState<RelationType[]>([]);
  const [related, setRelated] = useState<Person | null>(null);
  const [relationType, setRelationType] = useState('spouse_of');
  const [validFrom, setValidFrom] = useState('');
  const [referralProgram, setReferralProgram] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [error, setError] = useState('');

  const loadDetail = async (id: string) => {
    setError('');
    try {
      setDetail(await api.profile(id));
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void api.relationTypes().then(setRelationTypes).catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (initialPersonId) {
      setSection('summary');
      void loadDetail(initialPersonId);
    }
  }, [initialPersonId]);

  const search = async () => {
    if (!query.trim()) return;
    try {
      setMatches(await api.searchPersons(query, 40));
    } catch (e) { setError(String(e)); }
  };

  const addRel = async () => {
    if (!detail || !related) return;
    try {
      await api.addRelationship({
        person_id: detail.person_id,
        related_person_id: related.person_id,
        relation_type: relationType,
        valid_from: validFrom || undefined,
        referral_program: referralProgram || undefined,
        notes: relNotes || undefined,
      });
      setRelated(null); setValidFrom(''); setReferralProgram(''); setRelNotes('');
      await loadDetail(detail.person_id);
      onChanged();
    } catch (e) { setError(String(e)); }
  };

  const pendingReviews = asRows(detail?.review_items).filter((r) => v(r, 'status') === 'pending');
  const pendingCandidates = asRows(detail?.match_candidates).filter((r) => v(r, 'status') === 'pending');
  const conflicts = detail?.conflicts ?? [];

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Member 360</h2>
          <p className="muted">Search by name, member code, phone, or legacy ID, then explore a person's full story.</p>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="toolbar">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void search(); }}
          placeholder="Name, SUCT code, phone, trust/center ID…"
        />
        <button className="primary" onClick={() => void search()}>Search</button>
      </div>
      {matches.length > 0 && (
        <ul className="picker-results compact">
          {matches.map((p) => (
            <li key={p.person_id}>
              <button type="button" onClick={() => { setMatches([]); setDetail(null); void loadDetail(p.person_id); }}>
                <strong>{p.full_name}</strong>
                <span className="code">{p.member_code}</span>
                <span className="muted">{p.phone_normalized ?? '—'}</span>
                <Chip tone="origin">{labelOf(ORIGIN_LABELS, p.origin_code)}</Chip>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!detail ? (
        <p className="empty">Search for a person, or open one from Members, Match review, or Review queues.</p>
      ) : (
        <div className="profile">
          <div className="card profile-head">
            <div className="detail-head">
              <h3>{detail.full_name}</h3>
              <span className="code big-code">{detail.member_code}</span>
              <Chip tone="origin">{detail.origin_label}</Chip>
              <Chip tone={`status-${detail.status}`}>{detail.status}</Chip>
              {detail.special_session?.enabled && <Chip tone="ok">Special session {detail.special_session.year} enabled</Chip>}
              <Chip tone={detail.effective_spiritual_status === 'active' ? 'ok' : 'warn'}>
                Spiritual {str(detail.effective_spiritual_status).replace('_', ' ')}
              </Chip>
              {detail.spiritual_batch && <Chip>Spiritual batch: {detail.spiritual_batch}</Chip>}
              {detail.multi_batch_warning && <Chip tone="warn">Multiple batches - verify</Chip>}
              {pendingReviews.length + pendingCandidates.length > 0 && (
                <Chip tone="warn">{pendingReviews.length + pendingCandidates.length} pending issue(s)</Chip>
              )}
            </div>
            <div className="kv-grid">
              <div><span className="kv-label">Phone</span><span>{fmt(detail.phone_normalized)} <span className="muted">({fmt(detail.phone_raw)})</span></span></div>
              <div><span className="kv-label">Email</span><span>{fmt(detail.email)}</span></div>
              <div><span className="kv-label">Date of birth / Gender</span><span>{fmt(detail.date_of_birth)} / {fmt(detail.gender)}</span></div>
              <div><span className="kv-label">Address</span><span>{[detail.address, detail.city].filter(Boolean).join(', ') || '—'}</span></div>
              <div><span className="kv-label">Origin</span><span>{fmt(detail.origin_source)} {detail.origin_date ? `· ${detail.origin_date}` : ''}</span></div>
              <div><span className="kv-label">ID / document reference</span><span>{fmt(detail.document_ref)}</span></div>
              <div><span className="kv-label">Alt mobile</span><span>{fmt(detail.alt_phone)}</span></div>
              <div><span className="kv-label">Blood group</span><span>{fmt(detail.blood_group)}</span></div>
              <div><span className="kv-label">Education</span><span>{fmt(detail.education)}</span></div>
              <div><span className="kv-label">Occupation</span><span>{fmt(detail.occupation)}</span></div>
              <div><span className="kv-label">Marital / wedding</span><span>{[fmt(detail.marital_status), fmt(detail.wedding_date)].filter((x) => x !== '-').join(' / ') || '-'}</span></div>
              <div><span className="kv-label">Spouse / children</span><span>{[fmt(detail.spouse_name), fmt(detail.children_names)].filter((x) => x !== '-').join(' / ') || '-'}</span></div>
              <div><span className="kv-label">Prior meditation exp.</span><span>{fmt(detail.prior_meditation_experience)}</span></div>
              <div><span className="kv-label">Referred by / relation</span><span>{[fmt(detail.referred_by), fmt(detail.referee_relation)].filter((x) => x !== '-').join(' / ') || '-'}</span></div>
            </div>
            {(pendingReviews.length > 0 || pendingCandidates.length > 0) && (
              <div className="alert-strip">
                <strong>Needs your review:</strong>{' '}
                {pendingReviews.map((r) => `${labelOf(REVIEW_LABELS, v(r, 'item_type'))} (#${v(r, 'id')})`).concat(
                  pendingCandidates.map((c) => `possible duplicate match, score ${v(c, 'score')}`),
                ).join(' · ')}
                {' '}<button className="link" onClick={() => setSection('evidence')}>See evidence →</button>
              </div>
            )}
          </div>

          <div className="tabs profile-tabs">
            {([
              ['summary', 'Summary & identity'],
              ['timeline', `Roles & timeline (${asRows(detail.roles).length})`],
              ['relationships', `Relationships (${asRows(detail.relationships).length + asRows(detail.related_from).length})`],
              ['evidence', `Sources & conflicts (${conflicts.length})`],
              ['edit', 'Edit & admin'],
            ] as Array<[Section, string]>).map(([key, label]) => (
              <button key={key} className={`tab ${section === key ? 'active' : ''}`} onClick={() => setSection(key)}>
                {label}
              </button>
            ))}
          </div>

          {section === 'summary' && (
            <div className="card-grid">
              <div className="card">
                <h3>Two legacy IDs</h3>
                <p className="muted small-text">Trust ID and Tirunelveli/Kutralam center ID are kept separately; never renumbered.</p>
                <div className="id-grid">
                  <IdList title="Trust ID(s)" items={detail.legacy?.trust_ids ?? []} />
                  <IdList title="Center ID(s) — Tirunelveli / Kutralam" items={detail.legacy?.center_ids ?? []} />
                </div>
                <h4>Other identifiers</h4>
                {asRows(detail.legacy?.other_ids).length === 0 ? (
                  <p className="muted small-text">None</p>
                ) : (
                  <table className="compact-table">
                    <thead><tr><th>Value</th><th>Type</th><th>Source</th></tr></thead>
                    <tbody>
                      {asRows(detail.legacy?.other_ids).map((i, idx) => (
                        <tr key={idx}>
                          <td><strong>{v(i, 'identifier_value')}</strong></td>
                          <td>{labelOf(ID_TYPE_LABELS, v(i, 'identifier_type'))}</td>
                          <td className="muted">{v(i, 'source_code')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="card">
                <h3>Names recorded</h3>
                <p className="muted small-text">Member-data name vs SBI-statement name and other variants.</p>
                <table className="compact-table">
                  <thead><tr><th>Name</th><th>Where it came from</th><th /></tr></thead>
                  <tbody>
                    {asRows(detail.names).map((n, idx) => (
                      <tr key={idx}>
                        <td><strong>{v(n, 'full_name')}</strong></td>
                        <td>{labelOf(NAME_SOURCE_LABELS, v(n, 'name_source'))}</td>
                        <td>{n.is_primary ? <Chip tone="primary">Canonical</Chip> : null}</td>
                      </tr>
                    ))}
                    {asRows(detail.names).length === 0 && <tr><td colSpan={3} className="muted">No name variants</td></tr>}
                  </tbody>
                </table>
                {conflicts.length > 0 && (
                  <div className="conflict-box">
                    <h4>Differences between sources</h4>
                    {conflicts.slice(0, 4).map((c) => (
                      <div key={c.field_name} className="conflict-item">
                        <strong>{c.field_label}</strong>:{' '}
                        {c.values.map((x) => `${x.value} (${x.source}${x.current ? ', current' : ''})`).join('  |  ')}
                      </div>
                    ))}
                    <button className="link" onClick={() => setSection('evidence')}>Full source comparison →</button>
                  </div>
                )}
              </div>

              <div className="card">
                <h3>Roles at a glance</h3>
                <table className="compact-table">
                  <thead><tr><th>Role</th><th>Batch / center</th><th>Status</th><th>Valid</th></tr></thead>
                  <tbody>
                    {asRows(detail.roles).map((r, idx) => (
                      <tr key={idx}>
                        <td><Chip tone="role">{v(r, 'label')}</Chip></td>
                        <td>{[v(r, 'batch') === '—' ? '' : v(r, 'batch'), v(r, 'facility') === '—' ? '' : v(r, 'facility')].filter(Boolean).join(' · ') || '—'}</td>
                        <td>{v(r, 'status')}</td>
                        <td className="muted">{[v(r, 'valid_from'), v(r, 'valid_to')].filter((x) => x !== '—').join(' → ') || '—'}</td>
                      </tr>
                    ))}
                    {asRows(detail.roles).length === 0 && <tr><td colSpan={4} className="muted">No roles recorded</td></tr>}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <h3>Donations &amp; special-session eligibility</h3>
                <h4>Donations ({asRows(detail.donations).length})</h4>
                <table className="compact-table">
                  <thead><tr><th>Date</th><th>Amount</th><th>Mode / receipt</th></tr></thead>
                  <tbody>
                    {asRows(detail.donations).map((d, idx) => (
                      <tr key={idx}>
                        <td>{v(d, 'donation_date')}</td>
                        <td>{d.amount == null ? <span className="muted">Not captured</span> : fmtMoney(d.amount as number)}</td>
                        <td>{[v(d, 'mode'), v(d, 'receipt_no'), v(d, 'form_10be_ref')].filter((x) => x !== '—').join(' · ') || v(d, 'notes')}</td>
                      </tr>
                    ))}
                    {asRows(detail.donations).length === 0 && <tr><td colSpan={3} className="muted">No donations</td></tr>}
                  </tbody>
                </table>
                <h4>Eligibility windows</h4>
                <div className="simple-list">
                  {asRows(detail.eligibility).map((e, idx) => (
                    <div key={idx}>
                      <span>{v(e, 'year')}: {v(e, 'eligible_from')} → {v(e, 'eligible_to')}</span>
                      <span className="muted small-text">{v(e, 'notes')}</span>
                    </div>
                  ))}
                  {asRows(detail.eligibility).length === 0 && <div className="muted">None derived</div>}
                </div>
              </div>

              <div className="card">
                <h3>Form images ({asRows(detail.documents).length})</h3>
                {asRows(detail.documents).length === 0 ? (
                  <p className="muted">No form images linked to this member.</p>
                ) : (
                  <table className="compact-table">
                    <thead><tr><th>File</th><th>Status</th><th>ID hint / folder</th></tr></thead>
                    <tbody>
                      {asRows(detail.documents).map((d, idx) => (
                        <tr key={idx}>
                          <td>{v(d, 'file_name')}</td>
                          <td><Chip tone={v(d, 'status') === 'linked' ? 'ok' : 'warn'}>{v(d, 'status').replace(/_/g, ' ')}</Chip></td>
                          <td className="muted">{[v(d, 'matched_identifier'), v(d, 'folder')].filter((x) => x !== '—').join(' · ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {section === 'timeline' && (
            <div className="card-grid">
              <div className="card">
                <h3>Chronological story</h3>
                <p className="muted small-text">Overlapping roles, donations, eligibility and session attendance in date order.</p>
                <div className="timeline">
                  {asRows(detail.timeline).map((t, idx) => (
                    <div className={`timeline-item kind-${v(t, 'kind')}`} key={idx}>
                      <span className="timeline-date">{v(t, 'date')}</span>
                      <div>
                        <div className="timeline-title">
                          <Chip tone={v(t, 'kind') === 'role' ? 'role' : ''}>{v(t, 'kind')}</Chip>
                          <strong>{v(t, 'label')}</strong>
                          {v(t, 'status') !== '—' && <span className="muted">({v(t, 'status')})</span>}
                          {v(t, 'end_date') !== '—' && <span className="muted">until {v(t, 'end_date')}</span>}
                        </div>
                        {v(t, 'detail') !== '—' && <div className="muted small-text">{v(t, 'detail')}</div>}
                      </div>
                    </div>
                  ))}
                  {asRows(detail.timeline).length === 0 && <p className="muted">No dated events recorded.</p>}
                </div>
              </div>
              <div className="card">
                <h3>Session attendance ({asRows(detail.attendance).length})</h3>
                <table className="compact-table">
                  <thead><tr><th>Date</th><th>Session</th><th>Type</th><th>Marker</th><th>Status</th></tr></thead>
                  <tbody>
                    {asRows(detail.attendance).map((a, idx) => (
                      <tr key={idx} className={v(a, 'session_status') === 'cancelled' ? 'row-cancelled' : ''}>
                        <td>{v(a, 'session_date')}</td>
                        <td>{v(a, 'session_label')}</td>
                        <td>{v(a, 'session_type')}</td>
                        <td>{v(a, 'present_label')}</td>
                        <td>{v(a, 'session_status') === 'cancelled' ? <Chip tone="warn">Cancelled</Chip> : 'Held'}</td>
                      </tr>
                    ))}
                    {asRows(detail.attendance).length === 0 && <tr><td colSpan={5} className="muted">No attendance rows</td></tr>}
                  </tbody>
                </table>
                {asRows(detail.sittings).length > 0 && (
                  <>
                    <h4>Mounam sittings</h4>
                    <div className="simple-list">
                      {asRows(detail.sittings).map((s, idx) => (
                        <div key={idx}><span>Sitting {v(s, 'sitting_no')}</span><strong>{v(s, 'batch_date')}</strong></div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'relationships' && (
            <div className="card-grid">
              <div className="card">
                <h3>Family, social &amp; referrer links</h3>
                {(['family', 'social', 'referral', 'organizational', 'other'] as const).map((cat) => {
                  const rows = asRows(detail.relationships).filter((r) => v(r, 'category') === cat);
                  if (!rows.length) return null;
                  return (
                    <div key={cat}>
                      <h4>{cat.charAt(0).toUpperCase() + cat.slice(1)}</h4>
                      <table className="compact-table">
                        <thead><tr><th>Relation</th><th>Person</th><th>Valid / notes</th></tr></thead>
                        <tbody>
                          {rows.map((r, idx) => (
                            <tr key={idx}>
                              <td>{v(r, 'relation_label')}</td>
                              <td>
                                <button className="link" onClick={() => void loadDetail(v(r, 'related_person_id'))}>
                                  {v(r, 'related_name')}
                                </button>
                                <div className="sub-line"><span className="code">{v(r, 'related_code')}</span></div>
                              </td>
                              <td className="muted">
                                {[v(r, 'valid_from') === '—' ? '' : v(r, 'valid_from'), v(r, 'status'), v(r, 'referral_program'), v(r, 'notes')]
                                  .filter(Boolean).join(' · ') || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
                {asRows(detail.relationships).length === 0 && <p className="muted">No outgoing relationships recorded.</p>}

                {asRows(detail.related_from).length > 0 && (
                  <>
                    <h4>Others who point to this member</h4>
                    <ul className="plain-list">
                      {asRows(detail.related_from).map((r, idx) => (
                        <li key={idx}>
                          <button className="link" onClick={() => void loadDetail(v(r, 'person_id'))}>
                            {v(r, 'related_name')} ({v(r, 'related_code')})
                          </button>: {v(r, 'relation_label')} this member
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="card">
                <h3>Add a relationship</h3>
                <PersonPicker label="Related person" excludeId={detail.person_id} onSelect={setRelated} />
                <div className="toolbar">
                  <label>
                    Relation type:{' '}
                    <select value={relationType} onChange={(e) => setRelationType(e.target.value)}>
                      {relationTypes.map((rt) => (
                        <option key={rt.code} value={rt.code}>{rt.label} ({rt.category})</option>
                      ))}
                    </select>
                  </label>
                  <label>Valid from: <input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} /></label>
                  <label>Referral program: <input value={referralProgram} onChange={(e) => setReferralProgram(e.target.value)} placeholder="optional" /></label>
                  <label>Notes: <input value={relNotes} onChange={(e) => setRelNotes(e.target.value)} placeholder="optional" /></label>
                  <button className="primary" disabled={!related} onClick={() => void addRel()}>Add relationship</button>
                </div>
                {related && <p className="muted">{detail.full_name} → {relationType} → {related.full_name} ({related.member_code})</p>}
              </div>
            </div>
          )}

          {section === 'edit' && (
            <MemberEditPanel
              person={detail}
              onSaved={() => {
                void loadDetail(detail.person_id);
                onChanged();
              }}
            />
          )}

          {section === 'evidence' && (
            <div className="card-stack">
              <div className="card">
                <h3>Differences between sources</h3>
                {conflicts.length === 0 ? (
                  <p className="muted">No conflicting field values recorded.</p>
                ) : (
                  <table className="compact-table">
                    <thead><tr><th>Field</th><th>Values seen (and where)</th></tr></thead>
                    <tbody>
                      {conflicts.map((c) => (
                        <tr key={c.field_name}>
                          <td><strong>{c.field_label}</strong></td>
                          <td>
                            <div className="chips">
                              {c.values.map((x, i) => (
                                <span key={i} className={`chip ${x.current ? 'primary' : 'warn'}`}>
                                  {String(x.value)} · {String(x.source)}{x.current ? ' (current)' : ''}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="card">
                <h3>Field provenance — where each value came from</h3>
                <table className="compact-table">
                  <thead><tr><th>Field</th><th>Value</th><th>Source</th><th>Current?</th></tr></thead>
                  <tbody>
                    {asRows(detail.provenance).map((p, idx) => (
                      <tr key={idx}>
                        <td>{v(p, 'field_label')}</td>
                        <td><strong>{v(p, 'value')}</strong></td>
                        <td>{[v(p, 'source_code'), v(p, 'sheet_name'), v(p, 'row_number') === '—' ? '' : `row ${v(p, 'row_number')}`].filter(Boolean).join(' · ')}</td>
                        <td>{p.is_current ? <Chip tone="ok">Yes</Chip> : 'No'}</td>
                      </tr>
                    ))}
                    {asRows(detail.provenance).length === 0 && <tr><td colSpan={4} className="muted">No provenance entries</td></tr>}
                  </tbody>
                </table>
              </div>

              {(pendingReviews.length > 0 || asRows(detail.review_items).length > 0) && (
                <div className="card">
                  <h3>Review items for this member</h3>
                  <table className="compact-table">
                    <thead><tr><th>Issue</th><th>Status</th><th>Details</th></tr></thead>
                    <tbody>
                      {asRows(detail.review_items).map((r, idx) => (
                        <tr key={idx}>
                          <td>{labelOf(REVIEW_LABELS, v(r, 'item_type'))}</td>
                          <td><Chip tone={v(r, 'status') === 'pending' ? 'warn' : 'ok'}>{v(r, 'status')}</Chip></td>
                          <td>
                            <div className="pair-list">
                              {humanPairs(r.payload).slice(0, 8).map(([k, val]) => (
                                <div key={k}><span>{k}:</span> {val}</div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {asRows(detail.match_candidates).length > 0 && (
                <div className="card">
                  <h3>Possible duplicate matches</h3>
                  <table className="compact-table">
                    <thead><tr><th>Score</th><th>Status</th><th>Source row</th><th>Reasons / raw values</th></tr></thead>
                    <tbody>
                      {asRows(detail.match_candidates).map((m, idx) => (
                        <tr key={idx}>
                          <td><strong>{v(m, 'score')}</strong></td>
                          <td>{v(m, 'status')}</td>
                          <td>{[v(m, 'source_code'), v(m, 'sheet_name'), v(m, 'row_number') === '—' ? '' : `row ${v(m, 'row_number')}`].filter(Boolean).join(' · ')}</td>
                          <td>
                            <div className="small-text">{reasonText(m.reasons)}</div>
                            <div className="pair-list">
                              {asPairs(m.raw_pairs).slice(0, 6).map(([k, val], j) => (
                                <div key={j}><span>{k}:</span> {val}</div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="card">
                <h3>Original source rows ({asRows(detail.source_records).length})</h3>
                <p className="muted small-text">Exact raw values from each spreadsheet/import that contributed to this person.</p>
                {asRows(detail.source_records).map((s, idx) => (
                  <details className="source-row" key={idx}>
                    <summary>
                      <span className="badge">{v(s, 'source_code')}</span>
                      <strong>{v(s, 'sheet_name')}</strong>
                      <span className="muted">row {v(s, 'row_number')}</span>
                      <Chip tone={v(s, 'link_status') === 'linked' ? 'ok' : 'warn'}>{v(s, 'link_status')}</Chip>
                      {v(s, 'highlight_reason') !== '—' && <span className="warn-text">{v(s, 'highlight_reason')}</span>}
                    </summary>
                    <div className="pair-list">
                      {asPairs(s.raw_pairs).map(([k, val], j) => (
                        <div key={j}><span>{k}:</span> {val}</div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

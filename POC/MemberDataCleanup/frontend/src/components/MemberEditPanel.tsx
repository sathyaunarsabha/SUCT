import { useEffect, useState } from 'react';
import { adminApi, type ProfilePerson, type SourceSuggestion } from '../api';
import { PersonPicker } from './PersonPicker';

type Props = {
  person: ProfilePerson;
  onSaved: () => void;
};

const EDIT_FIELDS: Array<[keyof ProfilePerson, string, string?]> = [
  ['full_name', 'Full name (member data)'],
  ['phone_raw', 'Mobile'],
  ['alt_phone', 'Alt mobile'],
  ['email', 'Email'],
  ['date_of_birth', 'Date of birth', 'date'],
  ['gender', 'Gender'],
  ['blood_group', 'Blood group'],
  ['education', 'Education (eduqual)'],
  ['occupation', 'Occupation'],
  ['marital_status', 'Marital status'],
  ['wedding_date', 'Wedding date', 'date'],
  ['spouse_name', 'Spouse name'],
  ['children_names', 'Children names'],
  ['prior_meditation_experience', 'Prior meditation experience'],
  ['referred_by', 'Referred by'],
  ['referee_relation', 'Referee relation'],
  ['address', 'Address'],
  ['city', 'City'],
  ['document_ref', 'ID / document reference'],
  ['status', 'Member status'],
  ['notes', 'Notes'],
];

const REFEREE_RELATIONS = [
  '', 'parent', 'spouse', 'sibling', 'child', 'friend', 'relative',
  'teacher', 'guru', 'colleague', 'neighbor', 'other',
];

const ROLE_TYPES = [
  'thulir', 'gurukulam', 'pattarai', 'mouna_yogigal', 'non_pattarai',
  'donor', 'mounam_participant', 'visitor', 'volunteer', 'staff',
  'maintenance_staff', 'trustee',
];

const str = (val: unknown): string => (val == null ? '' : String(val));

export function MemberEditPanel({ person, onSaved }: Props) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [spiritualStatus, setSpiritualStatus] = useState(person.spiritual_status ?? 'none');
  const [spiritualBatch, setSpiritualBatch] = useState(person.spiritual_batch ?? '');
  const [roleType, setRoleType] = useState('pattarai');
  const [roleBatch, setRoleBatch] = useState('');
  const [roleFacility, setRoleFacility] = useState('');
  const [roleStatus, setRoleStatus] = useState('active');
  const [roleFrom, setRoleFrom] = useState('');
  const [roleTo, setRoleTo] = useState('');
  const [sources, setSources] = useState<Array<Record<string, unknown>>>([]);
  const [detachId, setDetachId] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<SourceSuggestion[]>([]);
  const [attachTarget, setAttachTarget] = useState<{ person_id: string; full_name: string; member_code: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const reload = () => {
    void adminApi.personSourceRecords(person.person_id).then(setSources).catch((e) => setError(String(e)));
    const initial: Record<string, string> = {};
    const record = person as unknown as Record<string, unknown>;
    for (const [key] of EDIT_FIELDS) initial[String(key)] = str(record[String(key)]);
    setForm(initial);
    setSpiritualStatus(person.spiritual_status ?? 'none');
    setSpiritualBatch(person.spiritual_batch ?? '');
  };

  useEffect(reload, [person.person_id, person.spiritual_status, person.spiritual_batch]);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setError(''); setMessage('');
    try {
      await fn();
      setMessage(ok);
      onSaved();
    } catch (e) {
      setError(String(e));
    }
  };

  const savePerson = () => run(async () => {
    await adminApi.updatePerson(person.person_id, {
      ...form,
      spiritual_status: spiritualStatus,
      spiritual_batch: spiritualBatch || null,
    });
  }, 'Member details saved.');

  const saveSpiritual = () => run(async () => {
    await adminApi.updatePerson(person.person_id, {
      spiritual_status: spiritualStatus,
      spiritual_batch: spiritualBatch || null,
    });
  }, 'Spiritual approval updated.');

  const addRole = () => run(async () => {
    await adminApi.addRole(person.person_id, {
      role_type: roleType,
      batch: roleBatch || null,
      facility: roleFacility || null,
      status: roleStatus,
      valid_from: roleFrom || null,
      valid_to: roleTo || null,
    });
    setRoleBatch(''); setRoleFacility(''); setRoleFrom(''); setRoleTo('');
  }, 'Role added.');

  const deleteRole = (id: unknown) => run(async () => {
    await adminApi.deleteRole(Number(id));
  }, 'Role removed.');

  const dedupeRoles = () => run(async () => {
    const res = await adminApi.dedupeRoles(person.person_id);
    setMessage(`Removed ${res.removed_count} duplicate role row(s).`);
  }, '');

  const detach = async (id: number) => {
    setError(''); setMessage(''); setDetachId(id); setSuggestions([]); setAttachTarget(null);
    try {
      const res = await adminApi.detachSource(id, 'Wrong linked source row detached by admin');
      setSuggestions(res.suggestions);
      setMessage('Source row detached and ignored for future imports. Pick a matching person below to attach manually.');
      onSaved();
      reload();
    } catch (e) { setError(String(e)); }
  };

  const attach = async (id: number) => {
    if (!attachTarget) return;
    await run(async () => {
      await adminApi.attachSource(id, attachTarget.person_id);
      setDetachId(null); setSuggestions([]); setAttachTarget(null);
      reload();
    }, 'Source row attached manually to selected person.');
  };

  return (
    <div className="card-stack">
      {message && <p className="ok-text">{message}</p>}
      {error && <p className="error">{error}</p>}

      <div className="card">
        <div className="detail-head">
          <h3>Spiritual approval</h3>
          {person.special_session?.enabled && (
            <span className="chip ok">
              Special session enabled ({person.special_session.year}, via {person.special_session.source})
            </span>
          )}
          <span className="chip warn">
            Computed: {str(person.effective_spiritual_status).replace('_', ' ')}
          </span>
        </div>
        <p className="muted small-text">
          If a member is special-session eligible (Jan-Dec) or appears in the special-session Excel (ZOOM_SS), they are spiritually active.
          Pending spiritual requests stay separate from membership status.
        </p>
        <div className="toolbar">
          <label>Spiritual status:
            <select value={spiritualStatus} onChange={(e) => setSpiritualStatus(e.target.value)}>
              <option value="none">None</option>
              <option value="pending">Spiritual Pending</option>
              <option value="active">Spiritual Active</option>
              <option value="rejected">Rejected</option>
              <option value="on_hold">On hold</option>
            </select>
          </label>
          <label>Spiritual batch:
            <input value={spiritualBatch} onChange={(e) => setSpiritualBatch(e.target.value)} placeholder="Assign or create batch name" />
          </label>
          <button className="primary" onClick={() => void saveSpiritual()}>Save spiritual approval</button>
        </div>
        {person.special_session?.zoom_ss_rows?.length ? (
          <p className="small-text muted">ZOOM_SS evidence rows: {person.special_session.zoom_ss_rows.map((r) => `#${str(r.row_number)}`).join(', ')}</p>
        ) : null}
      </div>

      <div className="card">
        <h3>Edit member details (MASTER Member + volunteer fields)</h3>
        <p className="muted small-text">member_code is immutable; edits are recorded in the admin log when logging is enabled.</p>
        <div className="edit-grid">
          {EDIT_FIELDS.map(([key, label, kind]) => (
            <label key={String(key)}>
              <span className="field-label">{label}</span>
              {String(key) === 'referee_relation' ? (
                <select
                  value={form[String(key)] ?? ''}
                  onChange={(e) => setForm({ ...form, [String(key)]: e.target.value })}
                >
                  {REFEREE_RELATIONS.map((r) => <option key={r} value={r}>{r || 'Select relation'}</option>)}
                  {form[String(key)] && !REFEREE_RELATIONS.includes(form[String(key)]) && (
                    <option value={form[String(key)]}>{form[String(key)]}</option>
                  )}
                </select>
              ) : kind === 'date' ? (
                <input type="date" value={form[String(key)] ?? ''} onChange={(e) => setForm({ ...form, [String(key)]: e.target.value })} />
              ) : (
                <input value={form[String(key)] ?? ''} onChange={(e) => setForm({ ...form, [String(key)]: e.target.value })} />
              )}
            </label>
          ))}
        </div>
        <button className="primary" onClick={() => void savePerson()}>Save member details</button>
      </div>

      <div className="card">
        <div className="detail-head">
          <h3>Roles &amp; batches</h3>
          <button onClick={() => void dedupeRoles()}>Remove duplicate role rows</button>
        </div>
        {person.multi_batch_warning && <p className="error">{person.multi_batch_warning}</p>}
        <table className="compact-table">
          <thead><tr><th>ID</th><th>Role</th><th>Batch</th><th>Facility</th><th>Status</th><th>Valid</th><th>Source</th><th /></tr></thead>
          <tbody>
            {(person.roles ?? []).map((r) => (
              <tr key={str(r.id)}>
                <td>{str(r.id)}</td>
                <td>{str(r.label || r.role_type)}</td>
                <td>{str(r.batch)}</td>
                <td>{str(r.facility)}</td>
                <td>{str(r.status)}</td>
                <td className="muted">{[str(r.valid_from), str(r.valid_to)].filter((x) => x && x !== '-').join(' to ')}</td>
                <td className="muted">{str(r.source_record_id)}</td>
                <td><button className="small" onClick={() => void deleteRole(r.id)}>Remove</button></td>
              </tr>
            ))}
            {(person.roles ?? []).length === 0 && <tr><td colSpan={8} className="muted">No roles</td></tr>}
          </tbody>
        </table>
        <div className="toolbar">
          <label>Role type:
            <select value={roleType} onChange={(e) => setRoleType(e.target.value)}>
              {ROLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>Batch: <input value={roleBatch} onChange={(e) => setRoleBatch(e.target.value)} placeholder="e.g. Pattarai1" /></label>
          <label>Facility: <input value={roleFacility} onChange={(e) => setRoleFacility(e.target.value)} placeholder="Tirunelveli / Kutralam" /></label>
          <label>Status:
            <select value={roleStatus} onChange={(e) => setRoleStatus(e.target.value)}>
              <option value="active">active</option><option value="completed">completed</option>
              <option value="on_hold">on_hold</option><option value="ended">ended</option>
            </select>
          </label>
          <label>From: <input type="date" value={roleFrom} onChange={(e) => setRoleFrom(e.target.value)} /></label>
          <label>To: <input type="date" value={roleTo} onChange={(e) => setRoleTo(e.target.value)} /></label>
          <button className="primary" onClick={() => void addRole()}>Add role</button>
        </div>
      </div>

      <div className="card">
        <h3>Linked source rows (detach wrong links)</h3>
        <p className="muted small-text">Detaching a wrong row removes its roles/provenance and ignores that source row on re-import. You can then attach it manually to the correct person.</p>
        {sources.length === 0 && <p className="muted">No linked source rows.</p>}
        {sources.map((s) => {
          const id = Number(s.id);
          return (
            <details className="source-row" key={id}>
              <summary>
                <span className="badge">{str(s.source_code)}</span>
                <strong>{str(s.sheet_name)}</strong>
                <span className="muted">row {str(s.row_number)}</span>
                <span className="chip">{str(s.link_status)}</span>
                <button className="small" onClick={(e) => { e.preventDefault(); void detach(id); }}>
                  Detach &amp; ignore
                </button>
              </summary>
              <div className="pair-list">
                {Object.entries((s.raw_json ?? {}) as Record<string, unknown>).slice(0, 12).map(([k, val]) => (
                  <div key={k}><span>{k}:</span> {str(val)}</div>
                ))}
              </div>
            </details>
          );
        })}

        {detachId !== null && (
          <div className="conflict-box">
            <h4>Attach source row #{detachId} to the correct person</h4>
            {suggestions.length > 0 && (
              <div className="chips">
                {suggestions.map((s) => (
                  <button key={s.person_id} className="small" onClick={() => setAttachTarget(s)}>
                    {s.full_name} ({s.member_code}) - {s.reason}
                  </button>
                ))}
              </div>
            )}
            <PersonPicker label="Or search for the correct person" onSelect={setAttachTarget} />
            {attachTarget && (
              <div className="toolbar">
                <span>Attach to <strong>{attachTarget.full_name}</strong> ({attachTarget.member_code})</span>
                <button className="primary" onClick={() => void attach(detachId)}>Attach manually</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

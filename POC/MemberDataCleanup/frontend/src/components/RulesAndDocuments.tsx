import { useEffect, useState } from 'react';
import { api, type DocumentLink, type PolicyRule } from '../api';

export function RulesAndDocuments() {
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [docs, setDocs] = useState<DocumentLink[]>([]);
  const [status, setStatus] = useState('');
  const [calendar, setCalendar] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      api.policyRules(),
      api.documents(status, 200),
      api.sessionCalendar(),
    ])
      .then(([r, d, c]) => {
        setRules(r);
        setDocs(d);
        setCalendar(c);
        setError('');
      })
      .catch((e) => setError(String(e)));
  }, [status]);

  return (
    <section>
      <h2>Rules, calendar &amp; form images</h2>
      {error && <p className="error">{error}</p>}

      <div className="sub-section">
        <h4>Time-dependent policy rules <span className="badge">{rules.length}</span></h4>
        <table>
          <thead>
            <tr>
              <th>Code</th><th>Title</th><th>Effective</th><th>Rule (JSON)</th><th>Source</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.rule_code}>
                <td><code>{r.rule_code}</code></td>
                <td>{r.title}</td>
                <td>{r.effective_from ?? '—'} → {r.effective_to ?? 'open'}</td>
                <td><code>{r.rule_json}</code></td>
                <td>{r.source ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sub-section">
        <h4>Zoom session calendar <span className="badge">{calendar.length}</span></h4>
        <table>
          <thead>
            <tr><th>Date</th><th>Weekday</th><th>Batch</th><th>Session</th><th>Status</th><th>Participants</th></tr>
          </thead>
          <tbody>
            {calendar.slice(0, 30).map((c, i) => (
              <tr key={i}>
                <td>{String(c.session_date ?? '—')}</td>
                <td>{String(c.weekday ?? '—')}</td>
                <td>{String(c.batch ?? '—')}</td>
                <td>{String(c.session_label ?? '—')}</td>
                <td>{String(c.status ?? '—')}</td>
                <td>{String(c.participants ?? '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sub-section">
        <h4>Form images vs MASTER <span className="badge">{docs.length}</span></h4>
        <div className="toolbar">
          <label>
            Status:{' '}
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All</option>
              <option value="linked">Linked</option>
              <option value="missing_from_master">Missing from MASTER</option>
              <option value="needs_review">Needs review</option>
            </select>
          </label>
        </div>
        <table>
          <thead>
            <tr><th>File</th><th>Folder</th><th>ID hint</th><th>Status</th><th>Member</th></tr>
          </thead>
          <tbody>
            {docs.slice(0, 100).map((d) => (
              <tr key={d.id}>
                <td>{d.file_name}</td>
                <td>{d.folder ?? '—'}</td>
                <td>{d.matched_identifier ?? '—'}</td>
                <td>{d.status}</td>
                <td>{d.member_code ? `${d.member_code} ${d.full_name ?? ''}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

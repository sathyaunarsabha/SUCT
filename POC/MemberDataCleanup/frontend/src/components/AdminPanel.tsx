import { useEffect, useState } from 'react';
import { adminApi, type BackupFile, type ChangeLogEntry } from '../api';

type Props = { onChanged: () => void };

export function AdminPanel({ onChanged }: Props) {
  const [settings, setSettings] = useState<Record<string, { value: string }>>({});
  const [log, setLog] = useState<ChangeLogEntry[]>([]);
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const reload = async () => {
    try {
      const [s, l, b] = await Promise.all([adminApi.settings(), adminApi.changeLog(100), adminApi.backups()]);
      setSettings(s); setLog(l); setBackups(b);
      setError('');
    } catch (e) { setError(String(e)); }
  };

  useEffect(() => { void reload(); }, []);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setMessage(''); setError('');
    try { await fn(); setMessage(ok); await reload(); onChanged(); }
    catch (e) { setError(String(e)); }
  };

  const loggingOn = settings.audit_logging_enabled?.value === '1';
  const everyEdits = settings.auto_backup_every_edits?.value ?? '10';

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Admin</h2>
          <p className="muted">Edit logging, revert history, automatic zip backups and bulk cleanup actions (local only).</p>
        </div>
      </div>
      {message && <p className="ok-text">{message}</p>}
      {error && <p className="error">{error}</p>}

      <div className="card-stack">
        <div className="card">
          <h3>Settings</h3>
          <div className="toolbar">
            <label className={`toggle ${loggingOn ? 'on' : ''}`}>
              <input
                type="checkbox"
                checked={loggingOn}
                onChange={(e) => void run(
                  () => adminApi.updateSettings({ audit_logging_enabled: e.target.checked }).then(() => undefined),
                  e.target.checked ? 'Edit logging enabled.' : 'Edit logging disabled.',
                )}
              />
              Log portal edits with before/after (recommended when live)
            </label>
            <label>Auto zip backup every
              <input
                type="number" min={0} max={10000} style={{ width: 80 }}
                value={everyEdits}
                onChange={(e) => setSettings({ ...settings, auto_backup_every_edits: { value: e.target.value } })}
              />
              edits
            </label>
            <button onClick={() => void run(
              () => adminApi.updateSettings({ auto_backup_every_edits: Number(everyEdits) }).then(() => undefined),
              'Backup interval saved.',
            )}>Save interval</button>
          </div>
        </div>

        <div className="card">
          <div className="detail-head">
            <h3>Edit log &amp; revert</h3>
            <button onClick={() => void run(
              () => adminApi.dedupeAllRoles().then((r) => setMessage(`Removed ${r.removed_total} duplicate role rows globally.`)),
              '',
            )}>Dedupe all duplicate roles</button>
            <button onClick={() => void run(
              () => adminApi.importNewMemberStubs().then((r) => setMessage(
                `Created ${r.created.length} pending spiritual stubs; ${r.skipped.length} forms matched existing persons.`,
              )),
              '',
            )}>Import NewMemberRequestForms_WithoutID stubs</button>
          </div>
          <p className="muted small-text">Revert is supported for member edits, role edits/deletes, and source detach/attach actions.</p>
          <table className="compact-table">
            <thead><tr><th>#</th><th>When</th><th>Actor</th><th>Action</th><th>Summary</th><th /></tr></thead>
            <tbody>
              {log.map((e) => (
                <tr key={e.id}>
                  <td>{e.id}</td>
                  <td className="muted">{e.created_at}</td>
                  <td>{e.actor}</td>
                  <td>{e.action}</td>
                  <td>{e.summary}</td>
                  <td>
                    {!e.reverted_at && !['backup_created', 'settings_change', 'restore_backup', 'revert'].includes(e.action) && (
                      <button className="small" onClick={() => void run(
                        () => adminApi.revert(e.id).then(() => undefined),
                        `Reverted edit #${e.id}.`,
                      )}>Revert</button>
                    )}
                    {e.reverted_at && <span className="muted">Reverted</span>}
                  </td>
                </tr>
              ))}
              {log.length === 0 && <tr><td colSpan={6} className="muted">No logged edits yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="detail-head">
            <h3>Backups (data/backups)</h3>
            <button className="primary" onClick={() => void run(
              () => adminApi.backup().then(() => undefined),
              'Backup zip created.',
            )}>Create backup zip now</button>
          </div>
          <p className="muted small-text">A zip of data/member_cleanup.db is created automatically every {everyEdits} logged edits. Restoring first makes a safety backup.</p>
          <table className="compact-table">
            <thead><tr><th>File</th><th>Size</th><th>Created</th><th /></tr></thead>
            <tbody>
              {backups.map((b) => (
                <tr key={b.name}>
                  <td>{b.name}</td>
                  <td className="muted">{(b.size / 1024).toFixed(0)} KB</td>
                  <td className="muted">{b.modified_at}</td>
                  <td>
                    <button className="small" onClick={() => {
                      if (window.confirm(`Restore ${b.name}? Current database will be replaced (a safety backup is made first).`)) {
                        void run(() => adminApi.restore(b.name).then(() => undefined), `Restored ${b.name}`);
                      }
                    }}>Restore</button>
                  </td>
                </tr>
              ))}
              {backups.length === 0 && <tr><td colSpan={4} className="muted">No backups yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

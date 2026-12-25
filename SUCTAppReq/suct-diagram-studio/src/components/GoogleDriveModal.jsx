import { useState } from 'react';
import { Cloud, CloudDownload, CloudUpload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  getOrRefreshDriveToken,
  loadWorkspaceFromDrive,
  saveWorkspaceToDrive,
} from '../utils/googleDriveSync';

export default function GoogleDriveModal({
  clientId,
  onChangeClientId,
  tokenObj,
  onTokenChange,
  autoSync,
  onToggleAutoSync,
  onSyncStatusChange,
  getWorkspaceBundle,
  onRestoreBundle,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const ensureToken = async () => {
    const fresh = await getOrRefreshDriveToken(clientId, tokenObj);
    onTokenChange(fresh);
    return fresh.accessToken;
  };

  const handleSave = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    onSyncStatusChange('syncing');
    try {
      const token = await ensureToken();
      const bundle = getWorkspaceBundle();
      const saved = await saveWorkspaceToDrive(token, bundle);
      const timeStr = saved.modifiedTime
        ? new Date(saved.modifiedTime).toLocaleString()
        : new Date().toLocaleString();
      onSyncStatusChange('synced');
      setStatusMsg(`Saved "${saved.name}" to Google Drive (${timeStr}).`);
    } catch (err) {
      onTokenChange(null);
      onSyncStatusChange('error');
      setErrorMsg(err?.message || 'Failed to save to Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoad = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const token = await ensureToken();
      const { file, bundle } = await loadWorkspaceFromDrive(token);
      if (!bundle || (!bundle.canvasData && !bundle.mermaidData && !bundle.decisionNotes)) {
        throw new Error('The Drive file does not contain valid SUCT workspace data.');
      }
      if (
        !window.confirm(
          `Load "${file.name}" from Google Drive? A local rollback snapshot will be saved first.`
        )
      ) {
        setBusy(false);
        return;
      }
      onRestoreBundle(bundle);
      onSyncStatusChange('synced');
      setStatusMsg(`Loaded "${file.name}" from Google Drive.`);
    } catch (err) {
      onTokenChange(null);
      onSyncStatusChange('error');
      setErrorMsg(err?.message || 'Failed to load from Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-backdrop" role="dialog" aria-modal="true" aria-label="Google Drive Sync">
      <div className="gdrive-card">
        <div className="exp-drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} style={{ color: '#60a5fa' }} />
            <div>
              <span className="exp-tag">Cloud Backup</span>
              <h3>Google Drive Workspace Sync</h3>
            </div>
          </div>
          <button type="button" className="exp-icon-btn" onClick={onClose} title="Close">
            <X size={15} />
          </button>
        </div>

        <div className="gdrive-body">
          <label className="auth-field">
            <span>Google OAuth Client ID (Web Application)</span>
            <input
              type="text"
              value={clientId}
              onChange={(e) => onChangeClientId(e.target.value)}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
            />
          </label>
          <p className="gdrive-hint">
            In Google Cloud Console, enable <strong>Google Drive API</strong> and add{' '}
            <code>{window.location.origin}</code> under <strong>Authorized JavaScript origins</strong>.
          </p>

          <label className="exp-resolve-chk" style={{ padding: '4px 0' }}>
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => onToggleAutoSync(e.target.checked)}
            />
            <span>Auto-sync changes to Google Drive after connecting (~2s debounce)</span>
          </label>

          <div className="gdrive-actions">
            <button
              type="button"
              className="ce-action-btn ce-action-primary"
              disabled={busy || !clientId.trim()}
              onClick={handleSave}
            >
              <CloudUpload size={15} />
              <span>{busy ? 'Syncing...' : 'Save Workspace to Drive'}</span>
            </button>
            <button
              type="button"
              className="ce-action-btn"
              disabled={busy || !clientId.trim()}
              onClick={handleLoad}
            >
              <CloudDownload size={15} />
              <span>Load from Drive</span>
            </button>
          </div>

          {statusMsg && (
            <div className="gdrive-msg is-ok">
              <CheckCircle2 size={14} />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="gdrive-msg is-err">
              <AlertCircle size={14} />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

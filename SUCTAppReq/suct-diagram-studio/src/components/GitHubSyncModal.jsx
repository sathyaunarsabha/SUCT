import { useState } from 'react';
import { GitBranch, Upload, Download, CheckCircle2, X } from 'lucide-react';
import {
  loadGitHubConfig,
  saveGitHubConfig,
  pullStatusesFromGitHub,
  pushAllSpecKitToGitHub,
} from '../utils/githubSpecSync';
import { SPEC_STORAGE_KEY } from './SpecStudio';

export default function GitHubSyncModal({
  getWorkspaceBundle,
  openDecisions,
  decisionNotes,
  onSyncedSpecs,
  onSyncStatusChange,
  onClose,
}) {
  const [config, setConfig] = useState(() => loadGitHubConfig());
  const [commitMsg, setCommitMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const updateCfg = (patch) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveGitHubConfig(next);
      return next;
    });
  };

  const readLocalSpecs = () => {
    try {
      const raw = localStorage.getItem(SPEC_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.specs) ? parsed.specs : [];
    } catch {
      return [];
    }
  };

  const handlePullStatuses = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await pullStatusesFromGitHub(config);
      const localSpecs = readLocalSpecs();
      let updatedCount = 0;
      const nextSpecs = localSpecs.map((s) => {
        const remoteStatus = res.statusMap[s.id];
        if (remoteStatus && remoteStatus !== s.status) {
          updatedCount += 1;
          return { ...s, status: remoteStatus };
        }
        return s;
      });

      if (updatedCount > 0) {
        try {
          localStorage.setItem(
            SPEC_STORAGE_KEY,
            JSON.stringify({ specs: nextSpecs, activeId: nextSpecs[0]?.id || '' })
          );
          window.dispatchEvent(new Event('suct-storage-updated'));
        } catch {
          // ignore
        }
        onSyncedSpecs?.();
      }

      updateCfg({ lastCommitSha: res.headSha });
      onSyncStatusChange?.('synced');
      setStatusMsg(
        `Scanned ${res.filesScanned} Spec Kit file(s) on ${res.repoSlug}@${res.branch} · updated ${updatedCount} status(es).`
      );
    } catch (err) {
      setErrorMsg(err?.message || 'GitHub status pull failed.');
      onSyncStatusChange?.('error');
    } finally {
      setBusy(false);
    }
  };

  const handlePushAll = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const workspace = getWorkspaceBundle();
      const allSpecs = readLocalSpecs();
      const diagrams = workspace?.canvasData?.diagrams || [];
      const mermaidItems = workspace?.mermaidData?.items || [];

      const res = await pushAllSpecKitToGitHub(config, {
        allSpecs,
        diagrams,
        mermaidItems,
        openDecisions,
        decisionNotes,
        workspaceBundle: workspace,
        commitMessage: commitMsg.trim() || 'Sync entire Spec Kit (.specify/) from SUCT RMS',
      });

      updateCfg({ lastCommitSha: res.commitSha });
      onSyncStatusChange?.('synced');
      setStatusMsg(
        `Pushed entire Spec Kit (${res.fileCount} files) to ${res.repoSlug}@${res.branch} (${res.commitSha.slice(0, 7)}).`
      );
      setCommitMsg('');
    } catch (err) {
      setErrorMsg(err?.message || 'GitHub push failed.');
      onSyncStatusChange?.(err?.isConflict ? 'conflict' : 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-backdrop" onClick={onClose}>
      <div className="gdrive-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div className="gdrive-head">
          <div className="gdrive-title">
            <GitBranch size={17} />
            <span>GitHub Spec Kit Repo Sync</span>
          </div>
          <button type="button" className="ce-icon-btn" onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>

        <div className="gdrive-body">
          <p className="gdrive-hint">
            One-way spec push: <strong>SUCT RMS → GitHub (.specify/)</strong> pushes all modules in
            one commit. <strong>Pull Status</strong> only reads status updates (<code>[Implemented]</code>{' '}
            / <code>[x]</code>) from GitHub without overwriting your specs.
          </p>

          <label className="auth-field">
            <span>GitHub Repository (owner/repo)</span>
            <input
              type="text"
              value={config.repo}
              onChange={(e) => updateCfg({ repo: e.target.value, lastCommitSha: '' })}
              placeholder="e.g. suryarprds/suct-trust-system"
            />
          </label>

          <div className="sdd-grid-equal-2">
            <label className="auth-field">
              <span>Branch</span>
              <input
                type="text"
                value={config.branch}
                onChange={(e) => updateCfg({ branch: e.target.value, lastCommitSha: '' })}
                placeholder="main"
              />
            </label>
            <label className="auth-field">
              <span>GitHub PAT (Contents R/W)</span>
              <input
                type="password"
                value={config.token}
                onChange={(e) => updateCfg({ token: e.target.value })}
                placeholder="github_pat_..."
              />
            </label>
          </div>

          <label className="auth-field">
            <span>Commit Message (for Push)</span>
            <input
              type="text"
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="Sync entire Spec Kit (.specify/) from SUCT RMS"
            />
          </label>

          <div className="gdrive-actions">
            <button
              type="button"
              className="exp-btn"
              disabled={busy || !config.repo.trim() || !config.token.trim()}
              onClick={handlePullStatuses}
            >
              <Download size={13} /> Pull Status from GitHub
            </button>
            <button
              type="button"
              className="exp-btn is-primary"
              disabled={busy || !config.repo.trim() || !config.token.trim()}
              onClick={handlePushAll}
            >
              <Upload size={13} /> Push Entire Spec Kit
            </button>
          </div>

          {statusMsg && (
            <div className="gh-status-ok">
              <CheckCircle2 size={14} />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && <div className="auth-error">{errorMsg}</div>}
        </div>
      </div>
    </div>
  );
}

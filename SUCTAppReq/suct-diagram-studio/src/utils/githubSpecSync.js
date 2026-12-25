import { buildAllSpecKitFiles, parseSpecsFromMarkdown } from './specMarkdown';

export const GITHUB_SYNC_KEY = 'suct-github-sync-config-v1';

export function loadGitHubConfig() {
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          repo: parsed.repo || '',
          branch: parsed.branch || 'main',
          token: parsed.token || '',
          lastCommitSha: parsed.lastCommitSha || '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { repo: '', branch: 'main', token: '', lastCommitSha: '' };
}

export function saveGitHubConfig(cfg) {
  try {
    localStorage.setItem(GITHUB_SYNC_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

function parseRepo(repoInput) {
  const cleaned = String(repoInput || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Enter repository as owner/repo (e.g., suryarprds/suct_trust).');
  }
  return `${parts[0]}/${parts[1]}`;
}

async function ghFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.trim()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errBody = await res.text();
    let msg = `GitHub API error (${res.status})`;
    try {
      const parsed = JSON.parse(errBody);
      if (parsed?.message) msg = `${parsed.message} (${res.status})`;
    } catch {
      // ignore
    }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function decodeBase64Utf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function fetchBlobText(repoSlug, blobSha, token) {
  const data = await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/blobs/${blobSha}`,
    token
  );
  return decodeBase64Utf8(data.content || '');
}

/**
 * Pull ONLY requirement statuses from all `.specify/specs/<module>/spec.md` and `tasks.md` files.
 * Never overwrites requirement titles, rules, acceptance criteria, or diagrams in SUCT RMS.
 */
export async function pullStatusesFromGitHub(config) {
  const repoSlug = parseRepo(config.repo);
  const branch = String(config.branch || 'main').trim() || 'main';
  const token = String(config.token || '').trim();
  if (!token) throw new Error('GitHub Personal Access Token is required.');

  const refData = await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/ref/heads/${encodeURIComponent(branch)}`,
    token
  );
  const headSha = refData?.object?.sha;
  if (!headSha) throw new Error(`Branch "${branch}" not found in ${repoSlug}.`);

  const treeData = await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/trees/${headSha}?recursive=1`,
    token
  );
  const tree = Array.isArray(treeData?.tree) ? treeData.tree : [];

  const specFiles = tree.filter(
    (f) => f.type === 'blob' && /^\.specify\/specs\/[^/]+\/spec\.md$/.test(f.path)
  );
  const taskFiles = tree.filter(
    (f) => f.type === 'blob' && /^\.specify\/specs\/[^/]+\/tasks\.md$/.test(f.path)
  );

  const statusMap = {};

  for (const f of specFiles) {
    const text = await fetchBlobText(repoSlug, f.sha, token);
    const parsed = parseSpecsFromMarkdown(text);
    parsed.forEach((s) => {
      if (s.id && s.status) {
        statusMap[s.id] = s.status;
      }
    });
  }

  // Checked `- [x] **REQ-XXX**` in tasks.md marks that REQ as Implemented
  for (const f of taskFiles) {
    const text = await fetchBlobText(repoSlug, f.sha, token);
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    lines.forEach((line) => {
      const m = line.match(/^\s*-\s*\[x\]\s*\*\*([A-Za-z0-9_-]+)\*\*/i);
      if (m) {
        statusMap[m[1]] = 'Implemented';
      }
    });
  }

  return {
    repoSlug,
    branch,
    headSha,
    statusMap,
    filesScanned: specFiles.length + taskFiles.length,
  };
}

/**
 * Push the ENTIRE Spec Kit repository (all modules + constitution.md + workspace backup)
 * in a single atomic commit without touching backend/ or frontend/ code files.
 */
export async function pushAllSpecKitToGitHub(
  config,
  { allSpecs, diagrams, mermaidItems, openDecisions, decisionNotes, workspaceBundle, commitMessage }
) {
  const repoSlug = parseRepo(config.repo);
  const branch = String(config.branch || 'main').trim() || 'main';
  const token = String(config.token || '').trim();
  if (!token) throw new Error('GitHub Personal Access Token is required.');

  const refData = await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/ref/heads/${encodeURIComponent(branch)}`,
    token
  );
  const headSha = refData?.object?.sha;
  if (!headSha) throw new Error(`Branch "${branch}" not found in ${repoSlug}.`);

  if (config.lastCommitSha && config.lastCommitSha !== headSha) {
    const err = new Error(
      'GitHub branch has newer commits. Click "Pull Status from GitHub" first, then Push.'
    );
    err.isConflict = true;
    err.remoteSha = headSha;
    throw err;
  }

  const headCommit = await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/commits/${headSha}`,
    token
  );
  const baseTreeSha = headCommit?.tree?.sha;

  // Group all specs across modules via shared helper
  const filesToWrite = buildAllSpecKitFiles({
    allSpecs,
    diagrams,
    mermaidItems,
    openDecisions,
    decisionNotes,
    workspaceBundle,
  });

  const treeEntries = [];
  for (const f of filesToWrite) {
    const blob = await ghFetch(`https://api.github.com/repos/${repoSlug}/git/blobs`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: f.content, encoding: 'utf-8' }),
    });
    treeEntries.push({
      path: f.path,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }

  const newTree = await ghFetch(`https://api.github.com/repos/${repoSlug}/git/trees`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
  });

  const newCommit = await ghFetch(`https://api.github.com/repos/${repoSlug}/git/commits`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: commitMessage || 'Sync entire Spec Kit (.specify/) from SUCT RMS',
      tree: newTree.sha,
      parents: [headSha],
    }),
  });

  await ghFetch(
    `https://api.github.com/repos/${repoSlug}/git/refs/heads/${encodeURIComponent(branch)}`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: newCommit.sha, force: false }),
    }
  );

  return {
    repoSlug,
    branch,
    commitSha: newCommit.sha,
    fileCount: filesToWrite.length,
  };
}

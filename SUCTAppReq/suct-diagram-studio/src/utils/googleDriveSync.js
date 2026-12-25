const GIS_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const WORKSPACE_FILE_NAME = 'suct-workspace.json';

let gisPromise = null;

export function loadGoogleIdentityScript() {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisPromise) return gisPromise;

  gisPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity script.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Identity Services.'));
    document.head.appendChild(script);
  });

  return gisPromise;
}

export async function requestDriveAccessToken(clientId) {
  if (!clientId || !clientId.trim()) {
    throw new Error('Google OAuth Client ID is required.');
  }
  await loadGoogleIdentityScript();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp?.error) {
          reject(new Error(resp.error_description || resp.error));
        } else if (resp?.access_token) {
          const ttlMs = Math.max(60, Number(resp.expires_in || 3600) - 120) * 1000;
          resolve({
            accessToken: resp.access_token,
            expiresAt: Date.now() + ttlMs,
          });
        } else {
          reject(new Error('No access token returned by Google.'));
        }
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google sign-in popup closed or blocked.'));
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function getOrRefreshDriveToken(clientId, currentTokenObj) {
  if (
    currentTokenObj?.accessToken &&
    typeof currentTokenObj.expiresAt === 'number' &&
    Date.now() < currentTokenObj.expiresAt
  ) {
    return currentTokenObj;
  }
  return requestDriveAccessToken(clientId);
}

async function findWorkspaceFile(accessToken) {
  const q = encodeURIComponent(`name='${WORKSPACE_FILE_NAME}' and trashed=false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&spaces=drive`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Drive search failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  return data.files?.[0] || null;
}

export async function saveWorkspaceToDrive(accessToken, workspaceBundle) {
  const existing = await findWorkspaceFile(accessToken);
  const metadata = {
    name: WORKSPACE_FILE_NAME,
    mimeType: 'application/json',
  };
  const boundary = `suct_boundary_${Date.now()}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(workspaceBundle, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const url = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart&fields=id,name,modifiedTime`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime';

  const res = await fetch(url, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Drive upload failed (${res.status}): ${text}`);
  }
  return res.json();
}

export async function loadWorkspaceFromDrive(accessToken) {
  const existing = await findWorkspaceFile(accessToken);
  if (!existing) {
    throw new Error(`No "${WORKSPACE_FILE_NAME}" file found in your Google Drive yet.`);
  }
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${existing.id}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Drive download failed (${res.status}): ${text}`);
  }
  const bundle = await res.json();
  return { file: existing, bundle };
}

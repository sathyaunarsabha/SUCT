const AUTH_STORAGE_KEY = 'suct-auth-session-v1';
export const EXPECTED_USER = 'sus';
export const EXPECTED_PASS = import.meta.env.VITE_AUTH_PASSWORD || '123456';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function getValidAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.username === EXPECTED_USER &&
      typeof parsed.expiresAt === 'number' &&
      Date.now() < parsed.expiresAt
    ) {
      return parsed;
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return null;
}

export function createAuthSession() {
  const now = Date.now();
  const session = {
    username: EXPECTED_USER,
    loggedInAt: now,
    expiresAt: now + ONE_DAY_MS,
  };
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
  return session;
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

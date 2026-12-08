const tokenKey = 'token';

export function clearSession() {
  sessionStorage.removeItem(tokenKey);
  localStorage.removeItem(tokenKey);
  localStorage.removeItem('active-test-answers');
}

export function getToken(): string | null {
  return sessionStorage.getItem(tokenKey);
}

export function saveSession(token: string) {
  clearSession();
  sessionStorage.setItem(tokenKey, token);
}

export function getTokenExpiration(token: string): number | null {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload: { exp?: unknown } = JSON.parse(atob(encoded));
    return typeof payload.exp === 'number' && Number.isSafeInteger(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

// Clean up persisted credentials and drafts from earlier versions.
localStorage.removeItem(tokenKey);
localStorage.removeItem('active-test-answers');

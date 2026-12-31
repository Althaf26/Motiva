// Shared protocol with client/model.js. Storage carries only a session-change
// marker, never a user identifier or authentication material.
export const sessionEventKey = 'motiva.session.change';
export const sessionLock = 'motiva-refresh';

export function readSessionEvent() {
  try { return localStorage.getItem(sessionEventKey); } catch { return null; }
}

export function publishSessionEvent(kind: 'logout' | 'confirmed' | 'login', id: string) {
  const message = kind + ':' + id;
  try { localStorage.setItem(sessionEventKey, message); } catch { /* tab signal remains available */ }
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(sessionEventKey) : null;
  channel?.postMessage(message);
  channel?.close();
  return message;
}

export function canRestoreSession() {
  if (!window.isSecureContext || typeof navigator.locks?.request !== 'function') return false;
  try {
    const probe = sessionEventKey + '.probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch { return false; }
}

export type SessionView = 'checking' | 'signed-out' | 'rider' | 'workshop' | 'restricted' |
  'unavailable' | 'fallback' | 'pending' | 'revoked';

export function logoutView(message: string | null): SessionView | undefined {
  if (message?.startsWith('logout:')) return 'pending';
  if (message?.startsWith('confirmed:')) return 'revoked';
}

export async function sessionRequest(path: 'refresh' | 'session/revoke', token?: string) {
  const response = await fetch('/api/v1/auth/' + path, {
    method: 'POST',
    cache: 'no-store',
    credentials: path === 'refresh' ? 'same-origin' : 'omit',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: '{}',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Layanan sesi belum tersedia');
  const payload = await response.json();
  if (!payload.success) throw new Error('Respons sesi tidak valid');
  return payload.data;
}

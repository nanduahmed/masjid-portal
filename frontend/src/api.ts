export const API_BASE = (import.meta as any).env?.VITE_API_BASE || '';

export class UnauthorizedError extends Error {
  constructor(message = 'Session expired. Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export async function request(url: string, opts: any = {}, token: string = '') {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...opts.headers,
  };
  const r = await fetch(API_BASE + url, {
    ...opts,
    headers,
  });
  if (r.status === 401) {
    localStorage.removeItem('masjid-token');
    throw new UnauthorizedError();
  }
  const d = await r.json().catch(() => ({ detail: 'Unexpected server response' }));
  if (!r.ok) throw Error(d.detail || 'Request failed');
  return d;
}

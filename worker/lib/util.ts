export const now = () => Date.now();

export function newId(prefix = ''): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Array.from(b, x => x.toString(36).padStart(2, '0')).join('').slice(0, 18);
}

export function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, c => (c === '+' ? '-' : c === '/' ? '_' : ''));
}

export async function sha256Hex(s: string | ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s);
  return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code: string) { super(message); }
}
export const bad = (msg: string, code = 'bad_request') => new HttpError(400, msg, code);
export const notFound = (what = 'Not found') => new HttpError(404, what, 'not_found');
export const forbidden = (msg = 'Not allowed', code = 'forbidden') => new HttpError(403, msg, code);

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (s == null) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

/** A stored image reference to a same-origin URL the app can draw on a canvas. */
export function imageUrl(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.startsWith('r2:')) return `/api/media/${stored.slice(3)}`;
  if (/^https:\/\//.test(stored)) return `/api/img?src=${encodeURIComponent(stored)}`;
  return null;
}

/** Trims a string field and caps its length; empty becomes null. */
export function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'list';
}

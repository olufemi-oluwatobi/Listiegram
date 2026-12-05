import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppEnv, Env, Viewer } from '../env';
import { HttpError, bad, newId, now, randomToken, sha256Hex, timingSafeEqual } from './util';
import { codeEmail, sendEmail } from './email';

const SESSION_COOKIE = 'lg_session';
const SESSION_MS = 1000 * 60 * 60 * 24 * 60;   // 60 days

export const loadViewer: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('viewer', null);
  const raw = getCookie(c, SESSION_COOKIE) ?? c.req.header('authorization')?.replace(/^Bearer /, '');
  if (raw) {
    const row = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.role, u.handle FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'`,
    ).bind(await sha256Hex(raw), now()).first<Viewer>();
    if (row) c.set('viewer', row);
  }
  await next();
};

export function requireUser(c: Context<AppEnv>): Viewer {
  const v = c.get('viewer');
  if (!v) throw new HttpError(401, 'Sign in first', 'signed_out');
  return v;
}

export function requireAdmin(c: Context<AppEnv>): Viewer {
  const v = requireUser(c);
  if (v.role !== 'admin') throw new HttpError(403, 'Admins only', 'forbidden');
  return v;
}

const CODE_MINUTES = 10, ADMIN_CODE_MINUTES = 45;   // admins get longer, to sign in from another device
const RESEND_WAIT_MS = 60_000, HOUR_MS = 3_600_000, MAX_SENDS_PER_HOUR = 5, MAX_TRIES = 5;

const norm = (email: string) => email.trim().toLowerCase();
const adminEmails = (env: Env) => env.ADMIN_EMAILS.split(',').map(norm).filter(Boolean);
const codeHash = (email: string, code: string) => sha256Hex(`${email}:${code}`);

/** A uniform random 6-digit code. */
function newCode(): string {
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0]! >= 4_294_000_000);   // drop the uneven tail, so every code is equally likely
  return String(b[0]! % 1_000_000).padStart(6, '0');
}

/** Emails a sign-in code. Returns the code only when EMAIL_MODE is "show" (local). */
export async function startSignIn(env: Env, rawEmail: string, appUrl: string): Promise<{ code: string | null; minutes: number }> {
  const db = env.DB, email = norm(rawEmail), t = now();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw bad('Enter a real email address', 'bad_email');
  const prev = await db.prepare('SELECT sent_at, window_start, sends FROM login_codes WHERE email = ?')
    .bind(email).first<{ sent_at: number; window_start: number; sends: number }>();
  if (prev && t - prev.sent_at < RESEND_WAIT_MS)
    throw new HttpError(429, `Wait ${Math.ceil((RESEND_WAIT_MS - (t - prev.sent_at)) / 1000)} seconds before asking for another code`, 'resend_wait');
  const sameHour = prev && t - prev.window_start < HOUR_MS;
  if (sameHour && prev.sends >= MAX_SENDS_PER_HOUR) throw new HttpError(429, 'Too many codes for this email. Try again in an hour', 'too_many_codes');
  const minutes = adminEmails(env).includes(email) ? ADMIN_CODE_MINUTES : CODE_MINUTES;
  const code = newCode();
  await db.prepare(`INSERT INTO login_codes (email, code_hash, expires_at, attempts, sent_at, window_start, sends) VALUES (?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0,
      sent_at = excluded.sent_at, window_start = excluded.window_start, sends = excluded.sends`)
    .bind(email, await codeHash(email, code), t + minutes * 60_000, t, sameHour ? prev.window_start : t, sameHour ? prev.sends + 1 : 1).run();
  if (env.EMAIL_MODE === 'show') return { code, minutes };
  try {
    await sendEmail(env, email, codeEmail(code, minutes, appUrl));
  } catch (e) {
    await db.prepare('UPDATE login_codes SET sent_at = 0 WHERE email = ?').bind(email).run();   // a failed send doesn't make them wait
    throw e;
  }
  return { code: null, minutes };
}

/** Trades an email + code for a session. Creates the user on first sign-in. */
export async function finishSignIn(c: Context<AppEnv>, rawEmail: string, code: string): Promise<{ user_id: string; is_new: boolean; session: string }> {
  const db = c.env.DB, email = norm(rawEmail), t = now();
  if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Enter the 6-digit code', 'bad_code');
  const row = await db.prepare('SELECT code_hash, expires_at, attempts FROM login_codes WHERE email = ?')
    .bind(email).first<{ code_hash: string; expires_at: number; attempts: number }>();
  if (!row || row.expires_at <= t) throw new HttpError(400, 'This code has expired. Ask for a new one', 'code_expired');
  if (row.attempts >= MAX_TRIES) throw new HttpError(429, 'Too many wrong tries. Ask for a new code', 'too_many_tries');
  const hash = await codeHash(email, code);
  // single use: only the request that deletes the row gets in
  const won = timingSafeEqual(hash, row.code_hash) && await db.prepare('DELETE FROM login_codes WHERE email = ? AND code_hash = ? AND attempts < ? RETURNING email')
    .bind(email, hash, MAX_TRIES).first();
  if (!won) {
    const r = await db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ? RETURNING attempts').bind(email).first<{ attempts: number }>();
    const left = MAX_TRIES - (r?.attempts ?? MAX_TRIES);
    throw left > 0
      ? new HttpError(400, `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left`, 'wrong_code')
      : new HttpError(429, 'Too many wrong tries. Ask for a new code', 'too_many_tries');
  }
  const isAdmin = adminEmails(c.env).includes(email);
  let user = await db.prepare('SELECT id, role FROM users WHERE email = ?').bind(email).first<{ id: string; role: string }>();
  const is_new = !user;
  if (!user) {
    user = { id: newId('u_'), role: isAdmin ? 'admin' : 'user' };
    await db.prepare('INSERT INTO users (id, email, role, created_at) VALUES (?, ?, ?, ?)').bind(user.id, email, user.role, t).run();
  } else if (isAdmin && user.role !== 'admin') {
    await db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(user.id).run();   // added to ADMIN_EMAILS after joining
  }
  const session = randomToken();
  await db.batch([
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(session), user.id, t, t + SESSION_MS),
    db.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').bind(t, user.id),
  ]);
  setCookie(c, SESSION_COOKIE, session, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/', maxAge: SESSION_MS / 1000 });
  return { user_id: user.id, is_new, session };
}

export async function signOut(c: Context<AppEnv>) {
  const raw = getCookie(c, SESSION_COOKIE);
  if (raw) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(raw)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

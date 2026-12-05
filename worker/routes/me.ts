import { Hono } from 'hono';
import type { AppEnv } from '../env';
import type { Me } from '../../shared/types';
import { finishSignIn, requireMember, requireUser, signOut, startGuest, startSignIn } from '../lib/auth';
import { bad, notFound, text } from '../lib/util';
import { cards, userLite } from '../lib/lists';

export const me = new Hono<AppEnv>();

const RESERVED = new Set(['admin', 'api', 'listiegram', 'listie', 'explore', 'forms', 'edit', 'signin', 'setup', 'me', 'settings', 'help', 'about', 'support', 'root', 'null', 'undefined']);
export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9._]{1,22}[a-z0-9])$/;

me.post('/auth/start', async c => {
  const { email } = await c.req.json<{ email?: string }>().catch(() => ({ email: undefined }));
  if (!email) throw bad('Enter your email', 'bad_email');
  const r = await startSignIn(c.env, email, new URL(c.req.url).origin);
  return c.json({ ok: true, minutes: r.minutes, ...(r.code ? { code: r.code } : {}) });
});

me.post('/auth/verify', async c => {
  const { email, code } = await c.req.json<{ email?: string; code?: string }>().catch(() => ({} as { email?: string; code?: string }));
  if (!email || !code) throw bad('Enter the 6-digit code', 'bad_code');
  const r = await finishSignIn(c, email, String(code).trim());
  return c.json({ ok: true, is_new: r.is_new });
});

/** Making a list before signing up: a guest account, upgraded when they sign up to export. */
me.post('/auth/guest', async c => { const v = await startGuest(c); return c.json({ ok: true, guest: !!v.guest }); });

me.post('/auth/signout', async c => { await signOut(c); return c.json({ ok: true }); });

me.get('/me', async c => {
  const v = requireUser(c);
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(v.id).first<any>();
  if (!u) throw notFound();
  const out: Me = { ...userLite({ user_id: u.id, handle: u.handle, name: u.name, avatar_key: u.avatar_key }), email: u.guest ? '' : u.email, role: u.role, bio: u.bio, guest: !!u.guest };
  return c.json(out);
});

me.get('/handles/:h', async c => {
  const h = c.req.param('h').toLowerCase();
  if (!HANDLE_RE.test(h) || RESERVED.has(h)) return c.json({ available: false, reason: 'Use 3–24 letters, numbers, dots or underscores' });
  const v = c.get('viewer');
  const row = await c.env.DB.prepare('SELECT id FROM users WHERE handle = ?').bind(h).first<{ id: string }>();
  return c.json({ available: !row || row.id === v?.id, reason: row && row.id !== v?.id ? 'Taken' : null });
});

me.put('/me', async c => {
  const v = requireMember(c, 'Sign up to pick a handle');
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  const cur = await c.env.DB.prepare('SELECT handle, name, bio, avatar_key FROM users WHERE id = ?').bind(v.id).first<any>();
  let handle = cur.handle as string | null;
  if (b.handle !== undefined) {
    const h = String(b.handle).replace(/^@/, '').toLowerCase().trim();
    if (!HANDLE_RE.test(h) || RESERVED.has(h)) throw bad('Handles are 3–24 letters, numbers, dots or underscores', 'bad_handle');
    const taken = await c.env.DB.prepare('SELECT id FROM users WHERE handle = ? AND id != ?').bind(h, v.id).first();
    if (taken) throw bad('That handle is taken', 'handle_taken');
    handle = h;
  }
  const name = b.name !== undefined ? text(b.name, 40) : cur.name;
  const bio = b.bio !== undefined ? text(b.bio, 160) : cur.bio;
  let avatar = cur.avatar_key as string | null;
  if (b.avatar_key !== undefined) {
    if (b.avatar_key === null) avatar = null;
    else {
      const k = String(b.avatar_key);
      const own = await c.env.DB.prepare('SELECT 1 FROM uploads WHERE key = ? AND user_id = ?').bind(k, v.id).first();
      if (!own) throw bad('Upload the photo first', 'bad_upload');
      avatar = k;
    }
  }
  if (!handle) throw bad('Pick a handle', 'bad_handle');
  await c.env.DB.prepare('UPDATE users SET handle = ?, name = ?, bio = ?, avatar_key = ? WHERE id = ?').bind(handle, name, bio, avatar, v.id).run();
  return c.json({ ok: true });
});

/** Your drafts (guests too), newest first. */
me.get('/me/drafts', async c => {
  const v = requireUser(c);
  return c.json({ drafts: await cards(c.env.DB, `l.user_id = ? AND l.status = 'draft' ORDER BY l.updated_at DESC`, [v.id], 30) });
});

/** A person's page: their published lists, and their drafts too when it's them. */
me.get('/people/:handle', async c => {
  const h = c.req.param('handle').replace(/^@/, '').toLowerCase();
  const u = await c.env.DB.prepare('SELECT id, handle, name, bio, avatar_key, created_at FROM users WHERE handle = ?').bind(h).first<any>();
  if (!u) throw notFound('No one by that handle');
  const v = c.get('viewer');
  const mine = v?.id === u.id;
  const [lists, drafts, saved, stats] = await Promise.all([
    cards(c.env.DB, `l.user_id = ? AND l.status = 'published' ORDER BY l.published_at DESC`, [u.id], 60),
    mine ? cards(c.env.DB, `l.user_id = ? AND l.status = 'draft' ORDER BY l.updated_at DESC`, [u.id], 60) : [],
    mine ? cards(c.env.DB, `l.status = 'published' AND l.id IN (SELECT list_id FROM saves WHERE user_id = ?) ORDER BY l.published_at DESC`, [u.id], 60) : [],
    c.env.DB.prepare(`SELECT COALESCE(SUM(copies),0) AS copies, COALESCE(SUM(saves),0) AS saves FROM lists WHERE user_id = ? AND status = 'published'`).bind(u.id).first<{ copies: number; saves: number }>(),
  ]);
  return c.json({ user: { ...userLite({ user_id: u.id, handle: u.handle, name: u.name, avatar_key: u.avatar_key }), bio: u.bio }, mine, lists, drafts, saved, copies: stats?.copies ?? 0, saves: stats?.saves ?? 0 });
});

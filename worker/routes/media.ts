import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { requireUser } from '../lib/auth';
import { bad, HttpError, newId, notFound, now } from '../lib/util';
import { IMAGE_HOSTS } from '../lib/catalog';

export const media = new Hono<AppEnv>();

const MAX_BYTES = 8 * 1024 * 1024, MAX_PER_DAY = 300, GUEST_PER_DAY = 40;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const YEAR = 'public, max-age=31536000, immutable';

/** Checks the first bytes, so a file is the image type it says it is. */
function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

/** Uploads a photo (already cropped by the app) or a rendered card. Body: the image bytes. */
media.post('/uploads', async c => {
  const v = requireUser(c);
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM uploads WHERE user_id = ? AND created_at > ?').bind(v.id, now() - 86_400_000).first<{ n: number }>();
  if ((n?.n ?? 0) >= (v.guest ? GUEST_PER_DAY : MAX_PER_DAY)) throw new HttpError(429, 'That is a lot of photos for one day. Try again tomorrow', 'too_many_uploads');
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (!buf.length) throw bad('The photo is empty', 'bad_upload');
  if (buf.length > MAX_BYTES) throw bad('Photos can be up to 8 MB', 'too_big');
  const type = sniff(buf);
  if (!type) throw bad('Use a JPEG, PNG or WebP photo', 'bad_type');
  const key = `${v.id}/${newId()}.${TYPES[type]}`;
  await c.env.MEDIA.put(key, buf, { httpMetadata: { contentType: type, cacheControl: YEAR } });
  await c.env.DB.prepare('INSERT INTO uploads (key, user_id, bytes, created_at) VALUES (?, ?, ?, ?)').bind(key, v.id, buf.length, now()).run();
  return c.json({ key, url: `/api/media/${key}` });
});

media.get('/media/*', async c => {
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/media\//, ''));
  if (!/^[a-z0-9_]+\/[a-z0-9]+\.(jpg|png|webp)$/.test(key)) throw notFound();
  const obj = await c.env.MEDIA.get(key);
  if (!obj) throw notFound();
  return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType ?? 'application/octet-stream', 'cache-control': YEAR, etag: obj.httpEtag } });
});

/** Covers from the catalog's sources, served from our own origin so the app can draw them on a canvas (and export them). */
media.get('/img', async c => {
  const src = c.req.query('src') ?? '';
  let u: URL;
  try { u = new URL(src); } catch { throw bad('Bad image address'); }
  if (u.protocol !== 'https:' || !IMAGE_HOSTS.some(h => h.test(u.hostname))) throw bad('That image host is not allowed', 'bad_host');
  const res = await fetch(u.toString(), { cf: { cacheTtl: 2592000, cacheEverything: true }, redirect: 'follow' });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.startsWith('image/')) throw notFound('Image not found');
  return new Response(res.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=2592000', 'access-control-allow-origin': '*' } });
});

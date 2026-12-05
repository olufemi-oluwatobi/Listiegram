import { Hono, type Context } from 'hono';
import type { AppEnv, Env } from './env';
import { loadViewer } from './lib/auth';
import { HttpError } from './lib/util';
import { me } from './routes/me';
import { lists } from './routes/lists';
import { media } from './routes/media';

export { Schema } from './do/schema';

// The database migrates itself the first time each Worker instance starts (see do/schema.ts).
let schemaReady: Promise<unknown> | null = null;
const ensureSchema = (env: Env) => (schemaReady ??= env.SCHEMA.get(env.SCHEMA.idFromName('schema')).ensure().catch(e => { schemaReady = null; throw e; }));

const api = new Hono<AppEnv>();
api.use('*', async (c, next) => { await ensureSchema(c.env); await next(); });
api.use('*', loadViewer);
api.route('/', me);
api.route('/', lists);
api.route('/', media);
api.get('/health', c => c.json({ ok: true }));

const app = new Hono<AppEnv>();
app.route('/api', api);

// Share pages: the app itself, with link-preview tags filled in, so a pasted link shows the card.
const sharePage = async (c: Context<AppEnv>) => {
  const page = await c.env.ASSETS.fetch(new Request(new URL('/', c.req.url)));
  try {
    await ensureSchema(c.env);
    const handle = decodeURIComponent(c.req.param('at') ?? '').replace(/^@/, '').toLowerCase(), slug = c.req.param('slug');
    const origin = new URL(c.req.url).origin;
    let title: string, desc: string, image: string | null = null;
    if (slug) {
      const l = await c.env.DB.prepare(`SELECT l.title, l.subtitle, l.cover_key, u.name, u.handle, (SELECT COUNT(*) FROM list_items WHERE list_id = l.id) AS n
        FROM lists l JOIN users u ON u.id = l.user_id WHERE u.handle = ? AND l.slug = ? AND l.status = 'published'`).bind(handle, slug).first<any>();
      if (!l) return page;
      title = `${l.title} ${l.subtitle}`.trim() + ` · @${l.handle}`;
      desc = `${l.n} picks by ${l.name ?? '@' + l.handle}. Open it, then copy it and make it yours on Listiegram.`;
      image = l.cover_key ? `${origin}/api/media/${l.cover_key}` : null;
    } else {
      const u = await c.env.DB.prepare('SELECT name, handle, bio FROM users WHERE handle = ?').bind(handle).first<any>();
      if (!u) return page;
      title = `${u.name ?? '@' + u.handle} (@${u.handle}) · Listiegram`;
      desc = u.bio ?? `Lists by @${u.handle} on Listiegram. Consume. Curate. Share.`;
    }
    const tags = [
      ['og:title', title], ['og:description', desc], ['og:type', 'website'], ['og:url', c.req.url], ['og:site_name', 'Listiegram'],
      ['twitter:card', image ? 'summary_large_image' : 'summary'], ['twitter:title', title], ['twitter:description', desc],
      ...(image ? [['og:image', image], ['og:image:width', '1200'], ['og:image:height', '630'], ['twitter:image', image]] : []),
    ];
    const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
    return new HTMLRewriter()
      .on('title', { element(e) { e.setInnerContent(title); } })
      .on('meta[name="description"]', { element(e) { e.setAttribute('content', desc); } })
      .on('head', { element(e) { e.append(tags.map(([k, v]) => `<meta property="${k}" content="${esc(v!)}">`).join(''), { html: true }); } })
      .transform(page);
  } catch (e) {
    console.error('share page', e);
    return page;
  }
};
// workerd may hand us the @ encoded as %40, so both spellings are matched
app.get('/:at{(?:@|%40)[^/]+}', sharePage);
app.get('/:at{(?:@|%40)[^/]+}/:slug', sharePage);

app.onError((e, c) => {
  if (e instanceof HttpError) return c.json({ error: e.message, code: e.code }, e.status as 400);
  console.error(e);
  return c.json({ error: 'Something went wrong', code: 'server_error' }, 500);
});
app.notFound(c => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found', code: 'not_found' }, 404) : c.env.ASSETS.fetch(c.req.raw)));

export default { fetch: app.fetch } satisfies ExportedHandler<Env>;

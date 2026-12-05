import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import type { CatalogItem } from '../../shared/types';
import { FORMS, defaultStyle, fillYear, formById, pickTemplate, titleFor, type ItemKind } from '../../shared/forms';
import { requireAdmin, requireMember, requireUser } from '../lib/auth';
import { bad, forbidden, newId, notFound, now, text } from '../lib/util';
import { cards, cleanStyle, freeSlug, listRow, loadList, loadListBySlug, MAX_ITEMS } from '../lib/lists';
import { IMAGE_HOSTS, rawImage, searchCatalog } from '../lib/catalog';

export const lists = new Hono<AppEnv>();

const KINDS: ItemKind[] = ['book', 'music', 'film', 'place', 'food', 'other'];
const kindOf = (k: unknown): ItemKind => (KINDS.includes(k as ItemKind) ? (k as ItemKind) : 'other');
const body = <T = Record<string, any>>(c: Context<AppEnv>) => c.req.json<T>().catch(() => ({} as T));

/** The list, if the viewer owns it. */
async function owned(c: Context<AppEnv>, id: string) {
  const v = requireUser(c);
  const r = await listRow(c.env.DB, id);
  if (!r || (r.user_id !== v.id && r.status !== 'published')) throw notFound('List not found');   // someone else's draft doesn't exist, to you
  if (r.user_id !== v.id) throw forbidden('This list is not yours');
  return { v, r };
}
const touch = (db: D1Database, id: string) => db.prepare('UPDATE lists SET updated_at = ? WHERE id = ?').bind(now(), id);
const ownUpload = async (db: D1Database, key: unknown, userId: string) => {
  if (typeof key !== 'string') throw bad('Upload the photo first', 'bad_upload');
  if (!await db.prepare('SELECT 1 FROM uploads WHERE key = ? AND user_id = ?').bind(key, userId).first()) throw bad('Upload the photo first', 'bad_upload');
  return key;
};

type Row = { id: string; kind: string; title: string; creator: string | null; image: string | null };

/** A search result (or an item already in our catalog) as a row of our catalog, saved the first time anyone lists it. */
async function catalogRow(db: D1Database, userId: string, it: CatalogItem, t: number): Promise<Row> {
  if (it.id) {
    const found = await db.prepare('SELECT id, kind, title, creator, image FROM items WHERE id = ? AND (public = 1 OR created_by = ?)').bind(it.id, userId).first<Row>();
    if (!found) throw notFound('That item is gone');
    return found;
  }
  const title = text(it.title, 120);
  if (!title || !text(it.source, 20) || !text(it.source_id, 120)) throw bad('That item is missing its details', 'bad_item');
  let image = rawImage(it.image);
  if (image && (!image.startsWith('https://') || !IMAGE_HOSTS.some(h => h.test(new URL(image!).host)))) image = null;
  const source = String(it.source).slice(0, 20), sourceId = String(it.source_id).slice(0, 120);
  await db.prepare(`INSERT INTO items (id, kind, title, creator, year, detail, image, source, source_id, public, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?) ON CONFLICT(source, source_id) DO NOTHING`)
    .bind(newId('i_'), kindOf(it.kind), title, text(it.creator, 80), Number.isInteger(it.year) ? it.year : null, text(it.detail, 60), image, source, sourceId, userId, t).run();
  return (await db.prepare('SELECT id, kind, title, creator, image FROM items WHERE source = ? AND source_id = ?').bind(source, sourceId).first<Row>())!;
}

// ---------- catalog ----------

lists.get('/catalog/search', async c => {
  const kind = c.req.query('kind') === 'all' ? 'all' as const : kindOf(c.req.query('kind'));
  const q = (c.req.query('q') ?? '').trim().slice(0, 80);
  return c.json(await searchCatalog(c.env, kind, q, c.get('viewer')?.id ?? null));
});

// ---------- lists ----------

/** A new list: from a template ({ form_id }), or from picked items ({ items }), which also choose the template. */
lists.post('/lists', async c => {
  const v = requireUser(c);
  if (!v.handle && !v.guest) throw bad('Pick a handle first', 'no_handle');
  const b = await body<{ form_id?: string; style?: Record<string, unknown>; items?: CatalogItem[] }>(c);
  const db = c.env.DB;
  const drafts = await db.prepare(`SELECT COUNT(*) AS n FROM lists WHERE user_id = ? AND status = 'draft'`).bind(v.id).first<{ n: number }>();
  if ((drafts?.n ?? 0) >= 100) throw bad('You have 100 drafts. Finish or delete some first', 'too_many_drafts');
  const picked = Array.isArray(b.items) ? b.items.slice(0, MAX_ITEMS) : [];
  const form = b.form_id ? formById(String(b.form_id)) : pickTemplate(picked.map(i => kindOf(i?.kind)));
  if (picked.length > form.max) throw bad(`This template holds ${form.max} items`, 'list_full');
  const title = titleFor(form, picked.length), subtitle = fillYear(form.subtitle);
  const style = cleanStyle({ ...(b.style ?? {}) }, form.id);
  const id = newId('l_'), t = now();
  const rows: Row[] = [];
  for (const it of picked) rows.push(await catalogRow(db, v.id, it, t));
  await db.batch([
    db.prepare(`INSERT INTO lists (id, user_id, slug, form_id, title, subtitle, style, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, v.id, await freeSlug(db, v.id, `${title} ${subtitle}`), form.id, title, subtitle, JSON.stringify(style), t, t),
    ...rows.flatMap((row, i) => [
      db.prepare(`INSERT INTO list_items (id, list_id, position, item_id, kind, title, creator, image, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(newId('li_'), id, i, row.id, row.kind, row.title, row.creator, row.image, t),
      db.prepare('UPDATE items SET uses = uses + 1 WHERE id = ?').bind(row.id),
    ]),
  ]);
  return c.json(await loadList(db, id, v.id));
});

lists.get('/lists/:id', async c => c.json(await loadList(c.env.DB, c.req.param('id'), c.get('viewer')?.id ?? null)));

lists.get('/u/:handle/:slug', async c => c.json(await loadListBySlug(c.env.DB, c.req.param('handle'), c.req.param('slug'), c.get('viewer')?.id ?? null)));

lists.patch('/lists/:id', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  const b = await body(c);
  const db = c.env.DB;
  let formId = r.form_id, title = r.title, subtitle = r.subtitle;
  let style = cleanStyle(JSON.parse(r.style), r.form_id);
  // a new template brings its look; the words change too, unless the person already wrote their own
  if (b.form_id !== undefined && String(b.form_id) !== r.form_id) {
    const next = formById(String(b.form_id)), prev = formById(r.form_id);
    if (next.id !== String(b.form_id)) throw bad('No such template', 'bad_template');
    const n = (await db.prepare('SELECT COUNT(*) AS n FROM list_items WHERE list_id = ?').bind(r.id).first<{ n: number }>())?.n ?? 0;
    if (n > next.max) throw bad(`That template holds ${next.max} items. Remove ${n - next.max} first`, 'list_full');
    const kept = { shine: style.shine, notes: style.notes, stamp: style.stamp, remix: style.remix };
    style = { ...defaultStyle(next), ...kept };
    if (title === titleFor(prev, n) || title === fillYear(prev.title)) title = titleFor(next, n);
    if (subtitle === fillYear(prev.subtitle)) subtitle = fillYear(next.subtitle);
    formId = next.id;
  }
  if (b.title !== undefined) title = text(b.title, 40) ?? title;
  if (b.subtitle !== undefined) subtitle = text(b.subtitle, 60) ?? '';
  if (b.style !== undefined) style = cleanStyle(b.style, formId, style);
  // a draft's address follows its title; once shared, it stays put so links keep working
  const slug = r.status === 'draft' && (title !== r.title || subtitle !== r.subtitle) ? await freeSlug(db, v.id, `${title} ${subtitle}`, r.id) : r.slug;
  await db.prepare('UPDATE lists SET form_id = ?, title = ?, subtitle = ?, style = ?, slug = ?, updated_at = ? WHERE id = ?')
    .bind(formId, title, subtitle, JSON.stringify(style), slug, now(), r.id).run();
  return c.json(await loadList(db, r.id, v.id));
});

lists.delete('/lists/:id', async c => {
  const { r } = await owned(c, c.req.param('id'));
  await c.env.DB.prepare('DELETE FROM lists WHERE id = ?').bind(r.id).run();
  return c.json({ ok: true });
});

/** Adds an item: a catalog result ({ item }) or the person's own ({ own: { kind, title, creator, upload_key, suggest } }). */
lists.post('/lists/:id/items', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  const b = await body<{ item?: CatalogItem; own?: Record<string, unknown>; note?: string }>(c);
  const db = c.env.DB, t = now();
  const count = (await db.prepare('SELECT COUNT(*) AS n FROM list_items WHERE list_id = ?').bind(r.id).first<{ n: number }>())?.n ?? 0;
  const max = Math.min(MAX_ITEMS, formById(r.form_id).max);
  if (count >= max) throw bad(`This template holds ${max} items`, 'list_full');

  let row: Row;
  if (b.item) {
    row = await catalogRow(db, v.id, b.item, t);
  } else if (b.own) {
    const o = b.own;
    const title = text(o.title, 120);
    if (!title) throw bad('Give it a title', 'bad_item');
    const key = o.upload_key ? await ownUpload(db, o.upload_key, v.id) : null;
    const id = newId('i_');
    // a person's own item stays private; "suggest" puts it in the review queue for the public catalog
    row = { id, kind: kindOf(o.kind), title, creator: text(o.creator, 80), image: key ? `r2:${key}` : null };
    await db.prepare(`INSERT INTO items (id, kind, title, creator, image, source, source_id, public, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'user', ?, ?, ?, ?)`)
      .bind(id, row.kind, row.title, row.creator, row.image, id, o.suggest ? 2 : 0, v.id, t).run();
  } else throw bad('Pick something to add', 'bad_item');

  await db.batch([
    db.prepare(`INSERT INTO list_items (id, list_id, position, item_id, kind, title, creator, note, image, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(newId('li_'), r.id, count, row.id, row.kind, row.title, row.creator, text(b.note, 140), row.image, t),
    db.prepare('UPDATE items SET uses = uses + 1 WHERE id = ?').bind(row.id),
    touch(db, r.id),
  ]);
  return c.json(await loadList(db, r.id, v.id));
});

lists.patch('/lists/:id/items/:li', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  const b = await body(c);
  const cur = await c.env.DB.prepare('SELECT * FROM list_items WHERE id = ? AND list_id = ?').bind(c.req.param('li'), r.id).first<any>();
  if (!cur) throw notFound('Item not found');
  const title = b.title !== undefined ? text(b.title, 120) ?? cur.title : cur.title;
  const creator = b.creator !== undefined ? text(b.creator, 80) : cur.creator;
  const note = b.note !== undefined ? text(b.note, 140) : cur.note;
  const image = b.upload_key !== undefined ? (b.upload_key ? `r2:${await ownUpload(c.env.DB, b.upload_key, v.id)}` : null) : cur.image;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE list_items SET title = ?, creator = ?, note = ?, image = ? WHERE id = ?').bind(title, creator, note, image, cur.id),
    touch(c.env.DB, r.id),
  ]);
  return c.json(await loadList(c.env.DB, r.id, v.id));
});

lists.delete('/lists/:id/items/:li', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  const db = c.env.DB;
  await db.prepare('DELETE FROM list_items WHERE id = ? AND list_id = ?').bind(c.req.param('li'), r.id).run();
  const left = (await db.prepare('SELECT id FROM list_items WHERE list_id = ? ORDER BY position').bind(r.id).all<{ id: string }>()).results;
  await db.batch([...left.map((x, i) => db.prepare('UPDATE list_items SET position = ? WHERE id = ?').bind(i, x.id)), touch(db, r.id)]);
  return c.json(await loadList(db, r.id, v.id));
});

lists.put('/lists/:id/order', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  const { ids } = await body<{ ids?: string[] }>(c);
  const db = c.env.DB;
  const have = (await db.prepare('SELECT id FROM list_items WHERE list_id = ?').bind(r.id).all<{ id: string }>()).results.map(x => x.id);
  if (!Array.isArray(ids) || ids.length !== have.length || !have.every(h => ids.includes(h))) throw bad('The order does not match the list', 'bad_order');
  await db.batch([...ids.map((id, i) => db.prepare('UPDATE list_items SET position = ? WHERE id = ?').bind(i, id)), touch(db, r.id)]);
  return c.json(await loadList(db, r.id, v.id));
});

lists.post('/lists/:id/publish', async c => {
  requireMember(c, 'Sign up to share your list');
  const { v, r } = await owned(c, c.req.param('id'));
  if (!v.handle) throw bad('Pick a handle first', 'no_handle');
  const b = await body(c);
  const db = c.env.DB, t = now();
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM list_items WHERE list_id = ?').bind(r.id).first<{ n: number }>())?.n ?? 0;
  if (!n) throw bad('Add at least one item first', 'empty_list');
  const cover = b.cover_key ? await ownUpload(db, b.cover_key, v.id) : r.cover_key;
  await db.prepare(`UPDATE lists SET status = 'published', published_at = COALESCE(published_at, ?), cover_key = ?, updated_at = ? WHERE id = ?`)
    .bind(t, cover, t, r.id).run();
  return c.json(await loadList(db, r.id, v.id));
});

lists.post('/lists/:id/unpublish', async c => {
  const { v, r } = await owned(c, c.req.param('id'));
  await c.env.DB.prepare(`UPDATE lists SET status = 'draft', updated_at = ? WHERE id = ?`).bind(now(), r.id).run();
  return c.json(await loadList(c.env.DB, r.id, v.id));
});

/** Copy a list into a new draft of your own: same form, style and items. */
lists.post('/lists/:id/remix', async c => {
  const v = requireUser(c);
  if (!v.handle && !v.guest) throw bad('Pick a handle first', 'no_handle');
  const src = await loadList(c.env.DB, c.req.param('id'), v.id);
  if (!src.style.remix && !src.mine) throw forbidden('This list is not open for copying', 'no_remix');
  const db = c.env.DB, id = newId('l_'), t = now();
  await db.batch([
    db.prepare(`INSERT INTO lists (id, user_id, slug, form_id, title, subtitle, style, remix_of, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, v.id, await freeSlug(db, v.id, `${src.title} ${src.subtitle}`), src.form_id, src.title, src.subtitle, JSON.stringify(src.style), src.mine ? null : src.id, t, t),
    db.prepare(`INSERT INTO list_items (id, list_id, position, item_id, kind, title, creator, note, image, created_at)
      SELECT 'li_' || lower(hex(randomblob(9))), ?, position, item_id, kind, title, creator, NULL, image, ? FROM list_items WHERE list_id = ?`).bind(id, t, src.id),
    ...(src.mine ? [] : [db.prepare('UPDATE lists SET copies = copies + 1 WHERE id = ?').bind(src.id)]),
  ]);
  return c.json(await loadList(db, id, v.id));
});

lists.post('/lists/:id/save', async c => {
  const v = requireMember(c, 'Sign up to save lists');
  const l = await loadList(c.env.DB, c.req.param('id'), v.id);
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO saves (user_id, list_id, created_at) VALUES (?, ?, ?)').bind(v.id, l.id, now()).run();
  if (r.meta.changes) await c.env.DB.prepare('UPDATE lists SET saves = saves + 1 WHERE id = ?').bind(l.id).run();
  return c.json({ saved: true, saves: l.saves + (r.meta.changes ? 1 : 0) });
});

lists.delete('/lists/:id/save', async c => {
  const v = requireUser(c);
  const r = await c.env.DB.prepare('DELETE FROM saves WHERE user_id = ? AND list_id = ?').bind(v.id, c.req.param('id')).run();
  if (r.meta.changes) await c.env.DB.prepare('UPDATE lists SET saves = MAX(0, saves - 1) WHERE id = ?').bind(c.req.param('id')).run();
  const l = await c.env.DB.prepare('SELECT saves FROM lists WHERE id = ?').bind(c.req.param('id')).first<{ saves: number }>();
  return c.json({ saved: false, saves: l?.saves ?? 0 });
});

lists.post('/lists/:id/view', async c => {
  const v = c.get('viewer');
  await c.env.DB.prepare(`UPDATE lists SET views = views + 1 WHERE id = ? AND status = 'published' AND user_id != ?`).bind(c.req.param('id'), v?.id ?? '').run();
  return c.json({ ok: true });
});

lists.get('/explore', async c => {
  const cat = c.req.query('category');
  const form = c.req.query('form');
  const before = Number(c.req.query('before') ?? 0) || Number.MAX_SAFE_INTEGER;
  const ids = form ? [form] : cat ? FORMS.filter(f => f.category === cat).map(f => f.id) : null;
  const where = `l.status = 'published' AND l.published_at < ?${ids ? ` AND l.form_id IN (${ids.map(() => '?').join(',')})` : ''} ORDER BY l.published_at DESC`;
  const items = await cards(c.env.DB, where, [before, ...(ids ?? [])], 24);
  return c.json({ lists: items, next: items.length === 24 ? items[items.length - 1]!.published_at : null });
});

// ---------- admin: suggested catalog items ----------

lists.get('/admin/suggestions', async c => {
  requireAdmin(c);
  const rows = (await c.env.DB.prepare(`SELECT i.*, u.handle FROM items i LEFT JOIN users u ON u.id = i.created_by WHERE i.public = 2 ORDER BY i.created_at LIMIT 100`).all<any>()).results;
  return c.json({ items: rows.map(r => ({ id: r.id, kind: r.kind, title: r.title, creator: r.creator, image: r.image?.startsWith('r2:') ? `/api/media/${r.image.slice(3)}` : null, handle: r.handle })) });
});

lists.post('/admin/items/:id/:verdict', async c => {
  requireAdmin(c);
  const verdict = c.req.param('verdict');
  if (verdict !== 'approve' && verdict !== 'reject') throw bad('approve or reject');
  await c.env.DB.prepare('UPDATE items SET public = ? WHERE id = ? AND public = 2').bind(verdict === 'approve' ? 1 : 0, c.req.param('id')).run();
  return c.json({ ok: true });
});

import type { List, ListCard, ListItem, UserLite } from '../../shared/types';
import { defaultStyle, formById, LAYOUTS, SKINS, TYPES, type Style } from '../../shared/forms';
import { imageUrl, notFound, forbidden, parseJson, slugify } from './util';

export const MAX_ITEMS = 12;

interface ListRow {
  id: string; user_id: string; slug: string; form_id: string; title: string; subtitle: string; style: string; status: 'draft' | 'published';
  remix_of: string | null; cover_key: string | null; views: number; copies: number; saves: number; published_at: number | null; updated_at: number;
  handle: string | null; name: string | null; avatar_key: string | null;
}

export const userLite = (r: { user_id: string; handle: string | null; name: string | null; avatar_key: string | null }): UserLite =>
  ({ id: r.user_id, handle: r.handle, name: r.name, avatar: r.avatar_key ? `/api/media/${r.avatar_key}` : null });

/** A stored style, made whole and safe: unknown values fall back to the form's own. */
export function cleanStyle(raw: unknown, formId: string, base?: Style): Style {
  const d = base ?? defaultStyle(formById(formId));
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Style>;
  return {
    skin: SKINS.some(k => k.id === s.skin) ? s.skin! : d.skin,
    type: TYPES.some(k => k.id === s.type) ? s.type! : d.type,
    layout: LAYOUTS.some(k => k.id === s.layout) ? s.layout! : d.layout,
    shine: typeof s.shine === 'number' && s.shine >= 0 && s.shine <= 100 ? Math.round(s.shine) : d.shine,
    notes: typeof s.notes === 'boolean' ? s.notes : d.notes,
    stamp: typeof s.stamp === 'boolean' ? s.stamp : d.stamp,
    remix: typeof s.remix === 'boolean' ? s.remix : d.remix,
    ranked: typeof s.ranked === 'boolean' ? s.ranked : d.ranked,
  };
}

const LIST_SELECT = `SELECT l.*, u.handle, u.name, u.avatar_key FROM lists l JOIN users u ON u.id = l.user_id`;

export async function listRow(db: D1Database, id: string) {
  return db.prepare(`${LIST_SELECT} WHERE l.id = ?`).bind(id).first<ListRow>();
}

/** Loads a list as the viewer may see it: a draft only by its owner. */
export async function loadList(db: D1Database, id: string, viewerId: string | null, opts: { mustOwn?: boolean } = {}): Promise<List> {
  const r = await listRow(db, id);
  if (!r || (r.status !== 'published' && r.user_id !== viewerId)) throw notFound('List not found');
  if (opts.mustOwn && r.user_id !== viewerId) throw forbidden('This list is not yours');
  return shape(db, r, viewerId);
}

export async function loadListBySlug(db: D1Database, handle: string, slug: string, viewerId: string | null): Promise<List> {
  const r = await db.prepare(`${LIST_SELECT} WHERE u.handle = ? AND l.slug = ?`).bind(handle.toLowerCase(), slug).first<ListRow>();
  if (!r || (r.status !== 'published' && r.user_id !== viewerId)) throw notFound('List not found');
  return shape(db, r, viewerId);
}

async function shape(db: D1Database, r: ListRow, viewerId: string | null): Promise<List> {
  const [items, src, saved] = await Promise.all([
    db.prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY position').bind(r.id).all<any>(),
    r.remix_of ? db.prepare('SELECT l.id, l.title, l.subtitle, l.slug, l.status, u.handle FROM lists l JOIN users u ON u.id = l.user_id WHERE l.id = ?').bind(r.remix_of).first<any>() : null,
    viewerId ? db.prepare('SELECT 1 FROM saves WHERE user_id = ? AND list_id = ?').bind(viewerId, r.id).first() : null,
  ]);
  return {
    id: r.id, slug: r.slug, form_id: r.form_id, title: r.title, subtitle: r.subtitle,
    style: cleanStyle(parseJson(r.style, {}), r.form_id), status: r.status,
    owner: userLite(r),
    remix_of: src && src.status === 'published' ? { id: src.id, title: src.title, subtitle: src.subtitle, slug: src.slug, handle: src.handle } : null,
    items: items.results.map(itemOut),
    views: r.views, copies: r.copies, saves: r.saves, saved: !!saved, mine: r.user_id === viewerId,
    cover: r.cover_key ? `/api/media/${r.cover_key}` : null,
    published_at: r.published_at, updated_at: r.updated_at,
  };
}

export const itemOut = (x: any): ListItem => ({
  id: x.id, position: x.position, item_id: x.item_id, kind: x.kind, title: x.title, creator: x.creator, note: x.note, image: imageUrl(x.image),
});

/** List cards (for feeds and profiles): a few covers each, not the whole list. */
export async function cards(db: D1Database, where: string, binds: unknown[], limit = 24): Promise<ListCard[]> {
  const rows = (await db.prepare(`${LIST_SELECT} WHERE ${where} LIMIT ${limit}`).bind(...binds).all<ListRow>()).results;
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const its = (await db.prepare(`SELECT list_id, position, image FROM list_items WHERE list_id IN (${ids.map(() => '?').join(',')}) ORDER BY position`)
    .bind(...ids).all<{ list_id: string; position: number; image: string | null }>()).results;
  const by = new Map<string, (string | null)[]>();
  for (const it of its) { const a = by.get(it.list_id) ?? []; a.push(imageUrl(it.image)); by.set(it.list_id, a); }
  return rows.map(r => ({
    id: r.id, slug: r.slug, form_id: r.form_id, title: r.title, subtitle: r.subtitle, style: cleanStyle(parseJson(r.style, {}), r.form_id),
    status: r.status, owner: userLite(r), covers: (by.get(r.id) ?? []).slice(0, 6), count: by.get(r.id)?.length ?? 0,
    copies: r.copies, saves: r.saves, updated_at: r.updated_at, published_at: r.published_at, cover: r.cover_key ? `/api/media/${r.cover_key}` : null,
  }));
}

/** A slug free for this person: the title's, with -2, -3 … when taken. */
export async function freeSlug(db: D1Database, userId: string, base: string, exceptId: string | null = null): Promise<string> {
  const root = slugify(base);
  const taken = new Set((await db.prepare(`SELECT slug FROM lists WHERE user_id = ? AND (slug = ? OR slug LIKE ?) AND id != ?`)
    .bind(userId, root, root + '-%', exceptId ?? '').all<{ slug: string }>()).results.map(r => r.slug));
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
}

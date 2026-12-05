// Search across the item catalog: what people have already added (our own items table) first, then live sources.
//   books  → Open Library (no key)           places → Photon / OpenStreetMap (no key, no photos: people add their own)
//   music, films → iTunes Search, called from the browser (see LIVE below)
//   food, other → our own items only
// Covers stay at their source; the app loads them through /api/img so they can be drawn on a canvas.
import type { CatalogItem } from '../../shared/types';
import type { ItemKind } from '../../shared/forms';
import type { Env } from '../env';
import { imageUrl } from './util';

const UA = 'Listiegram/1.0 (lists app; https://listiegram.xyz)';
const DAY = 86400;

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, cf: { cacheTtl: DAY, cacheEverything: true } });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status} ${(await res.text().catch(() => '')).slice(0, 120)}`);
  return res.json();
}

const year = (s: unknown) => { const m = typeof s === 'string' ? s.match(/^(\d{4})/) : null; return m ? Number(m[1]) : typeof s === 'number' ? s : null; };
type Found = CatalogItem & { raw: string | null };
const item = (x: Omit<CatalogItem, 'id' | 'image'> & { raw: string | null }): Found => ({ id: null, image: imageUrl(x.raw), ...x });

async function books(q: string): Promise<Found[]> {
  const d = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,author_name,first_publish_year,cover_i`);
  return (d.docs ?? []).map((b: any) => item({
    kind: 'book', title: b.title, creator: b.author_name?.slice(0, 2).join(', ') ?? null, year: b.first_publish_year ?? null,
    detail: 'Book', source: 'openlibrary', source_id: b.key, raw: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : null,
  }));
}

async function places(q: string): Promise<Found[]> {
  const d = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en`);
  const seen = new Set<string>();
  return (d.features ?? []).map((f: any) => f.properties).filter((p: any) => p?.name).map((p: any) => {
    const where = [p.city !== p.name ? p.city : null, p.state, p.country].filter(Boolean).slice(0, 2).join(', ');
    return item({ kind: 'place', title: p.name, creator: where || null, year: null, detail: placeType(p), source: 'photon', source_id: `${p.osm_type}${p.osm_id}`, raw: null });
  }).filter((x: CatalogItem) => { const k = `${x.title}|${x.creator}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
const placeType = (p: any) => {
  const t = String(p.type ?? p.osm_value ?? 'place');
  return ({ city: 'City', town: 'Town', village: 'Village', country: 'Country', state: 'Region', district: 'Neighbourhood', locality: 'Neighbourhood', house: 'Place', street: 'Street' } as Record<string, string>)[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, ' ');
};

/** Offline results for tests and local work (CATALOG_MODE=fixture). */
const FIXTURE: Record<ItemKind, [string, string, number | null, string][]> = {
  book: [['Kin', 'Tayari Jones', 2026, 'Book'], ['An American Marriage', 'Tayari Jones', 2018, 'Book'], ['Silver Sparrow', 'Tayari Jones', 2011, 'Book'],
    ['Grace', 'Chika Unigwe', 2026, 'Book'], ['Strangers', 'Belle Burden', 2026, 'Book'], ['The Caretaker', 'Marcus Kliewer', 2026, 'Book'], ['A Far-Flung Life', 'M.L. Stedman', 2026, 'Book']],
  music: [['Harbour Lights', 'Low Tide Choir', 2026, 'Album · 11 songs'], ['Harbour', 'Ada Night', 2025, 'Song'], ['Safe Harbour', 'Mirembe', 2024, 'Song'], ['Night Swim', 'Kola & The Wires', 2026, 'Album · 9 songs']],
  film: [['Night Bus', 'dir. Ife Morgan', 2026, 'Film · Drama'], ['The Last Night Bus', 'dir. Sam Okoro', 2024, 'Film · Thriller'], ['Harbour Town', 'dir. Ada Bello', 2025, 'Film · Comedy']],
  place: [['Lisbon', 'Portugal', null, 'City'], ['Alfama', 'Lisbon, Portugal', null, 'Neighbourhood'], ['Lagos', 'Nigeria', null, 'City'], ['Accra', 'Ghana', null, 'City']],
  food: [], other: [],
};
function fixture(kind: ItemKind, q: string): CatalogItem[] {
  const l = q.toLowerCase();
  return FIXTURE[kind].filter(([t, c]) => !l || t.toLowerCase().includes(l) || c.toLowerCase().includes(l))
    .map(([title, creator, y, detail]) => ({ id: null, kind, title, creator, year: y, detail, image: null, source: 'fixture', source_id: `${kind}:${title}` }));
}

// Music and film come from iTunes, searched in the person's browser (web/src/lib/itunes.ts): Apple limits each
// IP address, and every Worker shares Cloudflare's. Here we only add what people have already listed.
const LIVE: Partial<Record<ItemKind, (q: string) => Promise<(CatalogItem & { raw: string | null })[]>>> = { book: books, place: places };

export async function searchCatalog(env: Env, kind: ItemKind | 'all', q: string, viewerId: string | null): Promise<{ results: CatalogItem[]; error: string | null }> {
  const like = q ? `%${q.replace(/[%_]/g, '')}%` : '%';
  // ours first: popular public items, plus the viewer's own
  const ours = (await env.DB.prepare(`SELECT * FROM items WHERE (kind = ? OR ? = 'all') AND (public = 1 OR created_by = ?) AND (title LIKE ? OR creator LIKE ?)
     ORDER BY uses DESC, created_at DESC LIMIT ${q ? 6 : 20}`).bind(kind, kind, viewerId ?? '', like, like).all<any>()).results
    .map((r): CatalogItem => ({ id: r.id, kind: r.kind, title: r.title, creator: r.creator, year: r.year, detail: r.detail, image: imageUrl(r.image), source: r.source, source_id: r.source_id }));
  if (!q) return { results: ours, error: null };
  let theirs: CatalogItem[] = [], error: string | null = null;
  const kinds: ItemKind[] = kind === 'all' ? ['book', 'place'] : [kind];
  const lists = await Promise.all(kinds.map(k => {
    if (env.CATALOG_MODE === 'fixture') return Promise.resolve(fixture(k, q));
    const fn = LIVE[k];
    return fn ? fn(q).then(xs => xs.map(({ raw: _r, ...x }) => x)).catch(e => { error = String(e instanceof Error ? e.message : e).slice(0, 200); console.error('catalog', k, error); return [] as CatalogItem[]; }) : Promise.resolve([] as CatalogItem[]);
  }));
  // across kinds, take turns so one source doesn't bury the other
  theirs = kind === 'all' ? lists.reduce((acc, l) => { const out: CatalogItem[] = []; for (let i = 0; i < Math.max(acc.length, l.length); i++) { if (acc[i]) out.push(acc[i]!); if (l[i]) out.push(l[i]!); } return out; }, [] as CatalogItem[]) : lists[0]!;
  const have = new Set(ours.map(o => `${o.source}|${o.source_id}`));
  return { results: [...ours, ...theirs.filter(t => !have.has(`${t.source}|${t.source_id}`))].slice(0, 24), error };
}

/** The original source URL for a search result's image, rebuilt from the proxied form, so we store the real one. */
export function rawImage(src: string | null | undefined): string | null {
  if (!src) return null;
  if (src.startsWith('/api/img?src=')) return decodeURIComponent(src.slice('/api/img?src='.length));
  if (src.startsWith('/api/media/')) return 'r2:' + src.slice('/api/media/'.length);
  return null;
}

export const IMAGE_HOSTS = [/^covers\.openlibrary\.org$/, /^([a-z0-9-]+\.)*archive\.org$/, /^is\d*-ssl\.mzstatic\.com$/, /^([a-z0-9-]+\.)*mzstatic\.com$/];

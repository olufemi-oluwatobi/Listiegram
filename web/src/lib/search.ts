// One search for the whole app: our catalog (and books and places) from the server, music and film from iTunes
// in the browser. Used by the start-a-list search on the home screen and the add-item sheet in the editor.
import { useEffect, useState } from 'react';
import type { ItemKind } from '../../../shared/forms';
import type { CatalogItem } from '../../../shared/types';
import { api } from './api';
import { itunesSearch } from './itunes';

export type SearchKind = ItemKind | 'all';
export const keyOf = (r: CatalogItem) => `${r.source}|${r.source_id}`;

function interleave<T>(...lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]!);
  return out;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** How well a result matches what was typed: whole words in the title or creator count most, an exact title more. */
export function relevance(r: CatalogItem, q: string): number {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return 0;
  const hay = norm(`${r.title} ${r.creator ?? ''}`).split(' ');
  let s = 0;
  for (const w of words) s += hay.includes(w) ? 2 : hay.some(h => h.startsWith(w)) ? 1 : 0;
  if (norm(r.title) === norm(q) || norm(r.creator ?? '') === norm(q)) s += 3;
  return s / words.length;
}
/** Best matches first; ties keep the sources taking turns. */
const rank = (xs: CatalogItem[], q: string) => xs.map((x, i) => ({ x, i, s: relevance(x, q) })).sort((a, b) => b.s - a.s || a.i - b.i).map(o => o.x);

export function useCatalogSearch(kind: SearchKind, q: string, enabled = true) {
  const [results, setResults] = useState<CatalogItem[] | null>(null);
  const [sourceDown, setSourceDown] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    const term = q.trim();
    setResults(r => (term ? r : null));
    const t = setTimeout(() => {
      const ours = api<{ results: CatalogItem[] }>(`/catalog/search?kind=${kind}&q=${encodeURIComponent(term)}`).then(r => r.results).catch(() => [] as CatalogItem[]);
      const apple = (k: 'music' | 'film') => (term && (kind === k || kind === 'all')
        ? itunesSearch(k, term).then(r => ({ r, ok: true }), () => ({ r: [] as CatalogItem[], ok: false }))
        : Promise.resolve({ r: [] as CatalogItem[], ok: true }));
      void Promise.all([ours, apple('music'), apple('film')]).then(([a, m, f]) => {
        if (!on) return;
        const seen = new Set(a.map(keyOf));
        const fresh = (l: CatalogItem[]) => l.filter(x => !seen.has(keyOf(x)));
        const merged = kind === 'all' ? interleave(a, fresh(m.r).slice(0, 10), fresh(f.r).slice(0, 8)) : [...a, ...fresh(m.r), ...fresh(f.r)];
        setResults(rank(merged, term).slice(0, 30));
        setSourceDown(!m.ok || !f.ok);
      });
    }, term ? 280 : 0);
    return () => { on = false; clearTimeout(t); };
  }, [kind, q, enabled]);
  return { results, sourceDown };
}

/** Picks waiting for sign-in: kept for the session so "Next" can finish after the code email. */
const PENDING = 'lg_picked';
export const savePicked = (items: CatalogItem[]) => sessionStorage.setItem(PENDING, JSON.stringify(items));
export const takePicked = (): CatalogItem[] => {
  try { const v = JSON.parse(sessionStorage.getItem(PENDING) ?? '[]'); sessionStorage.removeItem(PENDING); return Array.isArray(v) ? v : []; }
  catch { return []; }
};

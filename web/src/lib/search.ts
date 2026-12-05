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
        setResults((kind === 'all' ? interleave(a, fresh(m.r).slice(0, 8), fresh(f.r).slice(0, 8)) : [...a, ...fresh(m.r), ...fresh(f.r)]).slice(0, 30));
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

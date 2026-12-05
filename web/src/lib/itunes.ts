// Music and film search, straight from the person's browser to Apple's iTunes Search API.
// Apple limits requests per IP address; from a Worker every request shares Cloudflare's addresses
// (and their limit), so the search runs here, where each person has their own allowance.
// Apple's API has no CORS headers, so this uses its JSONP callback.
import type { CatalogItem } from '../../../shared/types';

let seq = 0;
const cache = new Map<string, Promise<any>>();

function jsonp(url: string): Promise<any> {
  let p = cache.get(url);
  if (p) return p;
  p = new Promise((resolve, reject) => {
    const name = `__lgItunes${Date.now().toString(36)}${seq++}`;
    const s = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const done = () => { clearTimeout(timer); delete w[name]; s.remove(); };
    const timer = setTimeout(() => { done(); reject(new Error('iTunes did not answer')); }, 8000);
    w[name] = (data: unknown) => { done(); resolve(data); };
    s.onerror = () => { done(); reject(new Error('iTunes could not be reached')); };
    s.src = `${url}&callback=${name}`;
    document.head.appendChild(s);
  });
  p.catch(() => cache.delete(url));
  cache.set(url, p);
  return p;
}

const year = (s: unknown) => { const m = typeof s === 'string' ? s.match(/^(\d{4})/) : null; return m ? Number(m[1]) : null; };
const art = (u: unknown, size: string) => (typeof u === 'string' && u.startsWith('https://') ? `/api/img?src=${encodeURIComponent(u.replace(/\/\d+x\d+bb\./, `/${size}bb.`))}` : null);
const search = (q: string, params: string) => jsonp(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&${params}`).then((d: any) => (d?.results ?? []) as any[]);

function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) out.push(a[i]!); if (b[i]) out.push(b[i]!); }
  return out;
}

export async function itunesSearch(kind: 'music' | 'film', q: string): Promise<CatalogItem[]> {
  if (kind === 'music') {
    const [albums, songs] = await Promise.all([search(q, 'media=music&entity=album&limit=8'), search(q, 'media=music&entity=song&limit=8')]);
    return interleave(
      albums.map((r): CatalogItem => ({ id: null, kind: 'music', title: r.collectionName, creator: r.artistName ?? null, year: year(r.releaseDate),
        detail: `Album${r.trackCount ? ` · ${r.trackCount} songs` : ''}`, image: art(r.artworkUrl100, '600x600'), source: 'itunes', source_id: `album:${r.collectionId}` })),
      songs.map((r): CatalogItem => ({ id: null, kind: 'music', title: r.trackName, creator: r.artistName ?? null, year: year(r.releaseDate),
        detail: `Song${r.collectionName ? ` · ${r.collectionName}` : ''}`, image: art(r.artworkUrl100, '600x600'), source: 'itunes', source_id: `song:${r.trackId}` })),
    );
  }
  const [movies, tv] = await Promise.all([search(q, 'media=movie&entity=movie&limit=10'), search(q, 'media=tvShow&entity=tvSeason&limit=5')]);
  return [
    ...movies.map((r): CatalogItem => ({ id: null, kind: 'film', title: r.trackName, creator: r.artistName ? `dir. ${r.artistName}` : null, year: year(r.releaseDate),
      detail: `Film${r.primaryGenreName ? ` · ${r.primaryGenreName}` : ''}`, image: art(r.artworkUrl100, '600x900'), source: 'itunes', source_id: `movie:${r.trackId}` })),
    ...tv.map((r): CatalogItem => ({ id: null, kind: 'film', title: r.collectionName, creator: r.artistName ?? null, year: year(r.releaseDate),
      detail: 'TV', image: art(r.artworkUrl100, '600x600'), source: 'itunes', source_id: `tv:${r.collectionId}` })),
  ].filter(x => x.title);
}

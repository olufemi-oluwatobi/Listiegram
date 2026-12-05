import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CATEGORIES, FORMS, KIND_LABEL, formById, pickTemplate, type Category } from '../../../shared/forms';
import type { CatalogItem, List, ListCard } from '../../../shared/types';
import { Card } from '../components/Card';
import { Thumb } from '../components/CatalogSheet';
import { api, errText } from '../lib/api';
import { sampleCard } from '../lib/card';
import { keyOf, savePicked, useCatalogSearch, type SearchKind } from '../lib/search';
import { useSession } from '../lib/session';
import { Avatar, Chips, Headline, Ic, Wordmark } from '../ui';
import { summaryCard } from './Explore';

const MAX = 12;
const KINDS: { id: SearchKind; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'book', label: 'Books' }, { id: 'music', label: 'Music' }, { id: 'film', label: 'Film' }, { id: 'place', label: 'Places' },
];
const TRAY = 'lg_tray';

/** Makes a list from picked items and opens it in the editor. */
export async function startList(items: CatalogItem[]): Promise<List> {
  return api<List>('/lists', { body: { items } });
}

export default function Home() {
  const { me, toast, ensureUser } = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<SearchKind>('all');
  const [picked, setPicked] = useState<CatalogItem[]>(() => { try { return JSON.parse(sessionStorage.getItem(TRAY) ?? '[]'); } catch { return []; } });
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState<'All' | Category>('All');
  const [drafts, setDrafts] = useState<ListCard[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const searching = q.trim().length > 0;
  const { results, sourceDown } = useCatalogSearch(kind, q, searching);

  useEffect(() => { sessionStorage.setItem(TRAY, JSON.stringify(picked)); }, [picked]);
  useEffect(() => {
    if (!me) return;
    api<{ drafts: ListCard[] }>('/me/drafts').then(r => setDrafts(r.drafts.slice(0, 8))).catch(() => {});
  }, [me?.id]);
  // the + in the bottom bar lands here, ready to type
  useEffect(() => { if ((loc.state as { pick?: boolean } | null)?.pick) { window.scrollTo({ top: 0, behavior: 'smooth' }); searchRef.current?.focus(); } }, [loc.key]);   // eslint-disable-line react-hooks/exhaustive-deps

  const pickedKeys = useMemo(() => new Set(picked.map(keyOf)), [picked]);
  const toggle = (r: CatalogItem) => {
    const k = keyOf(r);
    if (pickedKeys.has(k)) { setPicked(p => p.filter(x => keyOf(x) !== k)); return; }
    if (picked.length >= MAX) { toast(`A list holds up to ${MAX}`); return; }
    setPicked(p => [...p, r]);
  };
  const next = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    try {
      // no sign-up to make a list: a guest account is made if needed (sign-up comes when exporting)
      const u = await ensureUser();
      if (!u.guest && !u.handle) { savePicked(picked); setPicked([]); nav('/setup?next=/start'); return; }
      const l = await startList(picked); setPicked([]); nav(`/edit/${l.id}`);
    }
    catch (e) { toast(errText(e)); setBusy(false); }
  };
  const template = picked.length ? pickTemplate(picked.map(p => p.kind)) : null;

  const forms = useMemo(() => FORMS.filter(f => cat === 'All' || f.category === cat), [cat]);
  const cards = useMemo(() => forms.map(f => ({ f, d: sampleCard(f) })), [forms]);
  const featured = formById('top5-books');
  const featuredCard = useMemo(() => sampleCard(featured), []);

  return (
    <div className={picked.length ? 'pb-[200px]' : 'pb-[120px]'}>
      <header className="flex items-center justify-between px-5 pb-1 pt-[max(18px,env(safe-area-inset-top))]">
        <Wordmark />
        {me && !me.guest ? <Link to={me.handle ? `/@${me.handle}` : '/setup'} aria-label="Your profile"><Avatar user={me} /></Link>
          : <Link to="/signin" className="flex h-10 items-center rounded-full border border-line-2 px-4 text-[14px] font-semibold">Sign in</Link>}
      </header>

      <div className="px-5">
        {!searching && <Headline className="mb-5 mt-3" />}

        <div className={`sticky top-0 z-20 -mx-5 bg-ink px-5 pb-3 ${searching ? 'pt-3' : 'pt-0'}`}>
          <label className="foil block rounded-[16px] p-[1.5px]">
            <span className="flex h-[54px] items-center gap-2.5 rounded-[14.5px] bg-[#1a1824] px-4 text-mute">
              <Ic.Search />
              <span className="sr-only">Start a list: search for things to put on it</span>
              <input ref={searchRef} value={q} onChange={e => setQ(e.target.value)} enterKeyHint="search" autoComplete="off"
                placeholder="Start a list: a book, song, film, place…" className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-paper outline-none placeholder:text-mute" />
              {q && <button onClick={() => setQ('')} aria-label="Clear search" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/5"><Ic.X /></button>}
            </span>
          </label>
          {searching && <div className="mt-3"><Chips label="What to search" value={kind} onChange={setKind} options={KINDS} size="sm" /></div>}
        </div>

        {searching ? (
          <section aria-label="Search results" aria-live="polite">
            <p className="pb-1 pt-1 text-[12px] font-bold tracking-[1.5px] text-mute">
              {results === null ? 'SEARCHING…' : results.length ? 'TAP TO PICK · AS MANY AS YOU LIKE' : ''}
            </p>
            <ul className="flex flex-col">
              {results?.map(r => {
                const on = pickedKeys.has(keyOf(r));
                return (
                  <li key={keyOf(r)}>
                    <button onClick={() => toggle(r)} aria-pressed={on} className="flex w-full items-center gap-3 border-b border-[#201d2b] py-2 text-left">
                      <Thumb image={r.image} title={r.title} kind={r.kind} size={56} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[15px] font-semibold">{r.title}</span>
                        {r.creator && <span className="truncate text-[13px] text-mute">{r.creator}</span>}
                        <span className="truncate text-[11px] text-dim">{[r.detail ?? KIND_LABEL[r.kind], r.year].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className={`grid h-11 w-11 flex-none place-items-center rounded-full transition ${on ? 'foil text-ink' : 'border border-line-2'}`}>{on ? <Ic.Check /> : <Ic.Plus s={16} />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {results && results.length === 0 && (
              <p className="py-10 text-center text-[14px] text-mute">
                {sourceDown ? 'Search is busy right now. Try again in a moment.' : <>Nothing found for “{q}”. Start from a template below and add your own photo.</>}
              </p>
            )}
            <button onClick={() => setQ('')} className="mt-5 w-full text-center text-[13px] font-semibold text-mute underline">Or start from a template</button>
          </section>
        ) : (
          <>
            {drafts.length > 0 && (
              <section className="mb-6 mt-2">
                <h2 className="mb-3 text-[15px] font-bold">Keep going</h2>
                <div className="noscroll -mx-5 flex gap-3 overflow-x-auto px-5">
                  {drafts.map(d => (
                    <Link key={d.id} to={`/edit/${d.id}`} className="w-[92px] flex-none">
                      <div className="overflow-hidden rounded-xl"><Card data={summaryCard(d)} slide={{ type: 'intro' }} /></div>
                      <p className="mt-1.5 truncate text-[12px] font-semibold">{d.title} {d.subtitle}</p>
                      <p className="text-[11px] text-mute">{d.count} picks · draft</p>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <h2 className="mb-3 mt-4 font-serif text-[26px] italic leading-none">or start from a template</h2>
            <div className="mb-4"><Chips label="Template category" value={cat} onChange={setCat} options={(['All', ...CATEGORIES] as const).map(c => ({ id: c, label: c }))} /></div>

            {cat === 'All' && (
              <Link to={`/templates/${featured.id}`} className="foil mb-5 block rounded-[22px] p-[2px]">
                <div className="flex gap-4 rounded-[20px] bg-ink p-[18px]">
                  <div className="w-[104px] flex-none overflow-hidden rounded-xl"><Card data={featuredCard} slide={{ type: 'intro' }} /></div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[11px] font-bold tracking-[1.5px] text-butter">FEATURED TEMPLATE</span>
                    <span className="font-display text-[26px] uppercase leading-none">{featured.name}</span>
                    <span className="text-[13px] leading-snug text-mute">{featured.blurb}</span>
                    <span className="mt-auto inline-flex h-9 w-fit items-center rounded-full bg-paper px-3.5 text-[13px] font-bold text-ink">Use this template</span>
                  </div>
                </div>
              </Link>
            )}
            <div className="grid grid-cols-2 gap-3">
              {cards.map(({ f, d }) => (
                <Link key={f.id} to={`/templates/${f.id}`} className="group flex flex-col gap-2">
                  <div className="overflow-hidden rounded-2xl border border-line transition group-hover:border-mute"><Card data={d} slide={{ type: 'intro' }} /></div>
                  <span>
                    <span className="block text-[14px] font-semibold">{f.name}</span>
                    <span className="block text-[12px] text-mute">{f.category} · {f.count} picks</span>
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {picked.length > 0 && (
        <div className="pop fixed inset-x-0 bottom-[96px] z-30 mx-auto max-w-[480px] px-3">
          <div className="flex items-center gap-3 rounded-[22px] border border-line-2 bg-ink-3/95 p-2.5 pl-3 shadow-pop backdrop-blur">
            <div className="noscroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto" role="list" aria-label="Your picks">
              {picked.map((p, i) => (
                <button key={keyOf(p)} role="listitem" onClick={() => toggle(p)} aria-label={`Remove ${p.title}`} className="relative flex flex-none p-1">
                  <Thumb image={p.image} title={p.title} kind={p.kind} size={40} />
                  <span className="absolute left-0 top-0 grid h-4 w-4 place-items-center rounded-full bg-paper font-display text-[10px] text-ink">{i + 1}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-none flex-col items-end">
              <button onClick={next} disabled={busy} className="foil flex h-11 items-center gap-1.5 rounded-[14px] px-4 text-[15px] font-bold text-ink">{busy ? 'Making…' : <>Next <Ic.Arrow /></>}</button>
              <span className="mt-1 text-[10px] text-mute">{picked.length} picked{template ? ` · ${template.name}` : ''}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

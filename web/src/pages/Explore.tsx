import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, formById, type Category } from '../../../shared/forms';
import type { ListCard } from '../../../shared/types';
import { Card } from '../components/Card';
import { api, count } from '../lib/api';
import type { CardData } from '../render/draw';
import { Chips, Empty, Spinner, Wordmark } from '../ui';

/** A list card's cover art for feeds: its intro slide, drawn from the covers we have. */
export function summaryCard(l: ListCard): CardData {
  const kind = formById(l.form_id).kind;
  return {
    title: l.title, subtitle: l.subtitle, handle: l.owner.handle, category: formById(l.form_id).category, style: l.style,
    items: Array.from({ length: l.count }, (_, i) => ({ title: '', creator: null, note: null, image: l.covers[i] ?? null, kind, seed: `${l.id}${i}` })),
  };
}

export function ListGrid({ lists, drafts = false }: { lists: ListCard[]; drafts?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {lists.map(l => (
        <Link key={l.id} to={drafts ? `/edit/${l.id}` : `/@${l.owner.handle}/${l.slug}`} className="group flex flex-col gap-2">
          <div className="overflow-hidden rounded-2xl border border-line transition group-hover:border-mute"><Card data={summaryCard(l)} slide={{ type: 'intro' }} /></div>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold">{l.title} {l.subtitle}</span>
            <span className="block truncate text-[12px] text-mute">
              {drafts ? `${l.count} picks · draft` : `@${l.owner.handle}${l.copies ? ` · ${count(l.copies)} copies` : ''}`}
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export default function Explore() {
  const [cat, setCat] = useState<'All' | Category>('All');
  const [lists, setLists] = useState<ListCard[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    setLists(null);
    api<{ lists: ListCard[]; next: number | null }>(`/explore${cat === 'All' ? '' : `?category=${encodeURIComponent(cat)}`}`)
      .then(r => { setLists(r.lists); setNext(r.next); }).catch(() => setLists([]));
  }, [cat]);

  const loadMore = async () => {
    if (!next) return;
    setMore(true);
    const qs = new URLSearchParams({ before: String(next), ...(cat === 'All' ? {} : { category: cat }) });
    try { const r = await api<{ lists: ListCard[]; next: number | null }>(`/explore?${qs}`); setLists(l => [...(l ?? []), ...r.lists]); setNext(r.next); }
    finally { setMore(false); }
  };

  return (
    <div className="px-5 pb-[120px]">
      <header className="flex items-center justify-between pb-1 pt-[max(18px,env(safe-area-inset-top))]"><Wordmark /></header>
      <h1 className="mb-4 mt-3 font-display text-[42px] uppercase leading-[.95]">Explore<br /><span className="font-serif text-[40px] normal-case italic text-mute">steal a good list.</span></h1>
      <div className="mb-5"><Chips label="Category" value={cat} onChange={setCat} options={(['All', ...CATEGORIES] as const).map(c => ({ id: c, label: c }))} /></div>
      {lists === null ? <Spinner /> : lists.length === 0 ? (
        <Empty title="Nothing here yet.">Be the first: <Link to="/" className="font-semibold text-paper underline">start a list</Link> and share it.</Empty>
      ) : (
        <>
          <ListGrid lists={lists} />
          {next && <button onClick={loadMore} disabled={more} className="mt-6 h-12 w-full rounded-2xl border border-line-2 font-semibold">{more ? 'Loading…' : 'More lists'}</button>}
        </>
      )}
    </div>
  );
}

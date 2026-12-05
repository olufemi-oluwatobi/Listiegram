import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CATEGORIES, FORMS, fillYear, formById, type Category } from '../../../shared/forms';
import type { ListCard } from '../../../shared/types';
import { Card } from '../components/Card';
import { api } from '../lib/api';
import { sampleCard } from '../lib/card';
import { useSession } from '../lib/session';
import { Avatar, Chips, Ic, Wordmark } from '../ui';
import { summaryCard } from './Explore';

export default function Forms() {
  const { me } = useSession();
  const loc = useLocation();
  const [cat, setCat] = useState<'All' | Category>('All');
  const [q, setQ] = useState('');
  const [drafts, setDrafts] = useState<ListCard[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!me?.handle) return;
    api<{ drafts: ListCard[] }>(`/people/${me.handle}`).then(r => setDrafts(r.drafts.slice(0, 8))).catch(() => {});
  }, [me?.handle]);
  useEffect(() => { if ((loc.state as any)?.pick) gridRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [loc.key]);

  const forms = useMemo(() => {
    const l = q.trim().toLowerCase();
    return FORMS.filter(f => (cat === 'All' || f.category === cat) &&
      (!l || `${f.name} ${f.category} ${fillYear(f.title)} ${fillYear(f.subtitle)} ${f.kind}`.toLowerCase().includes(l)));
  }, [cat, q]);
  const featured = formById('top5-books');
  const featuredCard = useMemo(() => sampleCard(featured), []);
  const cards = useMemo(() => forms.map(f => ({ f, d: sampleCard(f) })), [forms]);

  return (
    <div className="pb-[120px]">
      <header className="flex items-center justify-between px-5 pb-1 pt-[max(18px,env(safe-area-inset-top))]">
        <Wordmark />
        {me ? <Link to={me.handle ? `/@${me.handle}` : '/setup'} aria-label="Your profile"><Avatar user={me} /></Link>
          : <Link to="/signin" className="flex h-10 items-center rounded-full border border-line-2 px-4 text-[14px] font-semibold">Sign in</Link>}
      </header>

      <div className="px-5">
        <h1 className="mb-4 mt-3 font-display text-[42px] uppercase leading-[.95] tracking-[.3px]">
          Make a list<br /><span className="font-serif text-[40px] normal-case italic text-mute">people will copy.</span>
        </h1>

        <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-[#1a1824] px-3.5 text-mute focus-within:border-mute">
          <Ic.Search />
          <span className="sr-only">Search forms</span>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search forms: books, songs, films, places"
            className="h-full flex-1 bg-transparent text-[15px] text-paper outline-none placeholder:text-dim" />
          {q && <button onClick={() => setQ('')} aria-label="Clear search" className="grid h-8 w-8 place-items-center"><Ic.X /></button>}
        </label>

        <div className="mb-5 mt-3.5">
          <Chips label="Category" value={cat} onChange={setCat} options={(['All', ...CATEGORIES] as const).map(c => ({ id: c, label: c }))} />
        </div>

        {drafts.length > 0 && (
          <section className="mb-6">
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

        {cat === 'All' && !q && (
          <Link to={`/forms/${featured.id}`} className="foil block rounded-[22px] p-[2px]">
            <div className="flex gap-4 rounded-[20px] bg-ink p-[18px]">
              <div className="w-[104px] flex-none overflow-hidden rounded-xl"><Card data={featuredCard} slide={{ type: 'intro' }} /></div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[11px] font-bold tracking-[1.5px] text-butter">FEATURED FORM</span>
                <span className="font-display text-[26px] uppercase leading-none">{featured.name}</span>
                <span className="text-[13px] leading-snug text-mute">{featured.blurb}</span>
                <span className="mt-auto inline-flex h-9 w-fit items-center rounded-full bg-paper px-3.5 text-[13px] font-bold text-ink">Use this form</span>
              </div>
            </div>
          </Link>
        )}

        <div ref={gridRef} className="mb-3 mt-6 flex items-baseline justify-between scroll-mt-4">
          <h2 className="text-[17px] font-bold">{cat === 'All' ? 'All forms' : `${cat} forms`}</h2>
          <span className="text-[13px] text-mute">{forms.length} {forms.length === 1 ? 'form' : 'forms'}</span>
        </div>
        {forms.length === 0 && <p className="py-10 text-center text-mute">No forms match “{q}”.</p>}
        <div className="grid grid-cols-2 gap-3">
          {cards.map(({ f, d }) => (
            <Link key={f.id} to={`/forms/${f.id}`} className="group flex flex-col gap-2">
              <div className="overflow-hidden rounded-2xl border border-line transition group-hover:border-mute"><Card data={d} slide={{ type: 'intro' }} /></div>
              <span>
                <span className="block text-[14px] font-semibold">{f.name}</span>
                <span className="block text-[12px] text-mute">{f.category} · {f.count} picks</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

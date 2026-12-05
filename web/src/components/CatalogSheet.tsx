import { useEffect, useMemo, useRef, useState } from 'react';
import { formById, KIND_LABEL, type ItemKind } from '../../../shared/forms';
import type { CatalogItem, List } from '../../../shared/types';
import { api, errText, upload } from '../lib/api';
import { itunesSearch } from '../lib/itunes';
import { useSession } from '../lib/session';
import { coverAspect } from '../render/draw';
import { Ic, Sheet, Switch } from '../ui';
import { COVER_ASPECTS, Crop } from './Crop';

const TABS: ItemKind[] = ['book', 'music', 'film', 'place', 'food', 'other'];
const TAB_LABEL: Record<ItemKind, string> = { book: 'Books', music: 'Music', film: 'Film', place: 'Places', food: 'Food', other: 'Other' };
const HINT: Record<ItemKind, string> = { book: 'Title or author', music: 'Album, song or artist', film: 'Film, show or director', place: 'City, place or spot', food: 'Dish or restaurant', other: 'Anything' };
const keyOf = (r: CatalogItem) => `${r.source}|${r.source_id}`;

export function Thumb({ image, title, kind, size = 48 }: { image: string | null; title: string; kind: ItemKind; size?: number }) {
  const a = coverAspect(kind);
  const w = a >= 1 ? size : size * a, h = a >= 1 ? size / a : size;
  return image
    ? <img src={image} alt="" loading="lazy" className="flex-none rounded-[5px] bg-ink-3 object-cover" style={{ width: w, height: h }} />
    : <span className="relative flex-none overflow-hidden rounded-[5px] bg-[#2d1b3d]" style={{ width: w, height: h }}>
        <span className="absolute -bottom-1/4 -left-1/3 h-3/5 w-[130%] rounded-[50%] bg-pink/70" />
        <span className="absolute left-1 right-1 top-1 font-display text-[9px] uppercase leading-none text-paper">{title.split(' ')[0]}</span>
      </span>;
}

/** Search the catalog and add to a list; or add your own with a photo. */
export function CatalogSheet({ list, open, onClose, onChange, startOwn = false }: { list: List; open: boolean; onClose: () => void; onChange: (l: List) => void; startOwn?: boolean }) {
  const form = formById(list.form_id);
  const { toast } = useSession();
  const [kind, setKind] = useState<ItemKind>(form.kind);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CatalogItem[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [added, setAdded] = useState<Map<string, string>>(new Map());   // result → list item id
  const [own, setOwn] = useState(startOwn);
  const [sourceDown, setSourceDown] = useState(false);
  const max = Math.min(12, form.max);
  const full = list.items.length >= max;

  useEffect(() => { if (open) { setOwn(startOwn); setAdded(new Map()); } }, [open, startOwn]);
  useEffect(() => {
    if (!open || own) return;
    let on = true;
    const t = setTimeout(() => {
      const term = q.trim();
      const ours = api<{ results: CatalogItem[] }>(`/catalog/search?kind=${kind}&q=${encodeURIComponent(term)}`).then(r => r.results).catch(() => [] as CatalogItem[]);
      const apple = term && (kind === 'music' || kind === 'film') ? itunesSearch(kind, term).then(r => ({ r, ok: true }), () => ({ r: [] as CatalogItem[], ok: false })) : Promise.resolve({ r: [] as CatalogItem[], ok: true });
      void Promise.all([ours, apple]).then(([a, b]) => {
        if (!on) return;
        const seen = new Set(a.map(keyOf));
        setResults([...a, ...b.r.filter(x => !seen.has(keyOf(x)))].slice(0, 24));
        setSourceDown(!b.ok);
      });
    }, q ? 280 : 0);
    return () => { on = false; clearTimeout(t); };
  }, [kind, q, open, own]);

  const toggle = async (r: CatalogItem) => {
    const k = keyOf(r);
    setBusyKey(k);
    try {
      const li = added.get(k);
      if (li) {
        const l = await api<List>(`/lists/${list.id}/items/${li}`, { method: 'DELETE' });
        setAdded(m => { const n = new Map(m); n.delete(k); return n; });
        onChange(l);
      } else {
        if (full) { toast(`This form holds ${max}. Remove one to add another`); return; }
        const before = new Set(list.items.map(i => i.id));
        const l = await api<List>(`/lists/${list.id}/items`, { body: { item: r } });
        const fresh = l.items.find(i => !before.has(i.id));
        if (fresh) setAdded(m => new Map(m).set(k, fresh.id));
        onChange(l);
      }
    } catch (e) { toast(errText(e)); } finally { setBusyKey(null); }
  };

  const slot = list.items.length + 1;
  return (
    <Sheet open={open} onClose={onClose} label={own ? 'Add your own' : 'Add from catalog'} tall>
      {own ? <OwnForm list={list} kind={kind} onBack={() => setOwn(false)} onDone={l => { onChange(l); onClose(); }} /> : (
        <>
          <div className="flex items-center justify-between px-5 pt-2">
            <h2 className="font-display text-[26px] uppercase">{full ? `${max} of ${max}` : `Add #${slot}`}</h2>
            <button onClick={onClose} className="h-11 text-[15px] font-semibold text-butter">Done</button>
          </div>
          <label className="mx-5 mt-2.5 flex h-12 items-center gap-2.5 rounded-[14px] border border-line-2 bg-ink-3 px-3.5 text-mute focus-within:border-mute">
            <Ic.Search />
            <span className="sr-only">Search the catalog</span>
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={HINT[kind]} enterKeyHint="search"
              className="h-full flex-1 bg-transparent text-[15px] text-paper outline-none placeholder:text-dim" />
            {q && <button onClick={() => setQ('')} aria-label="Clear" className="grid h-8 w-8 place-items-center"><Ic.X /></button>}
          </label>
          <div role="tablist" aria-label="Catalog" className="noscroll mx-5 mt-3.5 flex gap-1.5 overflow-x-auto rounded-[14px] bg-ink-3 p-1">
            {TABS.map(t => (
              <button key={t} role="tab" aria-selected={t === kind} onClick={() => { setKind(t); setResults(null); }}
                className={`h-[38px] flex-1 whitespace-nowrap rounded-[10px] px-2.5 text-[13px] font-semibold ${t === kind ? 'bg-paper text-ink' : 'text-mute'}`}>{TAB_LABEL[t]}</button>
            ))}
          </div>
          <div className="flex items-baseline justify-between px-5 pb-2 pt-4">
            <span className="text-[12px] font-bold tracking-[1.5px] text-mute">
              {results === null ? 'SEARCHING…' : q ? `${results.length} RESULTS IN ${TAB_LABEL[kind].toUpperCase()}` : results.length ? 'POPULAR ON LISTIEGRAM' : 'TYPE TO SEARCH'}
            </span>
            <span className="text-[12px] text-mute">{list.items.length} of {max}</span>
          </div>
          <ul className="noscroll flex-1 overflow-y-auto px-5">
            {results?.map(r => {
              const k = keyOf(r), on = added.has(k) || (r.id != null && list.items.some(i => i.item_id === r.id));
              return (
                <li key={k} className="flex items-center gap-3 border-b border-[#201d2b] py-2">
                  <Thumb image={r.image} title={r.title} kind={r.kind} size={56} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold">{r.title}</span>
                    {r.creator && <span className="truncate text-[13px] text-mute">{r.creator}</span>}
                    <span className="truncate text-[11px] text-dim">{[r.detail ?? KIND_LABEL[r.kind], r.year].filter(Boolean).join(' · ')}</span>
                  </span>
                  <button onClick={() => toggle(r)} disabled={busyKey === k || (on && !added.has(k))} aria-label={(on ? 'Remove ' : 'Add ') + r.title}
                    className={`grid h-11 w-11 flex-none place-items-center rounded-full transition disabled:opacity-60 ${on ? 'foil text-ink' : 'border border-line-2'}`}>
                    {on ? <Ic.Check /> : <Ic.Plus s={16} />}
                  </button>
                </li>
              );
            })}
            {results && q && results.length === 0 && <li className="py-8 text-center text-[14px] text-mute">{sourceDown ? `Couldn't reach the ${TAB_LABEL[kind].toLowerCase()} catalog. Try again in a moment, or add it yourself below.` : `Nothing found for “${q}”. Add it yourself below.`}</li>}
          </ul>
          <div className="flex flex-col gap-2.5 border-t border-[#23202e] px-5 pb-6 pt-3">
            <span className="text-center text-[13px] text-mute">Not in the catalog? Your own photo works too.</span>
            <button onClick={() => setOwn(true)} disabled={full} className="flex h-[52px] items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-[#5a5668] font-bold disabled:opacity-40"><Ic.Camera /> Add your own</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function OwnForm({ list, kind: k0, onBack, onDone }: { list: List; kind: ItemKind; onBack: () => void; onDone: (l: List) => void }) {
  const { toast } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [title, setTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [kind, setKind] = useState<ItemKind>(k0);
  const [suggest, setSuggest] = useState(false);
  const [busy, setBusy] = useState(false);
  const initial = useMemo(() => (coverAspect(kind) === 1 ? 'album' : coverAspect(kind) < 0.7 ? 'cover' : 'photo'), [kind]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const save = async () => {
    if (!title.trim()) { toast('Give it a title'); return; }
    setBusy(true);
    try {
      const up = photo ? await upload(photo.blob) : null;
      onDone(await api<List>(`/lists/${list.id}/items`, { body: { own: { kind, title, creator, upload_key: up?.key, suggest } } }));
    } catch (e) { toast(errText(e)); setBusy(false); }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-5 pt-1">
        <button onClick={onBack} className="h-11 text-[15px] text-mute">Back</button>
        <h2 className="text-[16px] font-bold">Add your own</h2>
        <span className="w-10" />
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo" onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ''; }} />
      <div className="noscroll flex-1 overflow-y-auto">
        {file ? (
          <div className="mt-2"><Crop file={file} aspects={COVER_ASPECTS} initial={initial} onCancel={() => setFile(null)}
            onDone={b => { setPhoto({ blob: b, url: URL.createObjectURL(b) }); setFile(null); }} /></div>
        ) : (
          <div className="flex flex-col gap-3 px-5 pt-3">
            <button onClick={() => fileRef.current?.click()} className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-2xl border-[1.5px] border-dashed border-[#5a5668] bg-ink-3">
              {photo ? <><img src={photo.url} alt="Your photo" className="h-full object-contain" /><span className="absolute bottom-2 right-2 rounded-full bg-ink/80 px-3 py-1.5 text-[12px] font-semibold">Change photo</span></>
                : <span className="flex flex-col items-center gap-2 text-mute"><Ic.Image /><span className="text-[14px] font-semibold text-paper">Choose a photo</span><span className="text-[12px]">From your camera roll. You'll crop it next.</span></span>}
            </button>
            <label className="flex flex-col gap-1.5"><span className="text-[12px] font-semibold text-mute">Title</span>
              <input className="field" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="Sunday at Tarkwa Bay" /></label>
            <label className="flex flex-col gap-1.5"><span className="text-[12px] font-semibold text-mute">Second line</span>
              <input className="field" value={creator} onChange={e => setCreator(e.target.value)} maxLength={80} placeholder="Artist, author, place…" /></label>
            <div role="radiogroup" aria-label="Kind of item" className="flex flex-wrap gap-1.5">
              {TABS.map(t => (
                <button key={t} role="radio" aria-checked={t === kind} onClick={() => setKind(t)}
                  className={`h-9 rounded-full border px-3.5 text-[13px] font-semibold ${t === kind ? 'border-paper bg-paper text-ink' : 'border-line-2'}`}>{KIND_LABEL[t]}</button>
              ))}
            </div>
            <div className="flex items-center gap-3 rounded-[14px] border border-[#23202e] bg-ink px-3.5 py-3">
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="text-[14px] font-semibold">Suggest for the catalog</span>
                <span className="text-[12px] text-mute">Once checked, others can add it too. Your photo stays yours.</span>
              </span>
              <Switch on={suggest} onChange={setSuggest} label="Suggest for the catalog" />
            </div>
          </div>
        )}
      </div>
      {!file && (
        <div className="px-5 pb-6 pt-3">
          <button onClick={save} disabled={busy || !title.trim()} className="h-14 w-full rounded-[18px] bg-paper text-[16px] font-bold text-ink disabled:opacity-40">{busy ? 'Adding…' : `Add to #${list.items.length + 1}`}</button>
        </div>
      )}
    </div>
  );
}

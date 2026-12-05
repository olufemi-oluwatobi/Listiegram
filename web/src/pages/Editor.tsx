import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FORMS, defaultStyle, fillYear, formById, KIND_LABEL, titleFor } from '../../../shared/forms';
import type { List, ListItem } from '../../../shared/types';
import { Card } from '../components/Card';
import { CatalogSheet, Thumb } from '../components/CatalogSheet';
import { COVER_ASPECTS, Crop } from '../components/Crop';
import { Player } from '../components/Player';
import { api, errText, upload } from '../lib/api';
import { listCard } from '../lib/card';
import { useSession } from '../lib/session';
import { slidesFor } from '../render/draw';
import { Ic, Sheet, Spinner } from '../ui';

export function useList(id: string | undefined) {
  const [list, setList] = useState<List | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (id) api<List>(`/lists/${id}`).then(setList).catch(e => setErr(errText(e, 'List not found'))); }, [id]);
  return { list, setList, err };
}

/** Saves fields after a short pause in typing. */
function useDebounced<T>(fn: (v: T) => void, ms = 600) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  return useCallback((v: T) => { clearTimeout(t.current); t.current = setTimeout(() => fn(v), ms); }, [fn, ms]);
}

export default function Editor() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useSession();
  const { list, setList, err } = useList(id);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [sheet, setSheet] = useState<'catalog' | 'own' | null>(null);
  const [editing, setEditing] = useState<ListItem | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [pickTemplate, setPickTemplate] = useState(false);
  const [order, setOrder] = useState<ListItem[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const rows = useRef<HTMLOListElement>(null);
  const dragState = useRef<{ id: string; from: number; y0: number; h: number } | null>(null);
  const [dy, setDy] = useState(0);

  useEffect(() => { if (list) { setTitle(t => t || list.title); setSubtitle(s => s || list.subtitle); setOrder(list.items); } }, [list]);
  const patch = useCallback(async (b: { title?: string; subtitle?: string }) => {
    if (!id) return;
    setSaving('saving');
    try { setList(await api<List>(`/lists/${id}`, { method: 'PATCH', body: b })); setSaving('saved'); }
    catch (e) { toast(errText(e)); setSaving('idle'); }
  }, [id, setList, toast]);
  const saveTitle = useDebounced(patch);

  const data = useMemo(() => (list ? listCard({ ...list, title: title || list.title, subtitle, items: order }) : null), [list, title, subtitle, order]);
  if (err) return <div className="p-8 text-center text-mute">{err}. <Link to="/" className="underline">Back home</Link></div>;
  if (!list || !data) return <Spinner />;
  const form = formById(list.form_id);
  const max = Math.min(12, form.max);
  const slides = slidesFor(data);

  const move = async (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = order.slice();
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x!);
    setOrder(next);
    try { setList(await api<List>(`/lists/${list.id}/order`, { method: 'PUT', body: { ids: next.map(i => i.id) } })); }
    catch (e) { toast(errText(e)); setOrder(list.items); }
  };

  // drag by the grip: the row follows the finger, the others make room
  const onGripDown = (e: React.PointerEvent, it: ListItem, idx: number) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const row = (e.target as HTMLElement).closest('li')!;
    dragState.current = { id: it.id, from: idx, y0: e.clientY, h: row.getBoundingClientRect().height + 8 };
    setDragId(it.id); setDy(0);
  };
  const onGripMove = (e: React.PointerEvent) => { const d = dragState.current; if (d) setDy(e.clientY - d.y0); };
  const onGripUp = () => {
    const d = dragState.current; if (!d) return;
    const to = Math.max(0, Math.min(order.length - 1, d.from + Math.round(dy / d.h)));
    dragState.current = null; setDragId(null); setDy(0);
    void move(d.from, to);
  };
  const dragTo = dragState.current ? Math.max(0, Math.min(order.length - 1, dragState.current.from + Math.round(dy / dragState.current.h))) : -1;
  const shiftFor = (idx: number) => {
    const d = dragState.current; if (!d || idx === d.from) return 0;
    if (d.from < dragTo && idx > d.from && idx <= dragTo) return -d.h;
    if (d.from > dragTo && idx < d.from && idx >= dragTo) return d.h;
    return 0;
  };

  return (
    <div className="relative min-h-dvh pb-[120px]">
      <header className="sticky top-0 z-20 flex h-[62px] items-center gap-2 bg-ink/90 px-5 backdrop-blur">
        <button onClick={() => nav('/')} aria-label="Back home" className="-ml-3 grid h-11 w-11 place-items-center"><Ic.Back /></button>
        <span className="flex items-center gap-1.5 text-[12px] text-mute">
          <span className={`h-1.5 w-1.5 rounded-full ${list.status === 'published' ? 'bg-sky' : 'bg-lime'}`} />
          {saving === 'saving' ? 'Saving…' : list.status === 'published' ? 'Shared · changes go live' : list.owner.handle ? 'Draft saved' : 'Draft saved · sign up when you export'}
        </span>
        <button onClick={() => setPlaying(0)} className="ml-auto flex h-9 items-center gap-1.5 rounded-full border border-line-2 px-3.5 text-[13px] font-semibold"><Ic.Play /> Play</button>
      </header>

      <div className="px-5 pt-1.5">
        <label className="block">
          <span className="text-[11px] font-bold tracking-[1.5px] text-mute">BIG WORDS</span>
          <input value={title} maxLength={40} onChange={e => { setTitle(e.target.value); saveTitle({ title: e.target.value, subtitle }); }}
            className="mt-0.5 block w-full border-b border-dashed border-line-2 bg-transparent pb-1 font-display text-[34px] uppercase leading-tight outline-none focus:border-paper" />
        </label>
        <label className="mt-2 block">
          <span className="sr-only">Small words</span>
          <input value={subtitle} maxLength={60} placeholder="small words under it" onChange={e => { setSubtitle(e.target.value); saveTitle({ title, subtitle: e.target.value }); }}
            className="block w-full border-b border-dashed border-line-2 bg-transparent pb-1 font-serif text-[26px] italic outline-none placeholder:text-dim focus:border-paper" />
        </label>
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <span className="text-[13px] text-mute">{list.owner.handle ? `by @${list.owner.handle}` : 'by you'}</span>
          <button onClick={() => setPickTemplate(true)} className="flex h-9 items-center gap-1.5 rounded-full border border-line-2 px-3 text-[13px] font-semibold">
            <span className="text-mute">Template</span> {form.name} <Ic.Down />
          </button>
        </div>

        <div className="noscroll -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1.5 pt-1">
          {slides.map((s, k) => (
            <button key={k} onClick={() => setPlaying(k)} aria-label={`Play from slide ${k + 1}`} className="w-[56px] flex-none overflow-hidden rounded-[10px] border-2 border-transparent hover:border-paper">
              <Card data={data} slide={s} />
            </button>
          ))}
        </div>

        <div className="mb-2.5 mt-4 flex items-center justify-between">
          <h2 className="text-[15px] font-bold">Items <span className="font-medium text-mute">· {order.length} of {max}</span></h2>
          <button onClick={() => setSheet('catalog')} disabled={order.length >= max} className="flex h-9 items-center gap-1.5 rounded-full bg-ink-3 px-3 text-[13px] font-semibold disabled:opacity-40"><Ic.Plus s={14} /> Add item</button>
        </div>

        {order.length === 0 ? (
          <button onClick={() => setSheet('catalog')} className="flex w-full flex-col items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-line-2 px-6 py-10 text-center">
            <span className="foil grid h-12 w-12 place-items-center rounded-2xl text-ink"><Ic.Plus s={22} /></span>
            <span className="font-serif text-[24px] italic">Add your first pick</span>
            <span className="text-[13px] text-mute">Search {KIND_LABEL[form.kind].toLowerCase()}s, or add your own photo.</span>
          </button>
        ) : (
          <ol ref={rows} className="flex flex-col gap-2">
            {order.map((it, idx) => (
              <li key={it.id} className={`flex items-center gap-2.5 rounded-2xl border bg-ink-2 py-2 pl-1 pr-1.5 ${dragId === it.id ? 'z-10 border-mute shadow-pop' : 'border-[#23202e] transition-transform'}`}
                style={{ transform: `translateY(${dragId === it.id ? dy : shiftFor(idx)}px)` }}>
                <button aria-label={`Drag ${it.title}`} className="grid h-11 w-7 flex-none cursor-grab touch-none place-items-center text-[#5a5668] active:cursor-grabbing"
                  onPointerDown={e => onGripDown(e, it, idx)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}><Ic.Grip /></button>
                <span className="w-7 text-center font-display text-[24px]">{idx + 1}</span>
                <button onClick={() => setEditing(it)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                  <Thumb image={it.image} title={it.title} kind={it.kind} size={50} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold">{it.title}</span>
                    {it.creator && <span className="truncate text-[12px] text-mute">{it.creator}</span>}
                    <span className={`truncate text-[11px] ${it.note ? 'text-butter' : 'text-dim'}`}>{it.note ?? 'Add a note'}</span>
                  </span>
                </button>
                <span className="flex flex-col">
                  <button aria-label={`Move ${it.title} up`} disabled={idx === 0} onClick={() => move(idx, idx - 1)} className="grid h-[30px] w-10 place-items-center disabled:opacity-25"><Ic.Up /></button>
                  <button aria-label={`Move ${it.title} down`} disabled={idx === order.length - 1} onClick={() => move(idx, idx + 1)} className="grid h-[30px] w-10 place-items-center disabled:opacity-25"><Ic.Down /></button>
                </span>
              </li>
            ))}
          </ol>
        )}
        {order.length > 1 && <p className="mt-3 text-center text-[12px] text-mute">Drag the dots to reorder · tap an item to edit its note or photo</p>}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[480px] gap-2.5 bg-gradient-to-t from-ink from-70% to-transparent px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3.5">
        <Link to={`/edit/${list.id}/style`} className="flex h-14 flex-1 items-center justify-center gap-2 rounded-[18px] border border-line-2 bg-ink-2 text-[15px] font-bold"><Ic.Sliders /> Style</Link>
        <Link to={`/edit/${list.id}/share`} aria-disabled={!order.length} onClick={e => { if (!order.length) { e.preventDefault(); toast('Add at least one item first'); } }}
          className="foil flex h-14 flex-[1.4] items-center justify-center gap-2 rounded-[18px] text-[15px] font-bold text-ink">Share it <Ic.Arrow /></Link>
      </div>

      <CatalogSheet list={list} open={sheet !== null} startOwn={sheet === 'own'} onClose={() => setSheet(null)} onChange={l => { setList(l); setOrder(l.items); }} />
      {pickTemplate && <TemplateSheet list={list} onClose={() => setPickTemplate(false)} onChange={l => { setList(l); setOrder(l.items); setTitle(l.title); setSubtitle(l.subtitle); }} />}
      {editing && <ItemSheet list={list} item={editing} onClose={() => setEditing(null)} onChange={l => { setList(l); setOrder(l.items); }} />}
      {playing !== null && (
        <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3">
          <div className="w-full max-w-[420px]">
            <Player data={data} start={playing} top={<div className="flex justify-end"><button onClick={() => setPlaying(null)} aria-label="Close preview" className="relative z-10 grid h-10 w-10 place-items-center rounded-full bg-black/50"><Ic.X /></button></div>} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Switch the list to another template: each one is previewed with this list's own picks. */
function TemplateSheet({ list, onClose, onChange }: { list: List; onClose: () => void; onChange: (l: List) => void }) {
  const { toast } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const n = list.items.length;
  const options = useMemo(() => FORMS.map(f => ({
    f, fits: n <= f.max,
    d: listCard({ ...list, form_id: f.id, title: titleFor(f, n), subtitle: fillYear(f.subtitle), style: { ...defaultStyle(f), shine: list.style.shine } }),
  })), [list, n]);
  const choose = async (id: string) => {
    if (id === list.form_id) { onClose(); return; }
    setBusy(id);
    try { onChange(await api<List>(`/lists/${list.id}`, { method: 'PATCH', body: { form_id: id } })); onClose(); }
    catch (e) { toast(errText(e)); setBusy(null); }
  };
  return (
    <Sheet open onClose={onClose} label="Choose a template" tall>
      <div className="flex items-center justify-between px-5 pt-2">
        <h2 className="font-display text-[26px] uppercase">Template</h2>
        <button onClick={onClose} className="h-11 text-[15px] font-semibold text-butter">Done</button>
      </div>
      <p className="px-5 text-[13px] text-mute">Same picks, new look. Your words stay if you changed them.</p>
      <div className="noscroll grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto px-5 pb-8 pt-4">
        {options.map(({ f, d, fits }) => (
          <button key={f.id} onClick={() => choose(f.id)} disabled={!fits || !!busy} aria-pressed={f.id === list.form_id}
            className="flex flex-col gap-1.5 text-left disabled:opacity-35">
            <span className={`block overflow-hidden rounded-xl border-2 ${f.id === list.form_id ? 'border-paper' : 'border-transparent'}`}><Card data={d} slide={{ type: 'intro' }} /></span>
            <span className="text-[12px] font-semibold leading-tight">{busy === f.id ? 'Switching…' : f.name}</span>
            <span className="text-[10px] text-mute">{fits ? `${f.category} · up to ${f.max}` : `Holds ${f.max}`}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function ItemSheet({ list, item, onClose, onChange }: { list: List; item: ListItem; onClose: () => void; onChange: (l: List) => void }) {
  const { toast } = useSession();
  const [title, setTitle] = useState(item.title);
  const [creator, setCreator] = useState(item.creator ?? '');
  const [note, setNote] = useState(item.note ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const run = async (fn: () => Promise<List>, close = true) => {
    setBusy(true);
    try { onChange(await fn()); if (close) onClose(); } catch (e) { toast(errText(e)); } finally { setBusy(false); }
  };
  const save = () => run(() => api<List>(`/lists/${list.id}/items/${item.id}`, { method: 'PATCH', body: { title, creator, note } }));
  const remove = () => run(() => api<List>(`/lists/${list.id}/items/${item.id}`, { method: 'DELETE' }));
  const photo = (b: Blob) => run(async () => { const up = await upload(b); return api<List>(`/lists/${list.id}/items/${item.id}`, { method: 'PATCH', body: { upload_key: up.key } }); });

  return (
    <Sheet open onClose={onClose} label={`Edit ${item.title}`}>
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a photo" onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ''; }} />
      {file ? (
        <div className="pb-5 pt-2"><Crop file={file} aspects={COVER_ASPECTS} onCancel={() => setFile(null)} onDone={b => { setFile(null); void photo(b); }} /></div>
      ) : (
        <div className="noscroll flex flex-col gap-3 overflow-y-auto px-5 pb-6 pt-2">
          <div className="flex items-center gap-3">
            <Thumb image={item.image} title={item.title} kind={item.kind} size={64} />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold tracking-[1.5px] text-mute">#{item.position + 1} · {KIND_LABEL[item.kind].toUpperCase()}</p>
              <button onClick={() => fileRef.current?.click()} disabled={busy} className="mt-1.5 flex h-9 items-center gap-1.5 rounded-full border border-line-2 px-3 text-[13px] font-semibold"><Ic.Camera /> {item.image ? 'Replace photo' : 'Add a photo'}</button>
            </div>
          </div>
          <label className="flex flex-col gap-1.5"><span className="text-[12px] font-semibold text-mute">Title</span><input className="field" value={title} maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5"><span className="text-[12px] font-semibold text-mute">Second line</span><input className="field" value={creator} maxLength={80} onChange={e => setCreator(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5">
            <span className="flex justify-between text-[12px] font-semibold text-mute"><span>Your note</span><span>{note.length}/140</span></span>
            <textarea value={note} maxLength={140} rows={3} onChange={e => setNote(e.target.value)} placeholder="Why it's on the list"
              className="rounded-xl border border-line-2 bg-ink px-4 py-3 text-[15px] outline-none placeholder:text-dim focus:border-paper" />
          </label>
          <div className="mt-1 flex gap-2">
            <button onClick={remove} disabled={busy} aria-label="Remove from list" className="grid h-14 w-14 flex-none place-items-center rounded-[18px] border border-line-2 text-bad"><Ic.Trash /></button>
            <button onClick={save} disabled={busy || !title.trim()} className="h-14 flex-1 rounded-[18px] bg-paper text-[16px] font-bold text-ink disabled:opacity-40">{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

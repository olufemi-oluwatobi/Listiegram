import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LAYOUTS, SKINS, TYPES, type Style } from '../../../shared/forms';
import type { List } from '../../../shared/types';
import { Card } from '../components/Card';
import { api, errText } from '../lib/api';
import { listCard } from '../lib/card';
import { useSession } from '../lib/session';
import { slidesFor } from '../render/draw';
import { Ic, Spinner, Switch, TopBar } from '../ui';
import { useList } from './Editor';

const SAMPLE: Record<string, string> = { poster: 'font-display uppercase text-[24px]', editorial: 'font-serif italic text-[28px]', mono: 'font-mono uppercase text-[19px] font-bold' };

export default function StylePage() {
  const { id } = useParams();
  const { toast } = useSession();
  const { list, setList, err } = useList(id);
  const [style, setStyle] = useState<Style | null>(null);
  const [slide, setSlide] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (list && !style) setStyle(list.style); }, [list, style]);

  const data = useMemo(() => (list && style ? listCard(list, style) : null), [list, style]);
  if (err) return <TopBar back="/" title={err} />;
  if (!list || !style || !data) return <Spinner />;
  const slides = slidesFor(data);
  const cur = Math.min(slide, slides.length - 1);

  const set = (p: Partial<Style>) => {
    const next = { ...style, ...p };
    setStyle(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api<List>(`/lists/${list.id}`, { method: 'PATCH', body: { style: next } }).then(setList).catch(e => toast(errText(e)));
    }, 350);
  };
  const chip = (on: boolean) => `rounded-[14px] border transition ${on ? 'border-paper bg-ink-3 text-paper' : 'border-line text-mute hover:text-paper'}`;

  return (
    <div className="flex h-dvh flex-col">
      <TopBar back={`/edit/${list.id}`} title="Style" right={<Link to={`/edit/${list.id}/share`} className="flex h-11 items-center text-[15px] font-semibold text-butter">Next</Link>} />
      <div className="flex flex-none items-center justify-center gap-3 pb-3.5 pt-1">
        <button onClick={() => setSlide((cur - 1 + slides.length) % slides.length)} aria-label="Previous slide" className="grid h-11 w-11 place-items-center rounded-full border border-line text-mute"><Ic.Back /></button>
        <div className="w-[min(200px,42vw)] overflow-hidden rounded-2xl shadow-pop"><Card data={data} slide={slides[cur]!} animate /></div>
        <button onClick={() => setSlide((cur + 1) % slides.length)} aria-label="Next slide" className="grid h-11 w-11 rotate-180 place-items-center rounded-full border border-line text-mute"><Ic.Back /></button>
      </div>
      <div className="noscroll flex flex-1 flex-col gap-5 overflow-y-auto rounded-t-[24px] border-t border-line bg-ink-2 px-5 pb-8 pt-4">
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-bold tracking-[1px] text-mute">SKIN</h2>
          <div role="radiogroup" aria-label="Skin" className="flex gap-2">
            {SKINS.map(s => (
              <button key={s.id} role="radio" aria-checked={s.id === style.skin} aria-label={s.name} onClick={() => set({ skin: s.id })}
                className={`h-12 flex-1 rounded-[14px] border-2 p-[3px] ${s.id === style.skin ? 'border-paper' : 'border-line'}`}>
                <span className="block h-full w-full rounded-[9px]" style={{ background: s.swatch }} />
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-[13px] text-mute">Shine
            <input type="range" min={0} max={100} value={style.shine} onChange={e => set({ shine: +e.target.value })} className="flex-1 accent-pink" />
          </label>
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-bold tracking-[1px] text-mute">TYPE</h2>
          <div role="radiogroup" aria-label="Type" className="grid grid-cols-3 gap-2">
            {TYPES.map(t => (
              <button key={t.id} role="radio" aria-checked={t.id === style.type} onClick={() => set({ type: t.id })} className={`flex h-[72px] flex-col items-center justify-center gap-0.5 ${chip(t.id === style.type)}`}>
                <span className={SAMPLE[t.id]}>Aa</span><span className="text-[11px] text-mute">{t.name}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-bold tracking-[1px] text-mute">LAYOUT</h2>
          <div role="radiogroup" aria-label="Layout" className="grid grid-cols-4 gap-2">
            {LAYOUTS.map(l => (
              <button key={l.id} role="radio" aria-checked={l.id === style.layout} onClick={() => set({ layout: l.id })} className={`h-11 text-[13px] font-semibold ${chip(l.id === style.layout)}`}>{l.name}</button>
            ))}
          </div>
        </section>
        <section className="flex flex-col">
          <h2 className="mb-1.5 text-[13px] font-bold tracking-[1px] text-mute">ON THE CARD</h2>
          {([['ranked', 'Count down, #1 last'], ['notes', 'Your notes under each item'], ['stamp', 'Your @handle stamp'], ['remix', 'Let people copy this list']] as const).map(([k, label]) => (
            <div key={k} className="flex min-h-12 items-center justify-between border-b border-[#23202e]">
              <span className="text-[14px]">{label}</span>
              <Switch on={style[k]} onChange={v => set({ [k]: v })} label={label} />
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

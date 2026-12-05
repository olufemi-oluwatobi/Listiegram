import { useEffect, useRef, useState, type ReactNode } from 'react';
import { slidesFor, type CardData } from '../render/draw';
import { Card } from './Card';

const DUR = 5;

/** The story player: tap right for next, left for back, hold to pause, arrow keys too. The summary stays up at the end. */
export function Player({ data, top, bottom, start = 0, onSlide, chrome = 0 }: { data: CardData; top?: ReactNode; bottom?: ReactNode; start?: number; onSlide?: (i: number) => void; chrome?: number }) {
  const slides = slidesFor(data);
  const [i, setI] = useState(Math.min(start, slides.length - 1));
  const [hold, setHold] = useState(false);
  const [paused, setPaused] = useState(false);
  const downAt = useRef(0);
  const last = i === slides.length - 1;
  const go = (n: number) => { const k = Math.max(0, Math.min(slides.length - 1, n)); setI(k); onSlide?.(k); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea')) return;
      if (e.key === 'ArrowRight') go(i + 1);
      else if (e.key === 'ArrowLeft') go(i - 1);
      else if (e.key === ' ') { e.preventDefault(); setPaused(p => !p); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => { if (i >= slides.length) setI(slides.length - 1); }, [slides.length]);   // eslint-disable-line react-hooks/exhaustive-deps

  const stopped = hold || paused;
  return (
    <div className="relative mx-auto w-full overflow-hidden rounded-[22px] bg-black shadow-pop" style={{ aspectRatio: '9 / 16', width: `min(100%, calc((100dvh - ${chrome + 24}px) * 9 / 16))` }}>
      <Card data={data} slide={slides[i]!} animate paused={stopped} className="absolute inset-0 h-full" label={`Slide ${i + 1} of ${slides.length}`} />
      <div className="absolute inset-x-3 top-2.5 flex gap-1" aria-hidden="true">
        {slides.map((_, k) => (
          <span key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
            {k < i && <span className="block h-full w-full bg-white" />}
            {k === i && (
              <span key={i} className="block h-full bg-white" onAnimationEnd={() => !last && go(i + 1)}
                style={last ? { width: '100%' } : { animation: `lg-bar ${DUR}s linear forwards`, animationPlayState: stopped ? 'paused' : 'running' }} />
            )}
          </span>
        ))}
      </div>
      <style>{'@keyframes lg-bar{from{width:0}to{width:100%}}'}</style>
      <div className="absolute inset-0 flex"
        onPointerDown={() => { downAt.current = Date.now(); setTimeout(() => { if (downAt.current && Date.now() - downAt.current >= 240) setHold(true); }, 250); }}
        onPointerUp={() => { downAt.current = 0; setHold(false); }} onPointerLeave={() => { downAt.current = 0; setHold(false); }}>
        <button aria-label="Previous slide" className="h-full w-1/3 cursor-w-resize" onClick={() => !hold && go(i - 1)} />
        <button aria-label="Next slide" className="h-full w-2/3 cursor-e-resize" onClick={() => !hold && go(i + 1)} />
      </div>
      {top && <div className="absolute inset-x-0 top-5 px-3">{top}</div>}
      {bottom && <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-10">{bottom}</div>}
      <button onClick={() => setPaused(p => !p)} aria-label={paused ? 'Play' : 'Pause'} className="sr-only focus:not-sr-only focus:absolute focus:right-3 focus:top-8 focus:rounded-full focus:bg-black/60 focus:px-3 focus:py-2">{paused ? 'Play' : 'Pause'}</button>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { SIZES, type FormatId } from '../../../shared/forms';
import { drawSlide, loadFonts, loadImages, type CardData, type Images, type Slide } from '../render/draw';

/**
 * A live card: the same renderer as the exports, drawn at the element's size.
 * animate: the foil and sheen move, and the slide plays its entrance each time `slide` changes.
 */
export function Card({ data, slide, format = 'story', animate = false, paused = false, className = '', label }: {
  data: CardData; slide: Slide; format?: FormatId; animate?: boolean; paused?: boolean; className?: string; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [imgs, setImgs] = useState<Images | null>(null);
  const [ready, setReady] = useState(false);
  const [W, H] = SIZES[format];
  const key = data.items.map(i => i.image ?? '').join('|');
  const drawKey = JSON.stringify(data) + JSON.stringify(slide);

  useEffect(() => { let on = true; void loadFonts().then(() => on && setReady(true)); return () => { on = false; }; }, []);
  useEffect(() => { let on = true; void loadImages(data.items.map(i => i.image)).then(m => on && setImgs(m)); return () => { on = false; }; }, [key]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !ready || !imgs) return;
    let raf = 0, stop = false;
    const start = performance.now();
    const paint = (now: number) => {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(r.width * dpr), ph = Math.round((r.width * H / W) * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      const ctx = cv.getContext('2d')!;
      ctx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
      const u = animate ? (now - start) / 1000 : Infinity;
      drawSlide(ctx, W, H, data, slide, imgs, { u, t: animate ? now / 1000 : 2.2, pxW: pw, pxH: ph });
    };
    const loop = (now: number) => { if (stop) return; paint(now); raf = requestAnimationFrame(loop); };
    if (animate && !paused) raf = requestAnimationFrame(loop);
    else paint(animate ? start + 60_000 : performance.now());
    const ro = new ResizeObserver(() => { if (!animate || paused) paint(start + 60_000); });
    ro.observe(cv);
    return () => { stop = true; cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ready, imgs, drawKey, format, animate, paused]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <canvas ref={ref} role="img" aria-label={label ?? `${data.title} ${data.subtitle}`}
      className={`block w-full ${className}`} style={{ aspectRatio: `${W} / ${H}` }} />
  );
}

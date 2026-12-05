import { useEffect, useRef, useState } from 'react';
import { Seg } from '../ui';

export interface Aspect { id: string; label: string; w: number; h: number }
export const COVER_ASPECTS: Aspect[] = [
  { id: 'cover', label: 'Cover', w: 2, h: 3 }, { id: 'album', label: 'Square', w: 1, h: 1 }, { id: 'photo', label: 'Photo', w: 4, h: 5 }, { id: 'wide', label: 'Wide', w: 16, h: 9 },
];

/**
 * Pan (drag) and zoom (slider, pinch or wheel) a photo inside a frame, then hand back the crop as a JPEG.
 * The crop is made here, in the browser, so the upload is small and already the right shape.
 */
export function Crop({ file, aspects, initial, onDone, onCancel, maxSide = 1600 }: {
  file: File; aspects: Aspect[]; initial?: string; onDone: (b: Blob, aspect: Aspect) => void; onCancel: () => void; maxSide?: number;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [aid, setAid] = useState(initial ?? aspects[0]!.id);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });   // image centre offset from frame centre, in stage px
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 350, h: 300 });
  const aspect = aspects.find(a => a.id === aid) ?? aspects[0]!;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => setImg(im);
    im.onerror = () => setErr('That photo could not be opened. Try a JPEG or PNG');
    im.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the frame: as large as fits the stage, keeping the aspect
  const pad = 24;
  let fw = box.w - pad * 2, fh = fw * aspect.h / aspect.w;
  if (fh > box.h - pad * 2) { fh = box.h - pad * 2; fw = fh * aspect.w / aspect.h; }
  // the image is scaled to cover the frame at zoom 1
  const base = img ? Math.max(fw / img.naturalWidth, fh / img.naturalHeight) : 1;
  const s = base * zoom;
  const iw = (img?.naturalWidth ?? 0) * s, ih = (img?.naturalHeight ?? 0) * s;
  // keeps the frame covered: the image can move at most its overhang either way
  const clamp = (o: { x: number; y: number }) => {
    if (!img) return { x: 0, y: 0 };
    const mx = Math.max(0, (iw - fw) / 2), my = Math.max(0, (ih - fh) / 2);
    return { x: Math.max(-mx, Math.min(mx, o.x)), y: Math.max(-my, Math.min(my, o.y)) };
  };
  useEffect(() => { setOff(o => clamp(o)); }, [zoom, aid, box.w, box.h, img]);   // eslint-disable-line react-hooks/exhaustive-deps

  const drag = useRef<{ x: number; y: number; ox: number; oy: number; pts: Map<number, { x: number; y: number }>; dist: number; z: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const d = drag.current ?? { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y, pts: new Map(), dist: 0, z: zoom };
    d.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pts.size === 2) { const [a, b] = [...d.pts.values()]; d.dist = Math.hypot(a!.x - b!.x, a!.y - b!.y); d.z = zoom; }
    drag.current = d;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !d.pts.has(e.pointerId)) return;
    d.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d.pts.size === 2) { const [a, b] = [...d.pts.values()]; setZoom(Math.max(1, Math.min(4, d.z * Math.hypot(a!.x - b!.x, a!.y - b!.y) / (d.dist || 1)))); return; }
    setOff(clamp({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }));
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    d.pts.delete(e.pointerId);
    drag.current = d.pts.size ? { ...d, x: e.clientX, y: e.clientY, ox: off.x, oy: off.y } : null;
  };

  const done = () => {
    if (!img) return;
    // the frame's rectangle in the image's own pixels
    const sx = (img.naturalWidth - fw / s) / 2 - off.x / s, sy = (img.naturalHeight - fh / s) / 2 - off.y / s;
    const sw = fw / s, sh = fh / s;
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    const cv = document.createElement('canvas');
    cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    const ctx = cv.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    cv.toBlob(b => b && onDone(b, aspect), 'image/jpeg', 0.9);
  };

  return (
    <div className="flex flex-col">
      <div ref={stage} className="relative h-[300px] touch-none select-none overflow-hidden bg-black"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={e => setZoom(z => Math.max(1, Math.min(4, z * (e.deltaY < 0 ? 1.06 : 0.94))))}>
        {err && <p className="absolute inset-0 grid place-items-center p-6 text-center text-bad">{err}</p>}
        {img && (
          <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none"
            style={{ width: iw, height: ih, left: box.w / 2 - iw / 2 + off.x, top: box.h / 2 - ih / 2 + off.y }} />
        )}
        <div className="pointer-events-none absolute" style={{ width: fw, height: fh, left: (box.w - fw) / 2, top: (box.h - fh) / 2, boxShadow: '0 0 0 999px rgba(7,6,12,.62)', outline: '1.5px solid #f4f1ea' }}>
          {[33.33, 66.66].map(p => <span key={'v' + p} className="absolute inset-y-0 w-px bg-white/40" style={{ left: `${p}%` }} />)}
          {[33.33, 66.66].map(p => <span key={'h' + p} className="absolute inset-x-0 h-px bg-white/40" style={{ top: `${p}%` }} />)}
          {['-left-[3px] -top-[3px] border-l-4 border-t-4', '-right-[3px] -top-[3px] border-r-4 border-t-4', '-left-[3px] -bottom-[3px] border-b-4 border-l-4', '-right-[3px] -bottom-[3px] border-b-4 border-r-4']
            .map(c => <span key={c} className={`absolute h-[18px] w-[18px] border-paper ${c}`} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3 px-5 pt-3">
        {aspects.length > 1 && <Seg label="Crop shape" value={aid} onChange={setAid} options={aspects.map(a => ({ id: a.id, label: a.label }))} />}
        <label className="flex items-center gap-3 text-[13px] text-mute">Zoom
          <input type="range" min={100} max={400} value={Math.round(zoom * 100)} onChange={e => setZoom(+e.target.value / 100)} className="flex-1 accent-butter" />
        </label>
        <div className="flex gap-2">
          <button onClick={onCancel} className="h-12 flex-1 rounded-2xl border border-line-2 font-semibold">Cancel</button>
          <button onClick={done} disabled={!img} className="h-12 flex-[2] rounded-2xl bg-paper font-bold text-ink disabled:opacity-40">Use this crop</button>
        </div>
      </div>
    </div>
  );
}

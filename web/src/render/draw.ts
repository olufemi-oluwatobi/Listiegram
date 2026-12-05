// Draws a list's slides on a 2D canvas. The same code paints the live card, the PNG exports and every video frame,
// so what people see in the app is exactly what they post.
import { skinById, type ItemKind, type Style } from '../../../shared/forms';
import { foilFallback, foilFrame } from './foil';

export interface CardItem { title: string; creator: string | null; note: string | null; image: string | null; kind: ItemKind; seed?: string }
export interface CardData { title: string; subtitle: string; handle: string | null; category: string; style: Style; items: CardItem[] }
export type Slide = { type: 'intro' } | { type: 'item'; i: number } | { type: 'summary' };
export type Images = Map<string, HTMLImageElement>;

/** Slide order: the intro, the items (counting down when ranked), the summary. */
export function slidesFor(d: CardData): Slide[] {
  const n = d.items.length;
  const order = d.style.ranked ? [...Array(n).keys()].reverse() : [...Array(n).keys()];
  return [{ type: 'intro' }, ...order.map(i => ({ type: 'item' as const, i })), { type: 'summary' }];
}

// ---------- small helpers ----------

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
/** Entrance progress of an element that starts `delay` seconds into its slide. u = Infinity means a still. */
const enter = (u: number, delay: number, dur = 0.6) => (u === Infinity ? 1 : ease((u - delay) / dur));

const PALETTE = ['#2d1b3d', '#1b3a35', '#3d2a14', '#14223d', '#3a1420', '#24203a'];
const ACCENT = ['#ff9ad5', '#c9ff9e', '#ffd59a', '#8fe9ff', '#b9a4ff', '#ff9ad5'];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Width ÷ height of a cover, by what it is. */
export const coverAspect = (k: ItemKind) => (k === 'music' ? 1 : k === 'book' || k === 'film' ? 2 / 3 : 4 / 5);

interface Fonts { display: (px: number) => string; title: (px: number) => string; upper: boolean; titleUpper: boolean }
function fonts(style: Style): Fonts {
  if (style.type === 'mono') return { display: px => `700 ${px}px "Space Mono", monospace`, title: px => `700 ${px}px "Space Mono", monospace`, upper: true, titleUpper: false };
  if (style.type === 'editorial') return { display: px => `italic 400 ${px}px "Instrument Serif", serif`, title: px => `italic 400 ${px}px "Instrument Serif", serif`, upper: false, titleUpper: false };
  return { display: px => `400 ${px}px Anton, sans-serif`, title: px => `italic 400 ${px}px "Instrument Serif", serif`, upper: true, titleUpper: false };
}
const sans = (px: number, w = 600) => `${w} ${px}px "Inter Tight", system-ui, sans-serif`;
const serif = (px: number) => `italic 400 ${px}px "Instrument Serif", serif`;

function spacing(ctx: CanvasRenderingContext2D, px: number) { if ('letterSpacing' in ctx) (ctx as any).letterSpacing = `${px}px`; }

/** Breaks text into lines that fit maxW (long words are broken too). */
export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(tryLine).width <= maxW) { cur = tryLine; continue; }
    if (cur) lines.push(cur);
    if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
    let part = '';
    for (const ch of w) { if (ctx.measureText(part + ch).width > maxW && part) { lines.push(part); part = ch; } else part += ch; }
    cur = part;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** The biggest size (≤ max) at which text fits in maxLines lines of maxW; past min it is cut with an ellipsis. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, maxLines: number, max: number, min: number) {
  const words = text.split(/\s+/).filter(Boolean);
  for (let px = max; px >= min; px -= Math.max(1, Math.round(px * 0.06))) {
    ctx.font = font(px);
    // a size only fits when no word has to be broken in the middle
    if (words.some(w => ctx.measureText(w).width > maxW)) continue;
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= maxLines) return { px, lines };
  }
  ctx.font = font(min);
  let lines = wrap(ctx, text, maxW);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1]!;
    while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last.trimEnd() + '…';
  }
  return { px: min, lines };
}

function lines(ctx: CanvasRenderingContext2D, ls: string[], x: number, y: number, lh: number, align: CanvasTextAlign = 'left') {
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A cover: the image cropped to fill, or a made-up cover with the title on it. */
function cover(ctx: CanvasRenderingContext2D, it: CardItem, imgs: Images, x: number, y: number, w: number, h: number, r: number, S: number, shadow = true) {
  ctx.save();
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.38)'; ctx.shadowBlur = 40 * S; ctx.shadowOffsetY = 18 * S; }
  rr(ctx, x, y, w, h, r);
  const k = hash(it.seed ?? it.title + (it.creator ?? ''));
  ctx.fillStyle = PALETTE[k % PALETTE.length]!;
  ctx.fill();
  ctx.restore();
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  const img = it.image ? imgs.get(it.image) : undefined;
  if (img && img.naturalWidth) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = ACCENT[(k >> 3) % ACCENT.length]!;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(x + w * (0.3 + ((k >> 5) % 40) / 100), y + h * 0.72, w * 0.75, h * 0.24, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f4f1ea';
    const f = fit(ctx, it.title.toUpperCase(), px => `400 ${px}px Anton, sans-serif`, w * 0.84, 3, w * 0.2, w * 0.08);
    lines(ctx, f.lines, x + w * 0.08, y + w * 0.08 + f.px * 0.9, f.px * 0.98);
    if (it.creator && w > 90 * S) {
      ctx.font = sans(Math.max(8, w * 0.055), 700);
      spacing(ctx, w * 0.006);
      ctx.fillText(it.creator.toUpperCase().slice(0, 28), x + w * 0.08, y + h - w * 0.08);
      spacing(ctx, 0);
    }
  }
  // a faint edge, like printed card stock
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 2 * S;
  rr(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

// ---------- the background ----------

export function background(ctx: CanvasRenderingContext2D, W: number, H: number, style: Style, t: number, pxW: number, pxH: number) {
  const skin = skinById(style.skin);
  if (skin.foil) {
    const mode = skin.id === 'chrome' ? 1 : 0;
    const f = foilFrame(pxW, pxH, t, mode);
    if (f) ctx.drawImage(f, 0, 0, W, H); else foilFallback(ctx, W, H, t, mode);
  } else {
    ctx.fillStyle = skin.swatch;
    ctx.fillRect(0, 0, W, H);
    if (skin.id === 'riso') {   // riso dots
      ctx.fillStyle = 'rgba(27,42,143,.07)';
      const d = W / 90;
      for (let y = 0; y < H; y += d * 2) for (let x = (y / (d * 2)) % 2 ? d : 0; x < W; x += d * 2) { ctx.beginPath(); ctx.arc(x, y, d * 0.35, 0, 6.283); ctx.fill(); }
    }
  }
  // the sheen: a soft diagonal band of light that drifts across
  const k = style.shine / 100 * (skin.foil ? 0.55 : 0.28);
  if (k > 0) {
    const pos = ((t * 0.18) % 1.8) - 0.4;
    const g = ctx.createLinearGradient(W * (pos - 0.3), H * (pos - 0.3) * 0.6, W * (pos + 0.3), H * (pos + 0.3) * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${k})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------- the slides ----------

interface Ctx2 { ctx: CanvasRenderingContext2D; W: number; H: number; S: number; pad: number; d: CardData; imgs: Images; u: number; f: Fonts; ink: string; soft: string }

function header(c: Ctx2, right: string) {
  const { ctx, W, S, pad, ink, u } = c;
  ctx.save();
  ctx.globalAlpha = enter(u, 0);
  ctx.fillStyle = ink;
  ctx.font = serif(52 * S);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText('listiegram', pad, pad + 40 * S);
  ctx.font = sans(24 * S, 700);
  spacing(ctx, 3 * S);
  ctx.textAlign = 'right';
  ctx.fillText(right.toUpperCase(), W - pad, pad + 32 * S);
  spacing(ctx, 0);
  ctx.restore();
  return pad + 70 * S;
}

function footer(c: Ctx2, cta: boolean) {
  const { ctx, W, H, S, pad, ink, d, u } = c;
  if (!d.style.stamp && !(cta && d.style.remix)) return H - pad;
  ctx.save();
  ctx.globalAlpha = enter(u, 0.5);
  ctx.fillStyle = ink;
  ctx.textBaseline = 'alphabetic';
  const y = H - pad;
  if (d.style.stamp && d.handle) {
    ctx.font = sans(28 * S, 700);
    spacing(ctx, 3 * S);
    ctx.textAlign = 'left';
    ctx.fillText('@' + d.handle.toUpperCase(), pad, y);
    spacing(ctx, 0);
  }
  if (cta && d.style.remix) {
    ctx.font = sans(26 * S, 600);
    ctx.textAlign = 'right';
    ctx.fillText('copy this list ↗', W - pad, y);
  }
  ctx.restore();
  return y - 60 * S;
}

function intro(c: Ctx2) {
  const { ctx, W, H, S, pad, d, f, ink, soft, u } = c;
  let y = header(c, d.category) + 40 * S;
  // the big words
  const big = fit(ctx, f.upper ? d.title.toUpperCase() : d.title, f.display, W - pad * 2, 3, 330 * S, 110 * S);
  const lh = big.px * (f.upper ? 0.9 : 0.92);
  ctx.save();
  const a = enter(u, 0.1);
  ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 60 * S);
  ctx.fillStyle = ink;
  ctx.font = f.display(big.px);
  lines(ctx, big.lines, pad - big.px * 0.02, y + big.px * 0.82, lh);
  y += lh * big.lines.length + 10 * S;
  if (d.subtitle) {
    const sub = fit(ctx, d.subtitle, serif, W - pad * 2, 2, 120 * S, 60 * S);
    ctx.font = serif(sub.px);
    ctx.fillStyle = ink;
    lines(ctx, sub.lines, pad, y + sub.px * 0.8, sub.px * 0.95);
    y += sub.px * 0.95 * sub.lines.length + 20 * S;
  }
  ctx.restore();
  const bottom = footer(c, false);
  // a fan of covers
  const its = d.items.slice(0, 5);
  if (its.length) {
    const room = bottom - y - 40 * S;
    const asp = coverAspect(its[0]!.kind);
    let ch = Math.min(room * 0.9, 720 * S), cw = ch * asp;
    if (cw > W * 0.44) { cw = W * 0.44; ch = cw / asp; }
    const cx = W / 2, cy = y + room / 2 + 20 * S;
    const n = its.length, spread = Math.min(1, (n - 1) / 4);
    const order = [...its.keys()].reverse();   // #1 on top
    for (const i of order) {
      const k = n === 1 ? 0 : i / (n - 1) - 0.5;
      const ang = k * 0.5 * spread * (n > 1 ? 1 : 0);
      const ai = enter(u, 0.35 + (n - 1 - i) * 0.08, 0.7);
      ctx.save();
      ctx.globalAlpha = ai;
      ctx.translate(cx + k * W * 0.4 * spread, cy + Math.abs(k) * 70 * S + (1 - ai) * 120 * S);
      ctx.rotate(ang);
      cover(ctx, its[i]!, c.imgs, -cw / 2, -ch / 2, cw, ch, 14 * S, S);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = soft;
    ctx.font = sans(34 * S, 500);
    ctx.textAlign = 'left';
    ctx.fillText('Add your first pick', pad, y + 80 * S);
  }
  ctx.save();
  ctx.fillStyle = ink;
  ctx.globalAlpha = enter(u, 0.6);
  ctx.font = sans(30 * S, 600);
  ctx.textAlign = 'right';
  ctx.fillText(`${d.items.length} ${d.items.length === 1 ? 'pick' : 'picks'}`, W - pad, H - pad);
  ctx.restore();
}

function itemSlide(c: Ctx2, i: number) {
  const { ctx, W, H, S, pad, d, f, ink, soft, u } = c;
  const it = d.items[i]!;
  const label = d.style.ranked ? `#${i + 1}` : String(i + 1).padStart(2, '0');
  let y = header(c, d.category);
  const bottom = footer(c, false);

  // the words under the cover, measured first so the cover gets the rest of the room
  const maxW = W - pad * 2;
  const t = fit(ctx, it.title, f.title, maxW, 2, 104 * S, 56 * S);
  ctx.font = sans(36 * S, 600);
  const by = it.creator ? wrap(ctx, it.creator, maxW).slice(0, 1) : [];
  ctx.font = sans(34 * S, 500);
  const note = d.style.notes && it.note ? wrap(ctx, `“${it.note}”`, maxW).slice(0, 3) : [];
  const textH = t.px * 0.98 * t.lines.length + (by.length ? 50 * S : 0) + (note.length ? 20 * S + note.length * 46 * S : 0);

  const polaroid = d.style.layout === 'polaroid';
  const rankPx = polaroid ? 0 : Math.min(250 * S, (H - y) * 0.16);
  y += 10 * S;
  // the rank, huge
  if (!polaroid) {
    ctx.save();
    const a = enter(u, 0.05);
    ctx.globalAlpha = a; ctx.translate((1 - a) * -50 * S, 0);
    ctx.fillStyle = ink;
    ctx.font = `400 ${rankPx}px Anton, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, pad - rankPx * 0.03, y + rankPx * 0.86);
    ctx.restore();
    y += rankPx * 0.95;
  }
  const room = bottom - textH - y - 50 * S;
  const asp = coverAspect(it.kind);
  let ch = Math.max(120 * S, room), cw = ch * asp;
  if (cw > maxW * (polaroid ? 0.8 : 0.86)) { cw = maxW * (polaroid ? 0.8 : 0.86); ch = cw / asp; }
  const cx = W / 2, cy = y + 20 * S + room / 2;
  const a = enter(u, 0.2, 0.75);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(cx, cy + (1 - a) * 90 * S);
  if (polaroid) {
    ctx.rotate(((hash(it.title) % 7) - 3) * 0.012);
    const fp = cw * 0.06, fb = cw * 0.2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 40 * S; ctx.shadowOffsetY = 16 * S;
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(-cw / 2 - fp, -ch / 2 - fp, cw + fp * 2, ch + fp + fb);
    ctx.restore();
    cover(ctx, it, c.imgs, -cw / 2, -ch / 2, cw, ch, 2 * S, S, false);
    ctx.fillStyle = '#1d1a2b';
    ctx.font = `400 ${fb * 0.42}px Anton, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(label, -cw / 2, ch / 2 + fb * 0.62);
  } else {
    cover(ctx, it, c.imgs, -cw / 2, -ch / 2, cw, ch, 16 * S, S);
  }
  ctx.restore();

  // title, by, note
  let ty = bottom - textH + 10 * S;
  ctx.save();
  const b = enter(u, 0.45);
  ctx.globalAlpha = b; ctx.translate(0, (1 - b) * 40 * S);
  ctx.fillStyle = ink;
  ctx.font = f.title(t.px);
  lines(ctx, t.lines, pad, ty + t.px * 0.8, t.px * 0.98);
  ty += t.px * 0.98 * t.lines.length;
  if (by.length) {
    ctx.font = sans(36 * S, 600);
    ctx.fillText(by[0]!, pad, ty + 40 * S);
    ty += 50 * S;
  }
  if (note.length) {
    ctx.fillStyle = soft;
    ctx.font = sans(34 * S, 500);
    lines(ctx, note, pad, ty + 20 * S + 36 * S, 46 * S);
  }
  ctx.restore();
}

function summary(c: Ctx2) {
  const { ctx, W, H, S, pad, d, f, ink, soft, u } = c;
  let y = header(c, d.category) + 24 * S;
  const big = fit(ctx, f.upper ? d.title.toUpperCase() : d.title, f.display, W - pad * 2, 2, 190 * S, 80 * S);
  ctx.save();
  const a = enter(u, 0.05);
  ctx.globalAlpha = a;
  ctx.fillStyle = ink;
  ctx.font = f.display(big.px);
  lines(ctx, big.lines, pad, y + big.px * 0.82, big.px * 0.92);
  y += big.px * 0.92 * big.lines.length;
  if (d.subtitle) {
    ctx.font = serif(76 * S);
    ctx.fillText(d.subtitle, pad, y + 66 * S, W - pad * 2);
    y += 90 * S;
  }
  ctx.restore();
  const bottom = footer(c, true);
  const top = y + 30 * S;
  const n = d.items.length;
  if (!n) return;
  const area = { x: pad, y: top, w: W - pad * 2, h: bottom - top - 10 * S };

  if (d.style.layout === 'grid' || d.style.layout === 'polaroid') {
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const gap = 22 * S;
    const asp = coverAspect(d.items[0]!.kind);
    let cw = (area.w - gap * (cols - 1)) / cols, ch = cw / asp;
    const labelH = d.style.layout === 'polaroid' ? cw * 0.18 : 0;
    if ((ch + labelH) * rows + gap * (rows - 1) > area.h) { ch = (area.h - gap * (rows - 1)) / rows - labelH; cw = ch * asp; }
    const gw = cw * cols + gap * (cols - 1), gx = area.x + (area.w - gw) / 2;
    const gy = area.y + (area.h - ((ch + labelH) * rows + gap * (rows - 1))) / 2;
    d.items.forEach((it, i) => {
      const x = gx + (i % cols) * (cw + gap), yy = gy + Math.floor(i / cols) * (ch + labelH + gap);
      const ai = enter(u, 0.2 + i * 0.06);
      ctx.save();
      ctx.globalAlpha = ai;
      ctx.translate(x + cw / 2, yy + ch / 2 + (1 - ai) * 50 * S);
      if (d.style.layout === 'polaroid') {
        ctx.rotate(((hash(it.title) % 9) - 4) * 0.014);
        const fp = cw * 0.05;
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 24 * S; ctx.shadowOffsetY = 10 * S;
        ctx.fillStyle = '#fbfaf6'; ctx.fillRect(-cw / 2 - fp, -ch / 2 - fp, cw + fp * 2, ch + fp + labelH); ctx.restore();
        cover(ctx, it, c.imgs, -cw / 2, -ch / 2, cw, ch, 2 * S, S, false);
        ctx.fillStyle = '#1d1a2b';
        ctx.font = serif(labelH * 0.55);
        ctx.textAlign = 'left';
        ctx.fillText(it.title, -cw / 2, ch / 2 + labelH * 0.68, cw);
      } else {
        cover(ctx, it, c.imgs, -cw / 2, -ch / 2, cw, ch, 12 * S, S);
        if (d.style.ranked) {
          const r = Math.min(cw, ch) * 0.17;
          ctx.fillStyle = ink === '#f4f1ea' ? '#f4f1ea' : '#0d0c14';
          ctx.beginPath(); ctx.arc(-cw / 2 + r * 1.1, -ch / 2 + r * 1.1, r, 0, 6.283); ctx.fill();
          ctx.fillStyle = ink === '#f4f1ea' ? '#0d0c14' : '#f4f1ea';
          ctx.font = `400 ${r * 1.15}px Anton, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), -cw / 2 + r * 1.1, -ch / 2 + r * 1.1 + r * 0.42);
        }
      }
      ctx.restore();
    });
    return;
  }

  // ranked / stack: one row each
  const rowH = Math.min(200 * S, Math.max(70 * S, area.h / n));
  const thumbH = rowH * 0.84;
  const ry0 = area.y + (area.h - rowH * n) / 2;
  d.items.forEach((it, i) => {
    const ry = ry0 + i * rowH;
    const ai = enter(u, 0.2 + i * 0.07);
    ctx.save();
    ctx.globalAlpha = ai;
    ctx.translate((1 - ai) * 60 * S, 0);
    const numW = rowH * 0.62;
    ctx.fillStyle = ink;
    ctx.font = `400 ${rowH * 0.5}px Anton, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(d.style.ranked ? String(i + 1) : String(i + 1).padStart(2, '0'), area.x, ry + rowH * 0.5 + rowH * 0.18);
    const tw = thumbH * coverAspect(it.kind);
    cover(ctx, it, c.imgs, area.x + numW, ry + (rowH - thumbH) / 2, tw, thumbH, 6 * S, S * 0.5);
    const tx = area.x + numW + tw + 24 * S, mw = area.x + area.w - tx;
    const tp = Math.min(rowH * 0.34, 60 * S);
    ctx.fillStyle = ink;
    ctx.font = f.title(tp);
    const tl = wrap(ctx, it.title, mw);
    ctx.fillText(tl.length > 1 ? tl[0]! + '…' : tl[0] ?? '', tx, ry + rowH * 0.5 - (it.creator ? tp * 0.05 : -tp * 0.3), mw);
    if (it.creator) {
      ctx.fillStyle = soft;
      ctx.font = sans(Math.min(rowH * 0.2, 32 * S), 600);
      ctx.fillText(it.creator, tx, ry + rowH * 0.5 + tp * 0.75, mw);
    }
    ctx.restore();
  });
}

/** The wide link-preview card (1200 × 630): words on the left, covers on the right. */
function og(c: Ctx2) {
  const { ctx, W, H, S, d, f, ink } = c;
  const pad = 56 * S;
  ctx.fillStyle = ink;
  ctx.font = serif(40 * S);
  ctx.textAlign = 'left';
  ctx.fillText('listiegram', pad, pad + 30 * S);
  const big = fit(ctx, f.upper ? d.title.toUpperCase() : d.title, f.display, W * 0.46, 2, 150 * S, 70 * S);
  ctx.font = f.display(big.px);
  lines(ctx, big.lines, pad, pad + 70 * S + big.px * 0.82, big.px * 0.92);
  let y = pad + 70 * S + big.px * 0.92 * big.lines.length;
  if (d.subtitle) { ctx.font = serif(58 * S); ctx.fillText(d.subtitle, pad, y + 54 * S, W * 0.46); y += 70 * S; }
  if (d.handle) { ctx.font = sans(26 * S, 700); spacing(ctx, 3 * S); ctx.fillText('@' + d.handle.toUpperCase(), pad, H - pad); spacing(ctx, 0); }
  const its = d.items.slice(0, 6);
  if (!its.length) return;
  const asp = coverAspect(its[0]!.kind);
  const cols = its.length <= 2 ? its.length : 3, rows = Math.ceil(its.length / cols);
  const gap = 16 * S, aw = W * 0.44, ah = H - pad * 2;
  let ch = (ah - gap * (rows - 1)) / rows, cw = ch * asp;
  if (cw * cols + gap * (cols - 1) > aw) { cw = (aw - gap * (cols - 1)) / cols; ch = cw / asp; }
  const gx = W - pad - (cw * cols + gap * (cols - 1)), gy = (H - (ch * rows + gap * (rows - 1))) / 2;
  its.forEach((it, i) => cover(ctx, it, c.imgs, gx + (i % cols) * (cw + gap), gy + Math.floor(i / cols) * (ch + gap), cw, ch, 10 * S, S * 0.6));
}

/**
 * Paints one slide in design units (W × H, e.g. 1080 × 1920). The context may be scaled to a smaller canvas;
 * pxW × pxH is its real pixel size, used for the foil. u: seconds into the slide (Infinity = finished still). t: clock for foil and sheen.
 */
export function drawSlide(ctx: CanvasRenderingContext2D, W: number, H: number, d: CardData, slide: Slide, imgs: Images, opts: { u?: number; t?: number; pxW?: number; pxH?: number } = {}) {
  const skin = skinById(d.style.skin);
  const t = opts.t ?? 2.2, u = opts.u ?? Infinity;
  ctx.save();
  background(ctx, W, H, d.style, t, opts.pxW ?? W, opts.pxH ?? H);
  const S = Math.min(W / 1080, H / 1500);
  const c: Ctx2 = { ctx, W, H, S, pad: 64 * S, d, imgs, u, f: fonts(d.style), ink: skin.ink, soft: skin.soft };
  if (W / H > 1.5) og(c);
  else if (slide.type === 'intro') intro(c);
  else if (slide.type === 'item') itemSlide(c, slide.i);
  else summary(c);
  ctx.restore();
}

/** Where a slide transition is at: the next slide wipes in with a foil edge. p: 0 → 1. */
export function drawTransition(ctx: CanvasRenderingContext2D, W: number, H: number, kind: 'wipe' | 'flip' | 'cut', p: number, drawA: () => void, drawB: () => void) {
  if (kind === 'cut' || p <= 0) { (p < 1 ? drawA : drawB)(); return; }
  if (p >= 1) { drawB(); return; }
  const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  if (kind === 'flip') {
    const half = e < 0.5;
    ctx.save();
    ctx.fillStyle = '#0d0c14'; ctx.fillRect(0, 0, W, H);
    const sx = Math.abs(Math.cos(e * Math.PI));
    ctx.translate(W / 2, 0); ctx.scale(Math.max(0.001, sx), 1); ctx.translate(-W / 2, 0);
    (half ? drawA : drawB)();
    ctx.restore();
    return;
  }
  drawA();
  // a diagonal edge sweeping from the bottom-left; behind it, the next slide
  const span = W + H * 0.5;
  const x = -H * 0.5 + e * (span + H * 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-10, H + 10); ctx.lineTo(x, H + 10); ctx.lineTo(x + H * 0.5, -10); ctx.lineTo(-10, -10); ctx.closePath();
  ctx.clip();
  drawB();
  ctx.restore();
  // the foil edge
  const g = ctx.createLinearGradient(x, H, x + H * 0.5, 0);
  ['#ff9ad5', '#ffd59a', '#c9ff9e', '#8fe9ff', '#b9a4ff'].forEach((s, i) => g.addColorStop(i / 4, s));
  ctx.save();
  ctx.strokeStyle = g;
  ctx.lineWidth = W * 0.02;
  ctx.beginPath(); ctx.moveTo(x, H + 10); ctx.lineTo(x + H * 0.5, -10); ctx.stroke();
  ctx.restore();
}

/** Loads every cover the list uses (same-origin URLs, so the canvas stays exportable). */
const cache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImages(urls: (string | null | undefined)[]): Promise<Images> {
  const want = [...new Set(urls.filter((x): x is string => !!x))];
  return Promise.all(want.map(u => {
    let p = cache.get(u);
    if (!p) {
      p = new Promise<HTMLImageElement | null>(res => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = u; });
      cache.set(u, p);
    }
    return p.then(im => [u, im] as const);
  })).then(pairs => new Map(pairs.filter((p): p is readonly [string, HTMLImageElement] => !!p[1])));
}

let fontsReady: Promise<unknown> | null = null;
export function loadFonts() {
  return (fontsReady ??= Promise.all([
    '400 100px Anton', 'italic 400 100px "Instrument Serif"', '500 40px "Inter Tight"', '600 40px "Inter Tight"', '700 40px "Inter Tight"', '700 40px "Space Mono"',
  ].map(f => document.fonts.load(f).catch(() => null))));
}

// Exports: PNG images of slides, and an MP4 video of the whole story (Reels, TikTok, Shorts, Status).
// The video is encoded in the browser with WebCodecs, faster than real time; where that is missing it is recorded live.
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { SIZES, type FormatId } from '../../../shared/forms';
import { drawSlide, drawTransition, slidesFor, type CardData, type Images, type Slide } from './draw';

export async function slidePng(d: CardData, slide: Slide, format: FormatId, imgs: Images): Promise<Blob> {
  const [W, H] = SIZES[format];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  drawSlide(cv.getContext('2d')!, W, H, d, slide, imgs, { t: 2.2 });
  return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('Could not make the image'))), 'image/png'));
}

/** JPEG version, for uploads (link previews). */
export async function slideJpeg(d: CardData, slide: Slide, format: FormatId, imgs: Images, quality = 0.88): Promise<Blob> {
  const [W, H] = SIZES[format];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  drawSlide(cv.getContext('2d')!, W, H, d, slide, imgs, { t: 2.2 });
  return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('Could not make the image'))), 'image/jpeg', quality));
}

export type Transition = 'wipe' | 'flip' | 'cut';
export interface VideoOpts { perSlide: number; transition: Transition }
const FPS = 30, TRANS = 0.45, LAST_EXTRA = 1.5;

export function videoLength(d: CardData, o: VideoOpts) {
  return slidesFor(d).length * o.perSlide + LAST_EXTRA;
}

/** Paints the video's frame at time T (seconds). */
export function videoFrame(ctx: CanvasRenderingContext2D, W: number, H: number, d: CardData, imgs: Images, o: VideoOpts, T: number) {
  const slides = slidesFor(d);
  const i = Math.min(slides.length - 1, Math.floor(T / o.perSlide));
  const u = T - i * o.perSlide;
  const draw = (k: number, uu: number) => () => drawSlide(ctx, W, H, d, slides[k]!, imgs, { u: uu, t: T, pxW: W, pxH: H });
  const intoNext = u - (o.perSlide - TRANS);
  if (i < slides.length - 1 && intoNext > 0) drawTransition(ctx, W, H, o.transition, intoNext / TRANS, draw(i, u), draw(i + 1, intoNext));
  else draw(i, u)();
}

export function canEncodeMp4() { return typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window; }

async function pickCodec(W: number, H: number): Promise<string | null> {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42002a']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS });
      if (r.supported) return codec;
    } catch { /* try the next */ }
  }
  return null;
}

export async function renderVideo(d: CardData, imgs: Images, o: VideoOpts, onProgress: (p: number) => void, signal?: AbortSignal): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const [W, H] = SIZES.story;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const total = videoLength(d, o);
  const frames = Math.ceil(total * FPS);
  const codec = canEncodeMp4() ? await pickCodec(W, H) : null;

  if (codec) {
    const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
    let failed: unknown = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failed = e; } });
    enc.configure({ codec, width: W, height: H, bitrate: 8_000_000, framerate: FPS, avc: { format: 'avc' } });
    for (let f = 0; f < frames; f++) {
      if (signal?.aborted) { enc.close(); throw new DOMException('Stopped', 'AbortError'); }
      if (failed) throw failed;
      videoFrame(ctx, W, H, d, imgs, o, f / FPS);
      const vf = new VideoFrame(cv, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(vf, { keyFrame: f % (FPS * 2) === 0 });
      vf.close();
      if (enc.encodeQueueSize > 8) await new Promise<void>(r => enc.addEventListener('dequeue', () => r(), { once: true }));
      if (f % 6 === 0) { onProgress(f / frames); await new Promise(r => setTimeout(r, 0)); }
    }
    await enc.flush();
    enc.close();
    if (failed) throw failed;
    muxer.finalize();
    onProgress(1);
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  }

  // no WebCodecs: record the canvas while it plays, in real time
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
  const stream = cv.captureStream(FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const done = new Promise<void>(r => (rec.onstop = () => r()));
  rec.start(250);
  const t0 = performance.now();
  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (signal?.aborted) { rec.stop(); reject(new DOMException('Stopped', 'AbortError')); return; }
      const T = (performance.now() - t0) / 1000;
      if (T >= total) { resolve(); return; }
      videoFrame(ctx, W, H, d, imgs, o, T);
      onProgress(T / total);
      requestAnimationFrame(step);
    };
    step();
  });
  rec.stop();
  await done;
  onProgress(1);
  return { blob: new Blob(parts, { type: mime.split(';')[0] }), ext: mime.includes('mp4') ? 'mp4' : 'webm' };
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Opens the phone's share sheet with files, when it can; returns false when it can't. */
export async function shareFiles(files: File[], text: string): Promise<boolean> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare?.({ files })) return false;
  try { await nav.share({ files, text }); return true; }
  catch (e) { if ((e as DOMException).name === 'AbortError') return true; return false; }
}

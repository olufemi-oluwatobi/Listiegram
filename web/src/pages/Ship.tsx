import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SIZES, type FormatId } from '../../../shared/forms';
import type { List } from '../../../shared/types';
import { Card } from '../components/Card';
import { api, errText, shareUrl, upload } from '../lib/api';
import { listCard } from '../lib/card';
import { useSession } from '../lib/session';
import { loadFonts, loadImages, slidesFor } from '../render/draw';
import { download, renderVideo, shareFiles, slideJpeg, slidePng, videoLength, type Transition } from '../render/export';
import { Ic, Seg, Spinner, TopBar } from '../ui';
import { useList } from './Editor';

type Kind = 'video' | 'still' | 'link';
interface Fmt { id: string; name: string; kind: Kind; sub: string; format: FormatId; all?: boolean; desc: string }
const FORMATS: Fmt[] = [
  { id: 'reel', name: 'Reel', kind: 'video', sub: 'video', format: 'story', desc: 'Instagram Reel' },
  { id: 'tiktok', name: 'TikTok', kind: 'video', sub: 'video', format: 'story', desc: 'TikTok video' },
  { id: 'shorts', name: 'Shorts', kind: 'video', sub: 'video', format: 'story', desc: 'YouTube Short' },
  { id: 'story', name: 'Story', kind: 'still', sub: '9:16', format: 'story', all: true, desc: 'Story frames' },
  { id: 'carousel', name: 'Carousel', kind: 'still', sub: '4:5', format: 'post', all: true, desc: 'Swipe post' },
  { id: 'post', name: 'Post', kind: 'still', sub: '4:5', format: 'post', desc: 'One feed post' },
  { id: 'square', name: 'Square', kind: 'still', sub: '1:1', format: 'square', desc: 'Any feed' },
  { id: 'status', name: 'Status', kind: 'still', sub: '9:16', format: 'story', all: true, desc: 'WhatsApp status' },
  { id: 'slideshow', name: 'Slideshow', kind: 'link', sub: 'link', format: 'story', desc: 'Web link' },
  { id: 'remix', name: 'Remix link', kind: 'link', sub: 'link', format: 'story', desc: 'Copy & remix' },
];
const PACES = [3, 4, 5, 7];

export default function Ship() {
  const { id } = useParams();
  const { me, toast } = useSession();
  const nav = useNavigate();
  const { list, setList, err } = useList(id);
  const [fid, setFid] = useState('reel');
  const [pace, setPace] = useState(4);
  const [trans, setTrans] = useState<Transition>('wipe');
  const [pages, setPages] = useState<'all' | 'summary'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [video, setVideo] = useState<{ blob: Blob; url: string; ext: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const f = FORMATS.find(x => x.id === fid)!;
  const data = useMemo(() => (list ? listCard(list) : null), [list]);
  useEffect(() => () => { abort.current?.abort(); if (video) URL.revokeObjectURL(video.url); }, [video]);
  useEffect(() => { setVideo(null); }, [pace, trans, list?.updated_at]);

  if (err) return <TopBar back="/" title={err} />;
  if (!list || !data) return <Spinner />;
  const slides = slidesFor(data);
  const secs = Math.round(videoLength(data, { perSlide: pace, transition: trans }));
  const len = `0:${String(secs).padStart(2, '0')}`;
  const name = (s: string) => `listiegram-${list.slug}${s}`;
  const url = shareUrl(list.owner.handle, list.slug);

  /** Shares (or saves) the list's link, publishing it first with a fresh link-preview image. */
  const publish = async () => {
    await loadFonts();
    const imgs = await loadImages(data.items.map(i => i.image));
    const cover = await upload(await slideJpeg(data, { type: 'summary' }, 'og', imgs));
    const l = await api<List>(`/lists/${list.id}/publish`, { body: { cover_key: cover.key } });
    setList(l);
    return l;
  };

  const makeVideo = async () => {
    setBusy('video'); setProgress(0);
    abort.current = new AbortController();
    try {
      await loadFonts();
      const imgs = await loadImages(data.items.map(i => i.image));
      const r = await renderVideo(data, imgs, { perSlide: pace, transition: trans }, setProgress, abort.current.signal);
      setVideo({ ...r, url: URL.createObjectURL(r.blob) });
    } catch (e) { if ((e as DOMException).name !== 'AbortError') toast('The video could not be made on this device'); }
    finally { setBusy(null); }
  };
  const sendVideo = async () => {
    if (!video) return;
    const file = new File([video.blob], name(`.${video.ext}`), { type: video.blob.type });
    if (!await shareFiles([file], `${list.title} ${list.subtitle}`)) download(video.blob, file.name);
  };

  const makeImages = async () => {
    setBusy('still');
    try {
      await loadFonts();
      const imgs = await loadImages(data.items.map(i => i.image));
      const which = f.all && pages === 'all' ? slides : [{ type: 'summary' as const }];
      const files: File[] = [];
      for (let k = 0; k < which.length; k++) {
        const b = await slidePng(data, which[k]!, f.format, imgs);
        files.push(new File([b], name(which.length > 1 ? `-${String(k + 1).padStart(2, '0')}.png` : '.png'), { type: 'image/png' }));
      }
      if (!await shareFiles(files, `${list.title} ${list.subtitle}`)) for (const fl of files) { download(fl, fl.name); await new Promise(r => setTimeout(r, 350)); }
    } catch (e) { toast(errText(e, 'The images could not be made')); }
    finally { setBusy(null); }
  };

  const shareLink = async (copyOnly = false) => {
    setBusy('link');
    try {
      const l = await publish();
      const link = shareUrl(l.owner.handle, l.slug) + (fid === 'remix' ? '?copy=1' : '');
      const text = fid === 'remix' ? `Copy my list and make it yours: ${l.title} ${l.subtitle}` : `${l.title} ${l.subtitle}`;
      if (!copyOnly && navigator.share) { try { await navigator.share({ url: link, text }); return; } catch (e) { if ((e as DOMException).name === 'AbortError') return; } }
      await navigator.clipboard.writeText(link);
      toast('Link copied');
    } catch (e) { toast(errText(e)); }
    finally { setBusy(null); }
  };

  const [W, H] = SIZES[f.format];
  const previewSlide = f.kind === 'still' && !(f.all && pages === 'all') ? { type: 'summary' as const } : slides[0]!;
  const descs: Record<Kind, string> = {
    video: `All ${slides.length} slides as a ${len} video with foil motion, 1080×1920. Add a sound when you post it.`,
    still: f.all && pages === 'all' ? `${slides.length} images at ${W}×${H}, ready to post in order.` : `The summary card at ${W}×${H}.`,
    link: fid === 'remix' ? 'Anyone who opens it can copy your list into their own form.' : 'A live page that plays like a story. Works anywhere you paste it.',
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar back={`/edit/${list.id}`} title={<span className="font-display text-[24px] font-normal uppercase">Ship it</span>}
        right={list.status === 'published' ? <Link to={`/@${list.owner.handle}/${list.slug}`} className="text-[13px] font-semibold text-sky">View page</Link> : undefined} />
      <div className="flex h-[214px] flex-none items-center justify-center gap-3.5 px-5">
        <div className="relative flex-none overflow-hidden rounded-xl shadow-pop" style={{ height: 180, width: 180 * W / H }}>
          {video && f.kind === 'video'
            ? <video src={video.url} controls playsInline className="h-full w-full object-cover" />
            : <Card data={data} slide={previewSlide} format={f.format} animate={f.kind === 'video'} />}
        </div>
        <div className="flex w-[150px] flex-col gap-1.5">
          <span className="text-[11px] font-bold tracking-[1.5px] text-butter">{f.kind === 'video' ? 'VIDEO OF YOUR SLIDES' : f.kind === 'still' ? 'IMAGES' : 'LINK'}</span>
          <span className="font-serif text-[26px] italic leading-none">{f.desc}</span>
          <span className="text-[13px] leading-snug text-mute">{descs[f.kind]}</span>
        </div>
      </div>

      <div role="radiogroup" aria-label="Format" className="noscroll flex flex-none gap-2 overflow-x-auto px-5 pb-2 pt-1">
        {FORMATS.map(x => {
          const on = x.id === fid, [w, h] = SIZES[x.format];
          const sw = Math.round(22 * Math.min(1, w / h)), sh = Math.round(22 * Math.min(1, h / w));
          return (
            <button key={x.id} role="radio" aria-checked={on} onClick={() => setFid(x.id)}
              className={`flex h-[92px] w-[76px] flex-none flex-col items-center justify-center gap-px rounded-[14px] border ${on ? 'border-[1.5px] border-paper bg-ink-3 text-paper' : 'border-line text-mute'}`}>
              <span className="mb-1 border-2 border-current" style={{ width: x.kind === 'link' ? 20 : sw, height: x.kind === 'link' ? 20 : sh, borderRadius: x.kind === 'link' ? 99 : 3, background: x.kind === 'video' ? 'repeating-linear-gradient(90deg,currentColor 0 2px,transparent 2px 5px) top/100% 3px no-repeat' : undefined }} />
              <span className="text-[12px] font-bold">{x.name}</span>
              <span className="text-[10px] text-mute">{x.sub}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 flex flex-1 flex-col gap-3.5 rounded-t-[24px] border-t border-line bg-ink-2 px-5 pb-3 pt-4">
        {f.kind === 'video' && (
          <>
            <div className="flex flex-col gap-2"><span className="text-[13px] font-bold text-mute">Time per slide</span>
              <Seg label="Time per slide" value={String(pace)} onChange={v => setPace(+v)} options={PACES.map(p => ({ id: String(p), label: `${p}s` }))} /></div>
            <div className="flex flex-col gap-2"><span className="text-[13px] font-bold text-mute">Transition</span>
              <Seg label="Transition" value={trans} onChange={setTrans} options={[{ id: 'wipe', label: 'Foil wipe' }, { id: 'flip', label: 'Flip' }, { id: 'cut', label: 'Cut' }]} /></div>
            <div className="flex items-center gap-3 rounded-[14px] border border-line bg-ink-3 px-3.5 py-3">
              <span className="foil grid h-9 w-9 flex-none place-items-center rounded-[10px] text-ink"><Ic.Music /></span>
              <span className="text-[12px] leading-snug text-mute">Made without sound, so you can pick a trending one in {f.name === 'Shorts' ? 'YouTube' : f.name === 'Reel' ? 'Instagram' : 'TikTok'} when you post. Their music is licensed there.</span>
            </div>
          </>
        )}
        {f.kind === 'still' && (
          <div className="flex flex-col gap-2.5">
            {f.all && <><span className="text-[13px] font-bold text-mute">What to save</span>
              <Seg label="Pages" value={pages} onChange={setPages} options={[{ id: 'all', label: `All ${slides.length} slides` }, { id: 'summary', label: 'Summary only' }]} /></>}
            <span className="text-[12px] text-mute">Every image carries your @handle{list.style.remix ? ' and a small “copy this list” mark' : ''}.</span>
          </div>
        )}
        {f.kind === 'link' && (
          <div className="flex flex-col gap-2.5">
            {list.status === 'published' ? (
              <div className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-ink pl-3.5 pr-1.5">
                <span className="flex-1 truncate text-[13px]">{url.replace(/^https?:\/\//, '')}{fid === 'remix' ? '?copy=1' : ''}</span>
                <button onClick={() => shareLink(true)} disabled={!!busy} className="h-10 rounded-[10px] bg-paper px-3.5 text-[13px] font-bold text-ink">Copy</button>
              </div>
            ) : (
              <p className="rounded-[14px] border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-mute">Only you can see this list. Sharing the link puts it on your page and in Explore.</p>
            )}
            <span className="text-[12px] text-mute">Pasted in a chat, it shows your summary card.</span>
            {list.status === 'published' && (
              <button onClick={async () => { try { setList(await api<List>(`/lists/${list.id}/unpublish`, { body: {} })); toast('Back to draft. The link is off'); } catch (e) { toast(errText(e)); } }}
                className="w-fit text-[13px] font-semibold text-mute underline">Take it down</button>
            )}
          </div>
        )}
      </div>

      <div className="flex-none bg-ink-2 px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-2.5">
        {me?.guest ? (
          <div className="flex flex-col gap-2">
            <button onClick={() => nav(`/signin?next=${encodeURIComponent(`/edit/${list.id}/share`)}`)}
              className="foil flex h-14 w-full items-center justify-center gap-2 rounded-[18px] text-[16px] font-bold text-ink">Sign up to export <Ic.Arrow /></button>
            <span className="text-center text-[12px] text-mute">Free, with just your email. Your list comes with you, and your @handle goes on it.</span>
          </div>
        ) : busy === 'video' ? (
          <div className="flex h-14 items-center gap-3">
            <div className="relative h-14 flex-1 overflow-hidden rounded-[18px] bg-ink-3">
              <div className="foil absolute inset-y-0 left-0 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              <span className="relative flex h-full items-center justify-center text-[15px] font-bold mix-blend-difference">Making your video · {Math.round(progress * 100)}%</span>
            </div>
            <button onClick={() => abort.current?.abort()} aria-label="Stop" className="grid h-14 w-14 place-items-center rounded-[18px] border border-line-2"><Ic.X /></button>
          </div>
        ) : f.kind === 'video' && video ? (
          <div className="flex gap-2">
            <button onClick={() => download(video.blob, name(`.${video.ext}`))} className="h-14 flex-1 rounded-[18px] border border-line-2 font-bold">Save video</button>
            <button onClick={sendVideo} className="foil flex h-14 flex-[1.4] items-center justify-center gap-2 rounded-[18px] font-bold text-ink"><Ic.Share /> Post to {f.name}</button>
          </div>
        ) : (
          <button disabled={!!busy || !list.items.length}
            onClick={() => (f.kind === 'video' ? makeVideo() : f.kind === 'still' ? makeImages() : shareLink())}
            className="foil flex h-14 w-full items-center justify-center gap-2 rounded-[18px] text-[16px] font-bold text-ink disabled:opacity-50">
            {busy ? 'One moment…' : f.kind === 'video' ? `Make ${f.name} · ${len}` : f.kind === 'link' ? (list.status === 'published' ? 'Share link' : 'Publish & share link') : (f.all && pages === 'all' ? `Save ${slides.length} images` : 'Save image')}
          </button>
        )}
      </div>
    </div>
  );
}

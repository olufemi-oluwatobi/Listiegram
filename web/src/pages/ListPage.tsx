import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { formById } from '../../../shared/forms';
import type { List } from '../../../shared/types';
import { Player } from '../components/Player';
import { api, count, errText, shareUrl } from '../lib/api';
import { listCard } from '../lib/card';
import { useSession } from '../lib/session';
import { Avatar, Ic, Spinner } from '../ui';

export default function ListPage({ handle }: { handle: string }) {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { me, toast } = useSession();
  const [list, setList] = useState<List | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<List>(`/u/${handle}/${slug}`).then(l => { setList(l); if (!l.mine) void api(`/lists/${l.id}/view`, { body: {} }).catch(() => {}); })
      .catch(e => setErr(errText(e, 'List not found')));
  }, [handle, slug]);
  const data = useMemo(() => (list ? listCard(list) : null), [list]);
  // a remix link (?copy=1) goes straight to copying once you're signed in
  useEffect(() => { if (list && sp.get('copy') === '1' && me?.handle && !list.mine) void remix(); }, [list?.id, me?.handle]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div><p className="font-serif text-[30px] italic">{err}.</p><Link to="/" className="mt-5 inline-flex h-12 items-center rounded-full bg-paper px-6 font-bold text-ink">Make your own</Link></div>
    </div>
  );
  if (!list || !data) return <Spinner />;

  async function remix() {
    if (!list) return;
    if (!me) { nav(`/signin?next=${encodeURIComponent(`/@${handle}/${slug}?copy=1`)}`); return; }
    if (!me.handle) { nav(`/setup?next=${encodeURIComponent(`/@${handle}/${slug}?copy=1`)}`); return; }
    setBusy(true);
    try { const l = await api<List>(`/lists/${list.id}/remix`, { body: {} }); toast('Your copy is ready. Make it yours'); nav(`/edit/${l.id}`); }
    catch (e) { toast(errText(e)); setBusy(false); }
  }
  const save = async () => {
    if (!me) { nav(`/signin?next=${encodeURIComponent(location.pathname)}`); return; }
    try {
      const r = await api<{ saved: boolean; saves: number }>(`/lists/${list.id}/save`, { method: list.saved ? 'DELETE' : 'POST', body: {} });
      setList({ ...list, saved: r.saved, saves: r.saves });
    } catch (e) { toast(errText(e)); }
  };
  const share = async () => {
    const url = shareUrl(list.owner.handle, list.slug);
    if (navigator.share) { try { await navigator.share({ url, text: `${list.title} ${list.subtitle}` }); return; } catch (e) { if ((e as DOMException).name === 'AbortError') return; } }
    await navigator.clipboard.writeText(url); toast('Link copied');
  };

  return (
    <div className="min-h-dvh px-3 pb-6 pt-[max(12px,env(safe-area-inset-top))]">
      <div className="mb-2.5 flex items-center justify-between">
        <Link to={`/@${list.owner.handle}`} className="flex items-center gap-2 py-1 pr-3">
          <Avatar user={list.owner} size={34} />
          <span className="leading-tight"><span className="block text-[14px] font-semibold">{list.owner.name ?? '@' + list.owner.handle}</span><span className="block text-[12px] text-mute">@{list.owner.handle}</span></span>
        </Link>
        <button onClick={() => (history.state?.idx > 0 ? nav(-1) : nav('/explore'))} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/5"><Ic.X /></button>
      </div>
      <Player data={data} chrome={170} />

      <div className="mt-3 flex items-center gap-2">
        {list.mine ? (
          <Link to={`/edit/${list.id}`} className="flex h-14 flex-1 items-center justify-center gap-2 rounded-[18px] bg-paper font-bold text-ink"><Ic.Edit /> Edit list</Link>
        ) : list.style.remix ? (
          <button onClick={remix} disabled={busy} className="foil flex h-14 flex-1 items-center justify-center gap-2 rounded-[18px] font-bold text-ink"><Ic.Remix /> {busy ? 'Copying…' : 'Copy this list'}</button>
        ) : (
          <Link to={`/templates/${list.form_id}`} className="foil flex h-14 flex-1 items-center justify-center gap-2 rounded-[18px] font-bold text-ink">Make my own</Link>
        )}
        {!list.mine && <button onClick={save} aria-label={list.saved ? 'Unsave' : 'Save'} aria-pressed={list.saved} className={`grid h-14 w-14 place-items-center rounded-[18px] border ${list.saved ? 'border-butter text-butter' : 'border-line-2'}`}><Ic.Bookmark on={list.saved} /></button>}
        <button onClick={share} aria-label="Share link" className="grid h-14 w-14 place-items-center rounded-[18px] border border-line-2"><Ic.Share /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] text-mute">
        <span>{formById(list.form_id).name}</span>
        {list.copies > 0 && <span>{count(list.copies)} {list.copies === 1 ? 'copy' : 'copies'}</span>}
        {list.saves > 0 && <span>{count(list.saves)} saved</span>}
        {list.remix_of && <Link to={`/@${list.remix_of.handle}/${list.remix_of.slug}`} className="text-sky">copied from @{list.remix_of.handle}</Link>}
        {list.status === 'draft' && <span className="text-butter">Draft: only you can see this</span>}
      </div>
    </div>
  );
}

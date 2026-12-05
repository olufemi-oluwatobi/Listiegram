import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Crop } from '../components/Crop';
import { api, errText, upload } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, Button, Ic, Sheet, Spinner, TopBar } from '../ui';

export default function Setup() {
  const { me, loading, refresh, toast } = useSession();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const editing = sp.get('edit') === '1';
  const next = sp.get('next') ?? (me?.handle ? `/@${me.handle}` : '/');
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState<{ key: string; url: string } | null>(null);
  const [check, setCheck] = useState<{ ok: boolean; why: string | null } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!me) return;
    setHandle(me.handle ?? me.email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 24));
    setName(me.name ?? ''); setBio(me.bio ?? '');
  }, [me?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = handle.trim().toLowerCase();
    if (!h) { setCheck(null); return; }
    if (h === me?.handle) { setCheck({ ok: true, why: null }); return; }
    const t = setTimeout(() => api<{ available: boolean; reason: string | null }>(`/handles/${encodeURIComponent(h)}`)
      .then(r => setCheck({ ok: r.available, why: r.reason })).catch(() => setCheck(null)), 300);
    return () => clearTimeout(t);
  }, [handle, me?.handle]);

  if (loading) return <Spinner />;
  if (!me || me.guest) return <Navigate to={`/signin?next=${encodeURIComponent('/setup' + location.search)}`} replace />;

  const save = async () => {
    setBusy(true);
    try {
      await api('/me', { method: 'PUT', body: { handle, name, bio, ...(avatar ? { avatar_key: avatar.key } : {}) } });
      await refresh();
      toast(editing ? 'Saved' : `Welcome, @${handle.toLowerCase()}`);
      nav(editing ? `/@${handle.toLowerCase()}` : next, { replace: true });
    } catch (e) { toast(errText(e)); setBusy(false); }
  };
  const pickAvatar = async (b: Blob) => {
    setFile(null);
    try { const r = await upload(b); setAvatar(r); } catch (e) { toast(errText(e)); }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar back={editing ? true : undefined} title={editing ? 'Edit profile' : undefined} />
      <div className="flex flex-1 flex-col gap-4 px-5 pb-6">
        {!editing && <h1 className="font-display text-[40px] uppercase leading-[.95]">Your stamp<br /><span className="font-serif text-[36px] normal-case italic text-mute">goes on every card.</span></h1>}
        <div className="flex items-center gap-4">
          <button onClick={() => fileRef.current?.click()} aria-label="Choose a profile photo" className="relative">
            <Avatar user={{ avatar: avatar?.url ?? me.avatar, handle, name }} size={84} />
            <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-paper text-ink"><Ic.Camera /></span>
          </button>
          <div className="text-[13px] text-mute">A photo is optional. Your @handle shows on everything you share.</div>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Profile photo" onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ''; }} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-mute">Handle</span>
          <span className="flex h-12 items-center rounded-xl border border-line-2 bg-ink-2 pl-4 focus-within:border-paper">
            <span className="text-dim">@</span>
            <input value={handle} onChange={e => setHandle(e.target.value.replace(/[^a-zA-Z0-9._]/g, '').slice(0, 24))} autoCapitalize="none" autoCorrect="off" spellCheck={false}
              className="h-full flex-1 bg-transparent pl-0.5 text-[15px] lowercase outline-none" aria-describedby="handle-check" />
          </span>
          <span id="handle-check" className={`text-[12px] ${check?.ok ? 'text-lime' : 'text-bad'}`}>{check ? (check.ok ? 'Yours if you want it' : check.why ?? 'Taken') : ' '}</span>
        </label>
        <label className="flex flex-col gap-1.5"><span className="text-[12px] font-semibold text-mute">Name</span>
          <input className="field" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Adaeze" /></label>
        <label className="flex flex-col gap-1.5"><span className="flex justify-between text-[12px] font-semibold text-mute"><span>Bio</span><span>{bio.length}/160</span></span>
          <textarea value={bio} maxLength={160} rows={2} onChange={e => setBio(e.target.value)} placeholder="Reads too much. Ranks everything."
            className="rounded-xl border border-line-2 bg-ink-2 px-4 py-3 text-[15px] outline-none placeholder:text-dim focus:border-paper" /></label>
        <Button onClick={save} disabled={busy || !check?.ok} className="mt-auto w-full">{busy ? 'Saving…' : editing ? 'Save' : next.includes('/share') ? 'Continue to export' : 'Start making lists'}</Button>
      </div>
      <Sheet open={!!file} onClose={() => setFile(null)} label="Crop your photo">
        {file && <div className="pb-6 pt-2"><Crop file={file} aspects={[{ id: 'sq', label: 'Square', w: 1, h: 1 }]} maxSide={600} onCancel={() => setFile(null)} onDone={b => void pickAvatar(b)} /></div>}
      </Sheet>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiFail, errText } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, Headline, Ic } from '../ui';

const RESEND_WAIT = 60;

export default function SignIn() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { me, refresh } = useSession();
  const [email, setEmail] = useState(() => sessionStorage.getItem('lg_email') ?? '');
  const [step, setStep] = useState<'email' | 'code'>(() => (sessionStorage.getItem('lg_email') ? 'code' : 'email'));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [localCode, setLocalCode] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const next = sp.get('next') ?? sessionStorage.getItem('lg_next') ?? '/';

  useEffect(() => { if (me && !me.guest && !busy) nav(me.handle ? next : `/setup?next=${encodeURIComponent(next)}`, { replace: true }); }, [me]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const send = async () => {
    setErr(null); setBusy(true);
    sessionStorage.setItem('lg_next', next);
    try {
      const r = await api<{ code?: string }>('/auth/start', { body: { email } });
      sessionStorage.setItem('lg_email', email);
      setLocalCode(r.code ?? null); setCode(''); setStep('code'); setWait(RESEND_WAIT);
    } catch (e) {
      setErr(errText(e));
      if (e instanceof ApiFail && e.body.code === 'resend_wait') { sessionStorage.setItem('lg_email', email); setStep('code'); }
    } finally { setBusy(false); }
  };

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setErr(null); setBusy(true);
    try {
      const r = await api<{ is_new: boolean }>('/auth/verify', { body: { email, code: value } });
      sessionStorage.removeItem('lg_next'); sessionStorage.removeItem('lg_email');
      await refresh();
      setBusy(false);
      if (r.is_new) nav(`/setup?next=${encodeURIComponent(next)}`, { replace: true });
    } catch (e) { setErr(errText(e, 'That did not work')); setCode(''); codeRef.current?.focus(); setBusy(false); }
  };
  const changeEmail = () => { sessionStorage.removeItem('lg_email'); setStep('email'); setCode(''); setErr(null); setLocalCode(null); };

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-6">
      <div className="foil-move pointer-events-none absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full opacity-25 blur-3xl" />
      <button onClick={() => (history.state?.idx > 0 ? nav(-1) : nav('/'))} aria-label="Close" className="absolute left-3 top-[max(12px,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full hover:bg-white/5"><Ic.X /></button>
      <div className="relative w-full max-w-sm">
        <p className="font-serif text-[30px] italic">listiegram</p>
        {step === 'email' ? (
          <>
            {me?.guest
              ? <h1 className="mt-6 font-display text-[44px] uppercase leading-[.95]">Your list<br />is ready.<br /><span className="font-serif text-[36px] normal-case italic text-mute">sign up to export it.</span></h1>
              : <Headline size={52} className="mt-6" />}
            <form onSubmit={e => { e.preventDefault(); void send(); }} className="mt-8 space-y-3">
              <label className="block"><span className="sr-only">Email</span>
                <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@email.com" className="field h-14 rounded-2xl text-[16px]" /></label>
              <Button className="w-full" disabled={busy}>{busy ? 'One moment…' : 'Email me a code'}</Button>
              {err && <p role="alert" className="text-[14px] text-bad">{err}</p>}
              <p className="text-[12px] text-mute">No password. We email you a 6-digit code each time.{me?.guest ? ' Your drafts come with you.' : ''}</p>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-6 font-display text-[40px] uppercase leading-none">Check your email</h1>
            <p className="mt-3 text-[15px] text-mute">We sent a 6-digit code to <span className="font-semibold text-paper">{email}</span>.</p>
            <label className="relative mt-7 block cursor-text" onClick={() => codeRef.current?.focus()}>
              <span className="sr-only">6-digit code</span>
              <input ref={codeRef} value={code} disabled={busy} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code"
                onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6) void verify(v); }}
                className="absolute inset-0 z-10 h-full w-full bg-transparent text-transparent caret-transparent outline-none" />
              <span className="flex gap-2" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={`grid h-16 flex-1 place-items-center rounded-2xl border font-display text-[32px] ${i === code.length && !busy ? 'border-paper' : 'border-line-2'} ${code[i] ? 'bg-ink-3' : 'bg-ink-2'}`}>{code[i] ?? ''}</span>
                ))}
              </span>
            </label>
            {localCode && <p className="mt-3 text-[13px] text-butter">Local mode, your code is {localCode}</p>}
            {err && <p role="alert" className="mt-3 text-[14px] text-bad">{err}</p>}
            <div className="mt-6 flex items-center justify-between text-[14px]">
              <button onClick={changeEmail} className="text-mute underline">Use another email</button>
              <button onClick={send} disabled={wait > 0 || busy} className="font-semibold disabled:text-dim">{wait > 0 ? `Resend in ${wait}s` : 'Send a new code'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

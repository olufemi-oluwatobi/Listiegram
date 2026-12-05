import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import type { UserLite } from '../../shared/types';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
export const Ic = {
  Back: () => <svg width="22" height="22" viewBox="0 0 24 24" {...S} strokeWidth={2.2}><path d="M15 5l-7 7 7 7" /></svg>,
  X: () => <svg width="20" height="20" viewBox="0 0 24 24" {...S} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  Search: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  Plus: ({ s = 18 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" {...S} strokeWidth={2.6}><path d="M12 5v14M5 12h14" /></svg>,
  Check: () => <svg width="16" height="16" viewBox="0 0 24 24" {...S} strokeWidth={3}><path d="M5 12l5 5 9-10" /></svg>,
  Arrow: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S} strokeWidth={2.4}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  Up: () => <svg width="16" height="16" viewBox="0 0 24 24" {...S} strokeWidth={2.4}><path d="M6 15l6-6 6 6" /></svg>,
  Down: () => <svg width="16" height="16" viewBox="0 0 24 24" {...S} strokeWidth={2.4}><path d="M6 9l6 6 6-6" /></svg>,
  Grip: () => <svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1.6" /><circle cx="10" cy="4" r="1.6" /><circle cx="4" cy="10" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="4" cy="16" r="1.6" /><circle cx="10" cy="16" r="1.6" /></svg>,
  Play: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>,
  Pause: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>,
  Sliders: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>,
  Camera: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><rect x="3" y="6" width="18" height="14" rx="3" /><circle cx="12" cy="13" r="3.5" /><path d="M8 6l1.5-2h5L16 6" /></svg>,
  Bookmark: ({ on = false }: { on?: boolean }) => <svg width="20" height="20" viewBox="0 0 24 24" {...S} fill={on ? 'currentColor' : 'none'}><path d="M6 3h12v18l-6-4-6 4z" /></svg>,
  Copy: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></svg>,
  Share: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" /></svg>,
  Trash: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>,
  Edit: () => <svg width="16" height="16" viewBox="0 0 24 24" {...S}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>,
  Music: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S} strokeWidth={2.2}><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>,
  Grid: () => <svg width="22" height="22" viewBox="0 0 24 24" {...S}><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></svg>,
  Compass: () => <svg width="22" height="22" viewBox="0 0 24 24" {...S}><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg>,
  User: () => <svg width="22" height="22" viewBox="0 0 24 24" {...S}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
  Image: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></svg>,
  Video: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><rect x="3" y="5" width="13" height="14" rx="3" /><path d="M16 10l5-3v10l-5-3" /></svg>,
  Link: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1" /></svg>,
  Remix: () => <svg width="18" height="18" viewBox="0 0 24 24" {...S}><path d="M4 7h11l-3-3M20 17H9l3 3" /><path d="M4 7v3M20 17v-3" /></svg>,
  Dots: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>,
};

export function Wordmark({ size = 26 }: { size?: number }) {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="Listiegram home">
      <span className="foil h-[22px] w-[22px] rounded-[7px]" />
      <span className="font-serif italic tracking-tight" style={{ fontSize: size }}>listiegram</span>
    </Link>
  );
}

/** The headline: Consume. Curate. Share. — the last word in foil. */
export function Headline({ size = 46, sub = true, className = '' }: { size?: number; sub?: boolean; className?: string }) {
  return (
    <div className={className}>
      <h1 className="font-display uppercase leading-[.9] tracking-[.3px]" style={{ fontSize: size }}>
        Consume.<br />Curate.<br /><span className="foil bg-clip-text text-transparent">Share.</span>
      </h1>
      {sub && <p className="mt-2 font-serif italic leading-tight text-mute" style={{ fontSize: Math.round(size * 0.56) }}>lists of the best things on the net.</p>}
    </div>
  );
}

type Tone = 'paper' | 'foil' | 'ghost' | 'dark';
export function Button({ tone = 'paper', className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  const t = { paper: 'bg-paper text-ink', foil: 'foil text-ink', ghost: 'border border-line-2 bg-transparent text-paper', dark: 'border border-line-2 bg-ink-2 text-paper' }[tone];
  return <button {...p} className={`inline-flex h-14 items-center justify-center gap-2 rounded-[18px] px-5 text-[16px] font-bold transition active:scale-[.98] disabled:opacity-40 ${t} ${className}`}>{children}</button>;
}

export function TopBar({ title, sub, back, right }: { title?: ReactNode; sub?: ReactNode; back?: string | true; right?: ReactNode }) {
  const nav = useNavigate();
  const goBack = () => (typeof back === 'string' ? nav(back) : history.state?.idx > 0 ? nav(-1) : nav('/'));
  return (
    <header className="sticky top-0 z-20 flex h-[62px] items-center gap-2 bg-ink/90 px-5 pt-[env(safe-area-inset-top)] backdrop-blur">
      {back && <button onClick={goBack} aria-label="Back" className="-ml-3 grid h-11 w-11 place-items-center rounded-full hover:bg-white/5"><Ic.Back /></button>}
      <div className="min-w-0 flex-1">
        {title && <h1 className="truncate text-[16px] font-bold">{title}</h1>}
        {sub && <p className="truncate text-[12px] text-mute">{sub}</p>}
      </div>
      {right}
    </header>
  );
}

export function Chips<T extends string>({ options, value, onChange, label, size = 'md', wrap = false }: {
  options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string; size?: 'md' | 'sm'; wrap?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex gap-2 ${wrap ? 'flex-wrap' : 'noscroll -mx-5 overflow-x-auto px-5'}`}>
      {options.map(o => (
        <button key={o.id} role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}
          className={`${size === 'md' ? 'h-9 px-[14px] text-[13px]' : 'h-8 px-3 text-[12px]'} flex-none whitespace-nowrap rounded-full border font-semibold transition ${o.id === value ? 'border-paper bg-paper text-ink' : 'border-line-2 text-paper hover:border-mute'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange, label }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map(o => (
        <button key={o.id} role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}
          className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold transition ${o.id === value ? 'border-paper bg-ink-3 text-paper' : 'border-line text-mute hover:text-paper'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`flex h-8 w-[52px] flex-none rounded-full p-[3px] transition ${on ? 'justify-end bg-lime' : 'justify-start bg-line-2'}`}>
      <span className={`h-[26px] w-[26px] rounded-full ${on ? 'bg-ink' : 'bg-paper'}`} />
    </button>
  );
}

/** A bottom sheet over the page. Escape or the backdrop closes it. */
export function Sheet({ open, onClose, children, label, tall = false }: { open: boolean; onClose: () => void; children: ReactNode; label: string; tall?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-center">
      <button aria-label="Close" onClick={onClose} className="fade-in absolute inset-0 bg-black/60" />
      <section role="dialog" aria-modal="true" aria-label={label}
        className={`sheet-in absolute bottom-0 flex w-full max-w-[480px] flex-col rounded-t-[28px] border-t border-line bg-ink-2 pb-[env(safe-area-inset-bottom)] ${tall ? 'top-[46px]' : 'max-h-[88dvh]'}`}>
        <span className="mx-auto mt-2 h-[5px] w-10 flex-none rounded-full bg-line-2" />
        {children}
      </section>
    </div>
  );
}

export function Avatar({ user, size = 40 }: { user: Pick<UserLite, 'avatar' | 'handle' | 'name'> | null; size?: number }) {
  const letter = (user?.name ?? user?.handle ?? '?').charAt(0).toUpperCase();
  return (
    <span className="foil inline-flex flex-none rounded-full p-[2px]" style={{ width: size, height: size }}>
      {user?.avatar
        ? <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" />
        : <span className="flex h-full w-full items-center justify-center rounded-full bg-ink-3 font-bold" style={{ fontSize: size * 0.36 }}>{letter}</span>}
    </span>
  );
}

export function BottomNav({ handle }: { handle: string | null }) {
  const cls = ({ isActive }: { isActive: boolean }) => `grid h-12 w-12 place-items-center rounded-2xl ${isActive ? 'text-paper' : 'text-mute hover:text-paper'}`;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] px-3 pb-[max(14px,env(safe-area-inset-bottom))]">
      <div className="flex h-[68px] items-center justify-around rounded-[24px] border border-line bg-ink-2/95 backdrop-blur">
        <NavLink to="/" end aria-label="Forms" className={cls}><Ic.Grid /></NavLink>
        <NavLink to="/explore" aria-label="Explore" className={cls}><Ic.Compass /></NavLink>
        <Link to="/" state={{ pick: true }} aria-label="New list" className="foil grid h-14 w-14 place-items-center rounded-[18px] text-ink"><Ic.Plus s={24} /></Link>
        <NavLink to={handle ? `/@${handle}?tab=saved` : '/signin'} aria-label="Saved" className={() => cls({ isActive: location.search.includes('tab=saved') })}><Ic.Bookmark /></NavLink>
        <NavLink to={handle ? `/@${handle}` : '/signin'} aria-label="Your profile" className={({ isActive }) => cls({ isActive: isActive && !location.search.includes('tab=saved') })}><Ic.User /></NavLink>
      </div>
    </nav>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div role="status" className="grid min-h-[50dvh] place-items-center"><span className="foil-move h-10 w-10 animate-pulse rounded-xl" /><span className="sr-only">{label}</span></div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-2 p-6 text-center">
      <p className="font-serif text-[24px] italic">{title}</p>
      {children && <div className="mt-2 text-[14px] text-mute">{children}</div>}
    </div>
  );
}

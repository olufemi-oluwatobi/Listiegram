import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ListCard, UserLite } from '../../../shared/types';
import { api, count, errText } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, Empty, Ic, Spinner, Wordmark } from '../ui';
import { ListGrid } from './Explore';

interface Page { user: UserLite & { bio: string | null }; mine: boolean; lists: ListCard[]; drafts: ListCard[]; saved: ListCard[]; copies: number; saves: number }

export default function Profile({ handle }: { handle: string }) {
  const { me, refresh, toast } = useSession();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [p, setP] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tab = (sp.get('tab') ?? 'lists') as 'lists' | 'drafts' | 'saved';

  useEffect(() => { setP(null); api<Page>(`/people/${handle}`).then(setP).catch(e => setErr(errText(e, 'No one by that handle'))); }, [handle, me?.id]);
  if (err) return <div className="grid min-h-dvh place-items-center px-6 text-center"><p className="font-serif text-[28px] italic">{err}.</p></div>;
  if (!p) return <Spinner />;
  const signOut = async () => { await api('/auth/signout', { body: {} }); await refresh(); toast('Signed out'); nav('/'); };
  const tabs = p.mine ? (['lists', 'drafts', 'saved'] as const) : (['lists'] as const);
  const shown = tab === 'drafts' ? p.drafts : tab === 'saved' ? p.saved : p.lists;

  return (
    <div className="px-5 pb-[120px]">
      <header className="flex items-center justify-between pb-1 pt-[max(18px,env(safe-area-inset-top))]">
        <Wordmark />
        {p.mine && (
          <div className="flex gap-2">
            {me?.role === 'admin' && <Link to="/admin" className="flex h-9 items-center rounded-full border border-line-2 px-3 text-[13px] font-semibold">Admin</Link>}
            <button onClick={signOut} className="flex h-9 items-center rounded-full border border-line-2 px-3 text-[13px] font-semibold">Sign out</button>
          </div>
        )}
      </header>
      <section className="mt-5 flex items-center gap-4">
        <Avatar user={p.user} size={76} />
        <div className="min-w-0">
          <h1 className="truncate font-display text-[30px] uppercase leading-none">{p.user.name ?? p.user.handle}</h1>
          <p className="mt-1 text-[14px] text-mute">@{p.user.handle}</p>
        </div>
      </section>
      {p.user.bio && <p className="mt-3 font-serif text-[20px] italic leading-snug">{p.user.bio}</p>}
      <dl className="mt-4 flex gap-6">
        {[['lists', p.lists.length], ['copies', p.copies], ['saves', p.saves]].map(([k, v]) => (
          <div key={k}><dt className="text-[12px] text-mute">{k}</dt><dd className="font-display text-[24px] leading-none">{count(v as number)}</dd></div>
        ))}
      </dl>
      {p.mine && <Link to="/setup?edit=1" className="mt-4 flex h-11 items-center justify-center gap-2 rounded-2xl border border-line-2 text-[14px] font-semibold"><Ic.Edit /> Edit profile</Link>}

      {tabs.length > 1 && (
        <div role="tablist" className="mt-6 flex gap-1.5 rounded-[14px] bg-ink-3 p-1">
          {tabs.map(t => (
            <button key={t} role="tab" aria-selected={t === tab} onClick={() => setSp(t === 'lists' ? {} : { tab: t }, { replace: true })}
              className={`h-[38px] flex-1 rounded-[10px] text-[13px] font-semibold capitalize ${t === tab ? 'bg-paper text-ink' : 'text-mute'}`}>
              {t} {t === 'drafts' ? p.drafts.length : t === 'saved' ? p.saved.length : ''}
            </button>
          ))}
        </div>
      )}
      <div className="mt-5">
        {shown.length ? <ListGrid lists={shown} drafts={tab === 'drafts'} /> : (
          <Empty title={tab === 'saved' ? 'Nothing saved yet.' : tab === 'drafts' ? 'No drafts.' : p.mine ? 'Your first list goes here.' : 'No lists yet.'}>
            {p.mine && tab !== 'saved' && <Link to="/" className="font-semibold text-paper underline">Start a list</Link>}
            {tab === 'saved' && <Link to="/explore" className="font-semibold text-paper underline">Find lists to save</Link>}
          </Empty>
        )}
      </div>
    </div>
  );
}

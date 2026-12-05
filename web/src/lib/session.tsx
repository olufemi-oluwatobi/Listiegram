import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../../../shared/types';
import { api } from './api';

interface Session { me: Me | null; loading: boolean; refresh: () => Promise<void>; toast: (s: string) => void; ensureUser: () => Promise<Me> }
const Ctx = createContext<Session>(null!);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { setMe(await api<Me>('/me')); } catch { setMe(null); } finally { setLoading(false); }
  }, []);
  /** The signed-in person, or a new guest: making a list needs no sign-up (exporting does). */
  const ensureUser = useCallback(async () => {
    try { return await api<Me>('/me'); }
    catch {
      await api('/auth/guest', { body: {} });
      const m = await api<Me>('/me');
      setMe(m);
      return m;
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const toast = useCallback((s: string) => { setMsg(s); setTimeout(() => setMsg(m => (m === s ? null : m)), 2600); }, []);
  return (
    <Ctx.Provider value={{ me, loading, refresh, toast, ensureUser }}>
      {children}
      {msg && <div role="status" className="pop fixed inset-x-0 bottom-28 z-[60] mx-auto w-fit max-w-[90vw] rounded-full bg-paper px-5 py-3 text-sm font-semibold text-ink shadow-pop">{msg}</div>}
    </Ctx.Provider>
  );
}
export const useSession = () => useContext(Ctx);

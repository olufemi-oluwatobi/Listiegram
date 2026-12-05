import { useEffect, useState } from 'react';
import { KIND_LABEL, type ItemKind } from '../../../shared/forms';
import { api, errText } from '../lib/api';
import { useSession } from '../lib/session';
import { Empty, Spinner, TopBar } from '../ui';
import { Thumb } from '../components/CatalogSheet';

interface Suggestion { id: string; kind: ItemKind; title: string; creator: string | null; image: string | null; handle: string | null }

/** Items people suggested for the public catalog, waiting for a yes or no. */
export default function Admin() {
  const { me, toast } = useSession();
  const [items, setItems] = useState<Suggestion[] | null>(null);
  useEffect(() => { api<{ items: Suggestion[] }>('/admin/suggestions').then(r => setItems(r.items)).catch(e => { toast(errText(e)); setItems([]); }); }, [toast]);
  if (me?.role !== 'admin') return <TopBar back title="Admins only" />;
  const decide = async (id: string, v: 'approve' | 'reject') => {
    try { await api(`/admin/items/${id}/${v}`, { body: {} }); setItems(xs => xs?.filter(x => x.id !== id) ?? null); } catch (e) { toast(errText(e)); }
  };
  return (
    <div className="pb-10">
      <TopBar back title="Catalog suggestions" sub="Photos people want in the public catalog" />
      <div className="px-5">
        {items === null ? <Spinner /> : items.length === 0 ? <Empty title="All caught up." /> : (
          <ul className="flex flex-col">
            {items.map(it => (
              <li key={it.id} className="flex items-center gap-3 border-b border-line py-3">
                <Thumb image={it.image} title={it.title} kind={it.kind} size={60} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{it.title}</span>
                  <span className="block truncate text-[13px] text-mute">{[it.creator, KIND_LABEL[it.kind], it.handle && `@${it.handle}`].filter(Boolean).join(' · ')}</span>
                </span>
                <button onClick={() => decide(it.id, 'reject')} className="h-10 rounded-full border border-line-2 px-3 text-[13px] font-semibold">No</button>
                <button onClick={() => decide(it.id, 'approve')} className="h-10 rounded-full bg-paper px-3 text-[13px] font-bold text-ink">Add</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FORMS, SKINS, type FormatId, type SkinId } from '../../../shared/forms';
import type { List } from '../../../shared/types';
import { Card } from '../components/Card';
import { api, errText } from '../lib/api';
import { sampleCard } from '../lib/card';
import { useSession } from '../lib/session';
import { slidesFor } from '../render/draw';
import { Button, Ic, Seg, TopBar } from '../ui';

export default function TemplatePreview() {
  const { id } = useParams();
  const nav = useNavigate();
  const { me, toast } = useSession();
  const form = FORMS.find(f => f.id === id);
  const [skin, setSkin] = useState<SkinId>(form?.skin ?? 'holo');
  const [format, setFormat] = useState<FormatId>('story');
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);
  const data = useMemo(() => (form ? sampleCard(form, { skin }) : null), [form, skin]);
  if (!form || !data) return <TopBar back="/" title="Template not found" />;
  const slides = slidesFor(data);
  const cur = slides[Math.min(slide, slides.length - 1)]!;

  const use = async () => {
    if (!me) { nav(`/signin?next=${encodeURIComponent(`/templates/${form.id}`)}`); return; }
    if (!me.handle) { nav(`/setup?next=${encodeURIComponent(`/templates/${form.id}`)}`); return; }
    setBusy(true);
    try {
      const l = await api<List>('/lists', { body: { form_id: form.id, style: { skin } } });
      nav(`/edit/${l.id}`, { replace: false });
    } catch (e) { toast(errText(e)); setBusy(false); }
  };

  return (
    <div className="flex min-h-dvh flex-col pb-6">
      <TopBar back="/" title={form.name} sub={`${form.category} · ${form.ranked ? 'ranked' : 'list'} · ${slides.length} slides`} />
      <div className="flex flex-1 flex-col px-5">
        <div className="relative mx-auto mt-2 w-full" style={{ maxWidth: format === 'story' ? 252 : 300 }}>
          <div className="overflow-hidden rounded-[18px] shadow-pop">
            <Card data={data} slide={cur} format={format === 'story' ? 'story' : format} animate />
          </div>
          <button onClick={() => setSlide(s => (s - 1 + slides.length) % slides.length)} aria-label="Previous slide" className="absolute inset-y-0 left-0 w-1/3" />
          <button onClick={() => setSlide(s => (s + 1) % slides.length)} aria-label="Next slide" className="absolute inset-y-0 right-0 w-2/3" />
        </div>
        <div className="mt-2.5 flex justify-center gap-1" aria-hidden="true">
          {slides.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-5 bg-paper' : 'w-1.5 bg-line-2'}`} />)}
        </div>

        <div className="mb-2.5 mt-4 flex items-baseline justify-between">
          <h2 className="text-[15px] font-bold">Skin</h2>
          <span className="text-[13px] text-mute">{SKINS.find(s => s.id === skin)?.name}</span>
        </div>
        <div role="radiogroup" aria-label="Skin" className="flex gap-2.5">
          {SKINS.map(s => (
            <button key={s.id} role="radio" aria-checked={s.id === skin} aria-label={s.name} onClick={() => setSkin(s.id)}
              className={`aspect-square flex-1 rounded-2xl border-2 p-[3px] transition ${s.id === skin ? 'border-paper' : 'border-line'}`}>
              <span className="block h-full w-full rounded-[11px]" style={{ background: s.swatch }} />
            </button>
          ))}
        </div>
        <div className="mt-3.5">
          <Seg label="Shape" value={format} onChange={setFormat} options={[{ id: 'story', label: 'Story 9:16' }, { id: 'post', label: 'Post 4:5' }, { id: 'square', label: 'Square' }]} />
        </div>
        <p className="mt-3 text-[13px] leading-snug text-mute">{form.blurb} Every shape comes with it; you pick where to post at the end.</p>
        <div className="mt-auto pt-5"><Button onClick={use} disabled={busy} className="w-full">{busy ? 'Making your copy…' : <>Use this template <Ic.Arrow /></>}</Button></div>
      </div>
    </div>
  );
}

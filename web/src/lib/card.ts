// Turns lists (and forms, for the gallery) into what the renderer draws.
import { defaultStyle, fillYear, formById, type Form, type ItemKind, type Style } from '../../../shared/forms';
import type { List } from '../../../shared/types';
import type { CardData, CardItem } from '../render/draw';

export function listCard(l: List, override?: Partial<Style>): CardData {
  const form = formById(l.form_id);
  return {
    title: l.title, subtitle: l.subtitle, handle: l.owner.handle, category: form.category,
    style: { ...l.style, ...override },
    items: l.items.map(i => ({ title: i.title, creator: i.creator, note: i.note, image: i.image, kind: i.kind })),
  };
}

const SAMPLES: Record<ItemKind, [string, string][]> = {
  book: [['Kin', 'Tayari Jones'], ['Grace', 'Chika Unigwe'], ['Strangers', 'Belle Burden'], ['The Caretaker', 'Marcus Kliewer'], ['A Far-Flung Life', 'M.L. Stedman'], ['Salt Season', 'Ama Owusu'], ['Paper Rivers', 'Lena Ford'], ['Small Mercies', 'J. Ade']],
  music: [['Harbour Lights', 'Low Tide Choir'], ['Night Swim', 'Kola & The Wires'], ['Soft Machine', 'Ada Night'], ['Blue Hour', 'Mirembe'], ['Gold Coast', 'The Tide'], ['Late Bloom', 'Sade Bello'], ['Static', 'Room Nine'], ['Afterglow', 'Juno Park']],
  film: [['Night Bus', 'dir. Ife Morgan'], ['Harbour Town', 'dir. Ada Bello'], ['Paper Moons', 'dir. Sam Okoro'], ['The Long Weekend', 'dir. R. Chen'], ['Last Light', 'dir. Nia Cole'], ['Small Hours', 'dir. Teo Lind'], ['Salt', 'dir. K. Mensah'], ['Undertow', 'dir. Mari Sol']],
  place: [['Lisbon', 'Portugal'], ['Accra', 'Ghana'], ['Mexico City', 'Mexico'], ['Kyoto', 'Japan'], ['Cape Town', 'South Africa'], ['Marrakech', 'Morocco'], ['Seoul', 'South Korea'], ['Lagos', 'Nigeria']],
  food: [['Suya', 'Lagos'], ['Pastel de nata', 'Lisbon'], ['Jollof', 'Accra'], ['Ramen', 'Tokyo'], ['Tacos al pastor', 'Mexico City'], ['Croissant', 'Paris'], ['Bunny chow', 'Durban'], ['Pho', 'Hanoi']],
  other: [['New flat', 'January'], ['First 10k', 'February'], ['Lisbon trip', 'March'], ['Film camera', 'April'], ['Sister’s wedding', 'May'], ['Learned to swim', 'June'], ['Festival', 'July'], ['New job', 'August'], ['Pottery class', 'September'], ['Road trip', 'October'], ['Got a dog', 'November'], ['Home for Christmas', 'December']],
};

/** A form filled with sample picks, for the gallery and the form preview. */
export function sampleCard(f: Form, style?: Partial<Style>, handle = 'adaeze.reads'): CardData {
  const items: CardItem[] = SAMPLES[f.kind].slice(0, f.count).map(([title, creator], i) => ({
    title, creator, image: null, kind: f.kind,
    note: i === 0 ? (f.kind === 'book' ? 'Read it twice in a month.' : f.kind === 'music' ? 'On every train ride.' : 'Still thinking about it.') : null,
  }));
  return { title: fillYear(f.title), subtitle: fillYear(f.subtitle), handle, category: f.category, style: { ...defaultStyle(f), ...style }, items };
}

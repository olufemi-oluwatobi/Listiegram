// The forms (templates), skins, type pairings, layouts and output sizes. Shared by the Worker and the app,
// so a list saved by one version always renders the same in the other.

export type ItemKind = 'book' | 'music' | 'film' | 'place' | 'food' | 'other';
export type Category = 'Books' | 'Music' | 'Film' | 'Places' | 'Food' | 'Life' | 'Year in review';
export type SkinId = 'holo' | 'chrome' | 'paper' | 'noir' | 'riso' | 'acid';
export type TypeId = 'poster' | 'editorial' | 'mono';
export type LayoutId = 'ranked' | 'grid' | 'stack' | 'polaroid';

export interface Form {
  id: string;
  name: string;            // shown in the gallery
  category: Category;
  kind: ItemKind;          // what the catalog search opens on
  title: string;           // the big words
  subtitle: string;        // the small italic words; {year} becomes this year
  count: number;           // how many items it asks for
  max: number;
  ranked: boolean;         // counts down #n … #1
  skin: SkinId;
  type: TypeId;
  layout: LayoutId;
  blurb: string;
}

export const CATEGORIES: Category[] = ['Books', 'Music', 'Film', 'Places', 'Food', 'Life', 'Year in review'];

export const FORMS: Form[] = [
  { id: 'top5-books', name: 'Top 5 of the year', category: 'Books', kind: 'book', title: 'Top 5', subtitle: 'books of {year}', count: 5, max: 10, ranked: true, skin: 'holo', type: 'poster', layout: 'ranked', blurb: 'A ranked story with holo foil. The one people screenshot.' },
  { id: 'up-next', name: 'Up next', category: 'Books', kind: 'book', title: 'Up next', subtitle: 'on my reading pile', count: 6, max: 12, ranked: false, skin: 'paper', type: 'editorial', layout: 'grid', blurb: 'A to-read stack. Friends will tell you which to start with.' },
  { id: 'on-repeat', name: 'On repeat', category: 'Music', kind: 'music', title: 'On repeat', subtitle: 'my album rotation', count: 6, max: 12, ranked: false, skin: 'noir', type: 'poster', layout: 'grid', blurb: 'Album covers in a tight grid. Looks like a record shelf.' },
  { id: 'desert-island', name: 'Desert island', category: 'Music', kind: 'music', title: 'Desert island', subtitle: 'five songs, forever', count: 5, max: 5, ranked: true, skin: 'holo', type: 'editorial', layout: 'ranked', blurb: 'Five songs you would keep if you could only keep five.' },
  { id: 'wrecked-me', name: 'Wrecked me', category: 'Film', kind: 'film', title: 'Wrecked me', subtitle: "films I can't shake", count: 5, max: 10, ranked: true, skin: 'riso', type: 'poster', layout: 'ranked', blurb: 'The films that stayed with you, counted down.' },
  { id: 'comfort-watch', name: 'Comfort watch', category: 'Film', kind: 'film', title: 'Comfort watch', subtitle: "on when I'm tired", count: 6, max: 12, ranked: false, skin: 'paper', type: 'editorial', layout: 'polaroid', blurb: 'Pinned-up posters of what you put on again and again.' },
  { id: 'move-here', name: 'Move here', category: 'Places', kind: 'place', title: 'Move here', subtitle: 'cities on my list', count: 5, max: 10, ranked: true, skin: 'acid', type: 'poster', layout: 'ranked', blurb: 'Where you would live next. Add your own photos.' },
  { id: 'been-there', name: 'Been there', category: 'Places', kind: 'place', title: 'Been there', subtitle: 'places that changed me', count: 6, max: 12, ranked: false, skin: 'chrome', type: 'editorial', layout: 'polaroid', blurb: 'Your trips as polaroids. Bring your camera roll.' },
  { id: 'best-bites', name: 'Best bites', category: 'Food', kind: 'food', title: 'Best bites', subtitle: 'what I ate in {year}', count: 6, max: 12, ranked: true, skin: 'paper', type: 'poster', layout: 'grid', blurb: 'The meals worth the trip. Photos from your phone.' },
  { id: 'starter-pack', name: 'Starter pack', category: 'Life', kind: 'other', title: 'Starter pack', subtitle: "if you're new to me", count: 6, max: 9, ranked: false, skin: 'acid', type: 'mono', layout: 'grid', blurb: 'Six things that explain you. Anything goes.' },
  { id: 'top-3', name: 'Top 3, no mercy', category: 'Life', kind: 'other', title: 'Top 3', subtitle: 'anything, ranked', count: 3, max: 3, ranked: true, skin: 'chrome', type: 'poster', layout: 'ranked', blurb: 'Three picks, one winner. Start an argument.' },
  { id: 'my-year', name: 'My year', category: 'Year in review', kind: 'other', title: 'My {year}', subtitle: '12 months, 12 things', count: 12, max: 12, ranked: false, skin: 'holo', type: 'editorial', layout: 'stack', blurb: 'One thing for every month. The year-end post.' },
];

export const formById = (id: string) => FORMS.find(f => f.id === id) ?? FORMS[0]!;
export const fillYear = (s: string, year = new Date().getFullYear()) => s.replace(/\{year\}/g, String(year));

export interface Skin { id: SkinId; name: string; swatch: string; ink: string; soft: string; foil: boolean }
const FOIL = 'conic-gradient(from 200deg at 35% 40%,#ff9ad5,#ffd59a,#c9ff9e,#8fe9ff,#b9a4ff,#ff9ad5)';
export const SKINS: Skin[] = [
  { id: 'holo', name: 'Holo foil', swatch: FOIL, ink: '#0d0c14', soft: 'rgba(13,12,20,.62)', foil: true },
  { id: 'chrome', name: 'Chrome', swatch: 'linear-gradient(160deg,#f7f7fa,#9a9aa8 40%,#ececf2 55%,#6d6d7a)', ink: '#0d0c14', soft: 'rgba(13,12,20,.62)', foil: true },
  { id: 'paper', name: 'Paper', swatch: '#f4f1ea', ink: '#0d0c14', soft: 'rgba(13,12,20,.58)', foil: false },
  { id: 'noir', name: 'Noir', swatch: '#14121d', ink: '#f4f1ea', soft: 'rgba(244,241,234,.62)', foil: false },
  { id: 'riso', name: 'Riso', swatch: '#ff9ad5', ink: '#1b2a8f', soft: 'rgba(27,42,143,.7)', foil: false },
  { id: 'acid', name: 'Acid', swatch: '#c9ff9e', ink: '#0d0c14', soft: 'rgba(13,12,20,.62)', foil: false },
];
export const skinById = (id: string) => SKINS.find(s => s.id === id) ?? SKINS[0]!;
export const FOIL_CSS = FOIL;

export const TYPES: { id: TypeId; name: string; display: string; css: string }[] = [
  { id: 'poster', name: 'Poster', display: 'Anton', css: "font-family:Anton,sans-serif;text-transform:uppercase" },
  { id: 'editorial', name: 'Editorial', display: 'Instrument Serif', css: "font-family:'Instrument Serif',serif;font-style:italic" },
  { id: 'mono', name: 'Mono', display: 'Space Mono', css: "font-family:'Space Mono',monospace;text-transform:uppercase" },
];
export const LAYOUTS: { id: LayoutId; name: string }[] = [
  { id: 'ranked', name: 'Ranked' }, { id: 'grid', name: 'Grid' }, { id: 'stack', name: 'Stack' }, { id: 'polaroid', name: 'Polaroid' },
];

export interface Style { skin: SkinId; type: TypeId; layout: LayoutId; shine: number; notes: boolean; stamp: boolean; remix: boolean; ranked: boolean }
export const defaultStyle = (f: Form): Style => ({ skin: f.skin, type: f.type, layout: f.layout, shine: 70, notes: true, stamp: true, remix: true, ranked: f.ranked });

export type FormatId = 'story' | 'post' | 'square' | 'og';
export const SIZES: Record<FormatId, [number, number]> = { story: [1080, 1920], post: [1080, 1350], square: [1080, 1080], og: [1200, 630] };

export const KIND_LABEL: Record<ItemKind, string> = { book: 'Book', music: 'Music', film: 'Film', place: 'Place', food: 'Food', other: 'Other' };

/** The template's big words for a list of n items: "Top 5" becomes "Top 3" when three are picked. */
export function titleFor(f: Form, n: number): string {
  const t = fillYear(f.title);
  return /^top \d+$/i.test(t) && n > 0 ? `Top ${n}` : t;
}

/** The template a fresh list starts in, from what was picked: the most common kind decides. */
const START: Record<ItemKind, string[]> = {
  book: ['top5-books', 'up-next'], music: ['on-repeat', 'desert-island'], film: ['wrecked-me', 'comfort-watch'],
  place: ['move-here', 'been-there'], food: ['best-bites'], other: ['starter-pack', 'my-year'],
};
export function pickTemplate(kinds: ItemKind[]): Form {
  const n = kinds.length;
  const tally = new Map<ItemKind, number>();
  for (const k of kinds) tally.set(k, (tally.get(k) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
  // a mix of kinds (no kind is most of the list) is a starter pack
  const kind: ItemKind = !top ? 'book' : top[1] * 2 > n || tally.size === 1 ? top[0] : 'other';
  const fits = [...START[kind], 'starter-pack', 'my-year'].map(formById).find(f => f.max >= n);
  return fits ?? formById('my-year');
}

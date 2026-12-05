import type { ItemKind, Style } from './forms';

export interface ApiError { error: string; code: string }

export interface UserLite { id: string; handle: string | null; name: string | null; avatar: string | null }
export interface Me extends UserLite { email: string; role: 'user' | 'admin'; bio: string | null; guest: boolean }

/** A thing in the catalog (a book, album, film, place …) or one a person added themselves. */
export interface CatalogItem {
  id: string | null;        // null for a search result not saved yet
  kind: ItemKind;
  title: string;
  creator: string | null;   // author, artist, director, country …
  year: number | null;
  image: string | null;     // same-origin URL, safe to draw on a canvas
  source: string;           // openlibrary · itunes · photon · user
  source_id: string;
  detail: string | null;    // "Album · 11 songs", "Novel"
}

export interface ListItem {
  id: string;
  position: number;
  item_id: string | null;
  kind: ItemKind;
  title: string;
  creator: string | null;
  note: string | null;
  image: string | null;     // same-origin URL
}

export interface List {
  id: string;
  slug: string;
  form_id: string;
  title: string;
  subtitle: string;
  style: Style;
  status: 'draft' | 'published';
  owner: UserLite;
  remix_of: { id: string; title: string; subtitle: string; slug: string; handle: string | null } | null;
  items: ListItem[];
  views: number;
  copies: number;
  saves: number;
  saved: boolean;           // by the viewer
  mine: boolean;
  cover: string | null;     // the summary card image, for link previews
  published_at: number | null;
  updated_at: number;
}

export interface ListCard {
  id: string; slug: string; form_id: string; title: string; subtitle: string; style: Style; status: 'draft' | 'published';
  owner: UserLite; covers: (string | null)[]; count: number; copies: number; saves: number; updated_at: number; published_at: number | null; cover: string | null;
}

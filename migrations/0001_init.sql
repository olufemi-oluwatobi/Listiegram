-- Listiegram: people, sign-in, the item catalog, lists and saves.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  handle TEXT UNIQUE,                 -- chosen after the first sign-in; lower case
  name TEXT,
  bio TEXT,
  avatar_key TEXT,                    -- R2 key
  role TEXT NOT NULL DEFAULT 'user',  -- user | admin
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  last_active_at INTEGER
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  sends INTEGER NOT NULL DEFAULT 1
);

-- The catalog: everything anyone has put on a list, from a search source or added by hand.
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                 -- book | music | film | place | food | other
  title TEXT NOT NULL,
  creator TEXT,
  year INTEGER,
  detail TEXT,
  image TEXT,                         -- https://… (a source's cover) or r2:<key> (an upload)
  source TEXT NOT NULL,               -- openlibrary | itunes | photon | user
  source_id TEXT NOT NULL,
  public INTEGER NOT NULL DEFAULT 1,  -- user items are public only when their owner suggests them
  created_by TEXT,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (source, source_id)
);
CREATE INDEX items_kind_uses ON items(kind, public, uses DESC);
CREATE INDEX items_title ON items(title COLLATE NOCASE);

CREATE TABLE lists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  form_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL,                -- JSON (shared/forms.ts Style)
  status TEXT NOT NULL DEFAULT 'draft',
  remix_of TEXT REFERENCES lists(id) ON DELETE SET NULL,
  cover_key TEXT,                     -- the summary card, uploaded by the app when it publishes
  views INTEGER NOT NULL DEFAULT 0,
  copies INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  published_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, slug)
);
CREATE INDEX lists_public ON lists(status, published_at DESC);
CREATE INDEX lists_user ON lists(user_id, updated_at DESC);

CREATE TABLE list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  creator TEXT,
  note TEXT,
  image TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX list_items_list ON list_items(list_id, position);

CREATE TABLE saves (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, list_id)
);

CREATE TABLE uploads (
  key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX uploads_user ON uploads(user_id, created_at);

# Listiegram

**Consume. Curate. Share.** Lists of the best things on the net. Search for anything (books, songs, films, places), pick a few, and hit Next, or start from a template (Top 5 books, album rotation, films that wrecked you, cities, a year in 12), fill it from the catalog or your own photos, style it, and ship it as a Reel, TikTok, Short, story set, carousel, post, WhatsApp status or a link anyone can copy.

One Cloudflare Worker serves everything:

- **The app** (`web/`): React, Vite and Tailwind, built to `dist/`.
- **The API** (`worker/`, at `/api/*`): Hono, with D1 for data and R2 for photos.
- **Share pages** (`/@handle` and `/@handle/list`): the app, with link-preview tags filled in so pasted links show the card.

## How it fits together

| Part | Where |
|---|---|
| Templates (called forms in the code), skins, type, layouts, output sizes | `shared/forms.ts` (shared by app and Worker) |
| Card renderer: one Canvas 2D painter for the live card, PNGs and every video frame | `web/src/render/draw.ts` |
| Holo foil: thin-film WebGL2 shader, with a CSS-like gradient fallback | `web/src/render/foil.ts` |
| Exports: PNG per slide; MP4 (H.264) encoded in the browser with WebCodecs, falling back to MediaRecorder | `web/src/render/export.ts` |
| Catalog search: our own items first, then Open Library (books), iTunes Search (music, film, TV), Photon/OpenStreetMap (places) | `worker/lib/catalog.ts` |
| Cover images from those sources go through `/api/img` so they can be drawn on a canvas and exported | `worker/routes/media.ts` |
| Sign-in: email + 6-digit code (Resend) | `worker/lib/auth.ts`, `worker/lib/email.ts` |
| Schema: migrates itself on first request (a Durable Object runs `migrations/` once) | `worker/do/schema.ts` |

Videos are made without sound on purpose: people add a licensed track inside TikTok, Instagram or YouTube when they post.

## Screens

Start-a-list search (multi-select, Next) or templates gallery → template preview (skin, shape) → editor (switch template any time) (title, items, drag to reorder, notes, photos) → catalog sheet (Books, Music, Film, Places, Food, Other) or add your own (photo + crop) → style (skin, shine, type, layout, what's on the card) → ship it (video, images, link). Plus the public list player with **Copy this list**, profiles (lists, drafts, saved), Explore, sign-in, profile setup, and an admin queue for catalog suggestions.

## Run it locally

```bash
npm install
npm run build:web            # the Worker serves dist/
npm run dev                  # http://localhost:8787 (local D1 and R2; sign-in codes are shown on screen)
npm run dev:web              # optional: Vite with hot reload on :5173, proxying /api to :8787
npm test                     # end-to-end API checks against :8787
```

Local mode (`--env local`) uses `EMAIL_MODE=show` (the code comes back in the response) and `CATALOG_MODE=fixture` (offline search results).

See [DEPLOY.md](DEPLOY.md) to put it on Cloudflare.

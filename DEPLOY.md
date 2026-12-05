# Deploying Listiegram on Cloudflare

Everything is one Worker. The first deploy creates the D1 database (`listiegram`) and the R2 bucket (`listiegram-media`) by name, and the Worker creates its own tables on its first request.

## 1. Connect the repo (once)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** → pick `olufemi-oluwatobi/listiegram`.
2. Build settings:
   - Build command: *(leave empty)*. `wrangler deploy` runs `npm run build:web` itself (see `build` in `wrangler.jsonc`).
   - Deploy command: `npx wrangler deploy`
   - Root directory: `/`
3. Save and deploy. Every push to `main` deploys again.

## 2. Secrets

Worker → **Settings** → **Variables and secrets** → add a secret:

- `RESEND_API_KEY`: the Resend key (the same one Vana's Bay uses works).

## 3. Variables (already in `wrangler.jsonc`, change as needed)

| Name | Now | What it does |
|---|---|---|
| `EMAIL_FROM` | `Listiegram <listiegram@vanasbay.living>` | Sender for sign-in codes. Must be on a domain verified in Resend. Change it when Listiegram has its own domain. |
| `ADMIN_EMAILS` | `olufemiotosin@gmail.com` | These people get the admin role (catalog suggestion queue at `/admin`). |
| `EMAIL_MODE` | `resend` | `show` returns codes on screen (local only). |
| `CATALOG_MODE` | `live` | `fixture` gives offline search results (tests). |

## 4. Domain

Live at **listiegram.xyz** and **www.listiegram.xyz** (`routes` in `wrangler.jsonc`). The zone must be in this Cloudflare account; the deploy creates the DNS records itself.

To send sign-in emails from the domain, verify listiegram.xyz in Resend, then set `EMAIL_FROM` to e.g. `Listiegram <hello@listiegram.xyz>`.

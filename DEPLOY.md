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

## 4. A domain (optional)

To serve it on its own domain, add the zone to this Cloudflare account and add to `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "listiegram.com", "custom_domain": true }]
```

Then update `EMAIL_FROM` to an address on that domain (verify it in Resend first).

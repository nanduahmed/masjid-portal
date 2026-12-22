# Deploying Masjid Finance Portal

The portal is split into two hosted pieces:

| Piece | Platform | Configuration |
| --- | --- | --- |
| FastAPI backend (`python-accounting` + PostgreSQL) | **Neon Python Function** `api` | `neon.ts`, `backend/pyproject.toml`, `backend/uv.lock` |
| React/Vite frontend (static SPA) | **Cloudflare Workers Static Assets** | `wrangler.jsonc`, `frontend/dist` |
| Database + private receipts bucket | **Neon Postgres + Neon Object Storage** | branch `production` (`br-billowing-block-bnjesvro`) |

Neon Functions run backend code only; they do not host static websites. The Vite build is therefore published as static assets on Cloudflare Workers (free `workers.dev` URL or a custom domain).

## Current deployment

- API Function: <https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech/>
  - `GET /api/health` -> `200 {"ok":true}`
- Frontend preview: <https://masjid-finance-portal.rhinestone-mice.workers.dev>
  - This was published without a Cloudflare login using `wrangler deploy --temporary`. Temporary previews must be claimed from the claim URL printed by the command (or redeployed permanently after `npx wrangler login`).
- `CORS_ORIGINS` in `.env` includes the frontend preview origin.

## One-time setup

Requirements: Neon CLI authenticated (`neon me`), Node 20+, and a Neon project linked in this directory (`.neon` is present locally; if missing run `neon link`).

1. Install root tooling (includes Wrangler):

   ```bash
   npm install
   ```

2. Fill `.env` from `.env.example`. Required by `neon.ts`:

   - `ADMIN_TOKEN` — portal sign-in token; keep it long and private.
   - `LEDGER_HASH_SALT` — **never change after posting begins**.
   - `MASJID_NAME` — optional config value.
   - `CORS_ORIGINS` — comma-separated browser origins allowed to call the API, e.g.
     `http://localhost:5173,http://127.0.0.1:5173,https://<your-frontend-origin>`.
   - `CLOUDINARY_*` — optional; bill photos are not required.
   - `DATABASE_URL` and `AWS_*` Object Storage credentials are stored in `.env` for local development; Neon injects the branch values into the Function at runtime.

3. For a permanent Cloudflare deployment, authenticate Wrangler once:

   ```bash
   npx wrangler login
   ```

   Without a Cloudflare account/login, `wrangler deploy --temporary` publishes an immediately usable preview URL that expires unless claimed.

## Deploy commands

Run from the repository root:

```bash
# 1. Deploy the Neon API Function and branch services (bucket + Function)
npm run deploy:api
# equivalent: neon deploy --env .env --no-env-pull

# 2. Build the frontend with VITE_API_BASE pointing at the Function and publish to Cloudflare
npm run deploy:frontend

# Or do both in one command
npm run deploy

# Build frontend/dist only, without publishing
npm run build:frontend
```

`deploy-neon.mjs` automatically reads the deployed Function URL with
`neon functions get api -o json`, builds the SPA with `VITE_API_BASE=<Function URL>`,
and runs `wrangler deploy`.

Useful flags:

```bash
node scripts/deploy-neon.mjs --api-only
node scripts/deploy-neon.mjs --frontend-only
node scripts/deploy-neon.mjs --no-publish          # API deploy + frontend build only
node scripts/deploy-neon.mjs --temporary           # temporary Cloudflare preview
node scripts/deploy-neon.mjs --env-file .env.prod
node scripts/deploy-frontend.mjs --build-only --api-url https://<function-url>
node scripts/deploy-frontend.mjs --temporary
FRONTEND_ORIGIN=https://app.example.com node scripts/deploy-neon.mjs --api-only
```

`--no-env-pull` is intentional: it stops Neon from overwriting the local `.env` while still uploading
the secrets/config declared in `neon.ts`.

## Frontend origin and CORS

Because the frontend is on Cloudflare and the API is on Neon, cross-origin requests are used.
After the frontend URL is known, add it to `CORS_ORIGINS` in `.env`:

```dotenv
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,https://masjid-finance-portal.<subdomain>.workers.dev
```

Then redeploy the API so the new value reaches the Function:

```bash
npm run deploy:api
```

Alternatively pass it for a single deploy without editing `.env`:

```bash
FRONTEND_ORIGIN=https://masjid-finance-portal.<subdomain>.workers.dev npm run deploy:api
```

Re-run the frontend build/deploy only when `VITE_API_BASE` changes; the API URL is
`https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech`.

## Checking the deployment

```bash
curl https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech/api/health
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech/api/settings
```

The frontend sign-in screen accepts `ADMIN_TOKEN`; API requests send
`Authorization: Bearer <token>` (and the frontend also includes `X-Admin-Token` for compatibility).

## Local development

```bash
# Terminal 1: API with local .env
uvicorn app.main:app --app-dir backend --reload --env-file .env --host 0.0.0.0 --port 8000

# Terminal 2: Vite dev server (proxies /api to http://127.0.0.1:8000)
cd frontend
npm run dev
```

To point the local Vite dev server at the deployed Neon Function instead, set
`VITE_API_BASE=https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech`
in `frontend/.env.local` and ensure `http://localhost:5173` is in `CORS_ORIGINS`.

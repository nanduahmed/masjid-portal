# Masjid Finance Portal

A mobile-friendly, installable finance portal built around `python-accounting` and PostgreSQL. The accounting library owns the double-entry transactions, ledger, and trial balance. The FastAPI service adds the receipt/voucher workflows, access control, member register, FY counters and unpaid bill tracking.

## Important library pin

The official PyPI `python-accounting==2.1.0` release was not selected because the reviewed release had posting/contribution behaviors that were not safe for this workflow. This project installs the upstream GitHub commit `4c698eab7a29718b200eb7341ef20674ea41ec0c` (PR #84 head on upstream `main`), without a fork and without creating a new upstream commit. It is pinned by SHA in `backend/requirements.txt`; do not change it to `@main` or an unpinned release without repeating the audit and tests.

## Features

- Prominent **Income receipts** and **Expenses receipts** workflows.
- Exact requested chart codes seeded unchanged: `1010`, `1010.1`, `1010.2`, `1020`, `2010`, `3010`, `4010`–`4050`, `5010`–`5050`; additional `1030` Cash in Hand – Donation Collections.
- INR formatting; Apr–Mar financial year; receipt (`IR`) and expense (`ER`) FY counters with database row locking.
- Named or anonymous donors, receipt splits, Cash/UPI/Bank, explicit deposit account selection.
- Paid expenses post once; unpaid expenses credit `2010`; partial bill payments debit `2010` and update outstanding balance atomically.
- Member register, searchable voucher list, reversal entries (no hard-delete), summary and library Trial Balance.
- 80G tax-exemption wording is **off**. Receipt template is a plain donation acknowledgement; do not enable 80G claims unless the masjid is eligible and has verified its legal requirements.
- Bill photos are optional. The voucher flow works without Cloudinary. Cloudinary signed private-image integration is an extension point; this version does not yet implement upload/view endpoints.

## Run locally

Prerequisites: Python 3.12+, Node 20+, PostgreSQL 17+.

```bash
cp .env.example .env
# Create a PostgreSQL database and set DATABASE_URL, ADMIN_TOKEN, LEDGER_HASH_SALT.
python -m venv .venv && . .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn app.main:app --app-dir backend --reload --env-file .env --host 0.0.0.0 --port 8000
```

In another terminal:

```bash
cd frontend && npm install && npm run dev
```

Vite serves the React app on port 5173 and proxies `/api` to the local API on port 8000. To target the deployed Neon Function instead, set `VITE_API_BASE=https://br-billowing-block-bnjesvro-api.compute.c-10.us-east-2.aws.neon.tech` in `frontend/.env.local` and add `http://localhost:5173` to `CORS_ORIGINS`. For a full production-style local build, `cd frontend && npm run build`, then run the API with `frontend/dist` available (FastAPI checks `/app/frontend/dist` and `../frontend/dist` relative to `backend/app`, or `FRONTEND_DIST`).

Sign in with the `ADMIN_TOKEN` value. The browser sends it only to `POST /api/auth/login`; the API returns an eight-hour signed Bearer session token for subsequent requests. Configure `ADMIN_TOKEN` on the API service and deploy behind HTTPS. This starter uses one shared admin credential, not per-user accounts or roles.

## Deploy at $0 recurring platform cost (subject to quotas/terms)

See [DEPLOY.md](DEPLOY.md) for the full Neon + Cloudflare deployment guide.

- **Backend**: Neon Python Function `api` declared in `neon.ts`, deployed with `neon deploy --env .env --no-env-pull` (or `npm run deploy:api`). Neon runs the FastAPI app and injects the branch `DATABASE_URL` and Object Storage credentials. The private `receipts` bucket is managed from `neon.ts`.
- **Frontend**: Neon Functions cannot host static websites, so the Vite SPA is published to **Cloudflare Workers Static Assets** using `wrangler.jsonc` (free `workers.dev` URL or a custom domain). `npm run deploy:frontend` builds with `VITE_API_BASE` set to the Neon Function URL and runs `wrangler deploy`; `node scripts/deploy-frontend.mjs --temporary` publishes a temporary preview without a Cloudflare login.
- **One command**: `npm run deploy` deploys the Neon API, verifies `/api/health`, builds the frontend against the Function URL, and publishes it to Cloudflare.
- **CORS**: set `CORS_ORIGINS` in `.env` to include the published frontend origin, then redeploy the API (`npm run deploy:api` or `FRONTEND_ORIGIN=... npm run deploy:api`).
- **Backups**: for backup automation, create a separate **private** GitHub backup repository and configure repository secrets `BACKUP_REPOSITORY`, `BACKUP_TOKEN` (contents write), and `DATABASE_URL` in this app repository. The workflow saves daily custom-format PostgreSQL dumps and prunes files older than 35 days. Private repository storage limits apply; periodically test a restore. Backups in a Git repository are not encrypted at rest by this workflow—restrict access and encrypt separately if required.
- **Alternative single-origin deploy**: `Dockerfile` and `render.yaml` remain for a Render Docker Web Service that serves both the API and compiled frontend from one origin. Render sleeps after inactivity and is not always-on.

$0/month assumes free-tier quotas remain available and sufficient, no paid add-ons/domains/overages are used, and provider terms do not change. Free service limits and availability can change; Render may sleep, Neon has storage/compute limits, Cloudflare/GitHub storage is quota-limited. It is not a service-level guarantee.

## What needs operational verification before live books

- Test with masjid-specific opening balances and reconcile them to a signed trial balance. This starter does **not** yet include the opening balance entry workflow, printed receipt/payment voucher templates, Cloudinary signed upload implementation, or monthly Excel exports.
- Income allocation currently records separate library journal entries for each split line under one companion receipt and transaction. Use one line per receipt unless the split behavior has been verified in your acceptance tests.
- The reversal endpoint is intended for simple postings; verify multi-leg opening/correction entries with the treasurer before production use.
- There is no month-by-month subscription status UI yet; member register is present, and recurring receipts can be recorded as `4010`.
- Add an app-level account bootstrap / password rotation procedure and restore drill before using the portal for official books. Protect and back up the admin token and ledger salt; **never change the ledger salt after posting begins**.
- Keep a separate approval trail for payment authorization, receipts, and statutory filings. Have a qualified local accountant review reporting and controls.

## Architecture

`React + TypeScript + Vite` → `FastAPI` → one SQLAlchemy transaction/session with the pinned `python-accounting` `JournalEntry` / `LineItem` / `Ledger` → Neon PostgreSQL. `Base.metadata.create_all` bootstraps tables on startup. All ledger writes are double-entry JEs; companion voucher records share the same DB transaction. Static frontend can be served by FastAPI or Cloudflare Workers Static Assets.

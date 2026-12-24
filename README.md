# ThinkDSA

Guided DSA practice where students paste a coding problem, understand it in English, Bengali (`বাংলা`), or Hindi (`हिन्दी`), try their own idea, and receive one small hint at a time.

The repository uses a private npm workspace with two independently deployable apps:

- `frontend/` — Next.js App Router UI, React, Tailwind CSS, Zod, TanStack Query, optional lazy-loaded Monaco editor, and Supabase browser client for email OTP auth.
- `backend/` — Standalone Express + TypeScript API, Zod validation, Supabase Auth verification, PostgreSQL RPC transactions, hint-only mentor policy engine, 5-provider AI router with rotation/failover, and SSE streaming with lease recovery.
- `supabase/` — Versioned SQL migrations, local Supabase config (`config.jsonc`), both HTML email OTP templates, and pgTAP permission tests.
- `docs/` — Setup, API contract, AI provider rotation, deployment, and troubleshooting guides.
- `scripts/` — Cross-app dev runner (`run.mjs`), environment diagnostic (`doctor.mjs`), and local env bootstrap (`local-env.mjs`).

## Prerequisites (macOS)

- **Node.js 24 LTS** (`.nvmrc` specifies `24`) and npm
- **Docker Desktop** (required only for running local Supabase Auth, Postgres, and Mailpit)
- **Google Chrome** (used by `npm run test:e2e`)

## Quick Start (macOS)

```bash
# 1. Clean install from the single root lockfile
npm ci

# 2. Option A: Local Supabase + Mailpit (requires Docker Desktop running)
npm run supabase -- start
npm run setup:local

# 2. Option B: Manual env setup (create both files from examples)
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env.local
# Edit both files with your Supabase project URL and keys (never commit them).

# 3. Verify configuration, project alignment, and migrations (never prints secrets)
npm run doctor

# 4. Run frontend (http://localhost:3000) and backend (http://localhost:4000) together
npm start
```

> `npm start` and `npm run dev` launch both workspaces in one terminal, shut them down cleanly together on `Ctrl+C`, and never install packages at startup. For production builds, use `npm run build` and each app's own `npm run start`.

## Runtime Environment Paths

- Frontend (public values only, never secrets): `frontend/.env.local`
- Backend (server-only values including `SUPABASE_SECRET_KEY` and AI provider keys): `backend/.env.local`

In production hosting (Vercel / Render), supply environment variables through the platform dashboard instead of `.env.local` files.

## Migrations (exact order)

1. `supabase/migrations/20261224122516_study.sql`
2. `supabase/migrations/20261224122517_mentor.sql`
3. `supabase/migrations/20261224122518_hardening.sql`

After applying migrations to a hosted project, reload PostgREST's schema cache if needed (`NOTIFY pgrst, 'reload schema';`).

## Email OTP Templates

Both Supabase Auth templates must contain the literal `{{ .Token }}` variable and exclude magic-link URLs:

- Confirm sign up: `supabase/templates/confirmation.html`
- Magic link or OTP: `supabase/templates/magic_link.html`

Local Mailpit inbox when running `npm run supabase -- start`: `http://127.0.0.1:54324`.

## Available Commands

| Command | Purpose |
| --- | --- |
| `npm start` / `npm run dev` | Run frontend (`:3000`) and backend (`:4000`) in one terminal |
| `npm run build` | Build both `frontend` and `backend` workspaces |
| `npm run lint` | Run ESLint across `frontend`, `backend`, `scripts`, and `tests` |
| `npm run typecheck` | Type-check `frontend`, `backend` (src + tests), and `tests` |
| `npm test` | Run unit, policy, provider-rotation, Express, PGlite DB, and DOM UI tests |
| `npm run test:e2e` | Run Playwright/Chrome browser tests (full flow requires local Supabase, Mailpit, and Express) |
| `npm run doctor` | Check env completeness, project match, key safety, and DB table readiness |
| `npm run supabase -- <cmd>` | Run pinned workspace Supabase CLI (`3.7.0`) |
| `npm run setup:local` | Generate `frontend/.env.local` and `backend/.env.local` from local Supabase status |

Per-app production scripts:

- `npm --workspace frontend run build` / `npm --workspace frontend run start`
- `npm --workspace backend run build` / `npm --workspace backend run start`

## Strict vs Generated Guidance & Latency Note

- **Strict curated mode** (default for catalog problems `Lantern walk` and `Museum tickets`, and selectable for custom problems): returns only pre-reviewed, answer-free questions from `backend/src/ai/catalog.ts`. Custom problems in strict mode use generic approved clarification questions without calling AI.
- **Generated reviewed mode** (explicitly opted into on custom problems): sends the minimum relevant problem/message/attempt context to allowed AI providers in `AI_ALLOWED_PROVIDERS`, validates structured JSON output with Zod and deterministic leakage checks, then runs an independent semantic reviewer before committing and streaming a single character. This adds initial latency before text begins streaming and cannot mathematically guarantee zero leakage on arbitrary pasted problems.

## Dashboard Counting Rules

All dashboard metrics are calculated from live PostgreSQL records (`public.study_stats()`):

- **Attempts**: incremented by 1 when a student submits `Review My Logic` or `Find My Mistake` and the turn commits.
- **Solved**: count of conversations marked solved by the student (`status = 'solved'`).
- **Hints used**: sum of server-owned stage advances through stages 1–3 (`0` to `3` per problem; stage 4 asks for attempts/edge cases without adding a hint).
- **Hints / problem**: total hints used divided by total saved problems (`0` when there are no problems).
- **Solved unaided**: count of solved conversations with `hints = 0`.
- **Weekly activity**: count of student user messages (`role = 'user'`) per UTC day over the last 7 days.

## Documentation

- [Setup guide (local Supabase, Mailpit, hosted Auth & Resend SMTP)](docs/setup.md)
- [API contract & SSE streaming protocol](docs/api.md)
- [AI providers, multi-key rotation & spending controls](docs/providers.md)
- [Deployment guide (Vercel & Render)](docs/deployment.md)
- [Troubleshooting](docs/troubleshooting.md)

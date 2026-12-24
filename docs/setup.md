# Setup Guide (Stateless ThinkDSA)

ThinkDSA runs with **no database, no Supabase, and no authentication**. All user data stays in browser `localStorage`.

## Environment Files

- `frontend/.env.local` (public browser values only, never commit):
  - `NEXT_PUBLIC_API_URL=http://localhost:4000`
- `backend/.env.local` (server-only values, never commit):
  - `PORT=4000`
  - `TRUST_PROXY=false` (set `1` on Render)
  - `ALLOWED_ORIGINS=http://localhost:3000`
  - AI provider keys and limits (see [providers.md](providers.md))

If you previously had `SUPABASE_*` or `NEXT_PUBLIC_SUPABASE_*` lines in your local `.env.local` files, they are unused and safe to remove manually.

## Steps

1. Run `npm ci`.
2. Copy `frontend/.env.example` -> `frontend/.env.local` and `backend/.env.example` -> `backend/.env.local`.
3. Paste your AI provider keys into `backend/.env.local`, add those provider names to `AI_ALLOWED_PROVIDERS`, and set positive `AI_CALL_MICROS` and `AI_DAILY_MICROS`.
4. Run `npm run doctor` to verify variable readiness without printing secrets.
5. Run `npm start` and open `http://localhost:3000`.

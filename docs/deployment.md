# Deployment Guide (Vercel + Render)

## Backend on Render

- Build command: `npm ci && npm --workspace backend run build`
- Start command: `npm --workspace backend run start`
- Health check path: `/health`
- Environment variables:
  - `NODE_ENV=production`
  - `TRUST_PROXY=1`
  - `ALLOWED_ORIGINS=https://your-frontend.vercel.app`
  - AI provider keys, `AI_PROVIDER_ORDER`, `AI_ALLOWED_PROVIDERS`, `AI_ROUTE_CONFIG`, `AI_CALL_MICROS`, `AI_DAILY_MICROS`, `OPENROUTER_MAX_PRICE`

Note: route health/circuit-breaker state and daily budget counters live in memory (`MemoryHealth`), so they reset on process restart or redeploy.

## Frontend on Vercel

- Root directory: `frontend` (Install Command `npm --prefix .. ci`, Build Command `npm run build`, Framework `Next.js`) — or repo root with `npm ci && npm --workspace frontend run build` and output `frontend/.next`.
- Environment variables (public only):
  - `NEXT_PUBLIC_API_URL=https://your-backend.onrender.com`

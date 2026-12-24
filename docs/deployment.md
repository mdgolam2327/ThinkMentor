# Deployment Guide (Vercel + Render)

Deploy `frontend/` and `backend/` as two independent services connected to the same hosted Supabase project.

## 1. Hosted Supabase Prerequisites

Complete [docs/setup.md](setup.md) sections 4 first:
- All 3 migrations applied in order (`study.sql`, `mentor.sql`, `hardening.sql`)
- Both HTML OTP templates (`confirmation.html`, `magic_link.html`) installed with `{{ .Token }}`
- Custom SMTP (e.g. Resend) verified and configured in Supabase SMTP settings
- Anonymous sign-ins disabled, email confirmations enabled, 6-digit OTP, 600s expiry, 60s resend
- Rate limits and Turnstile CAPTCHA configured on Supabase Auth

## 2. Backend on Render (Web Service)

- **Repository Root**: repo root (leave Root Directory blank so npm workspaces share the single lockfile)
- **Runtime**: Node `24` (reads `.nvmrc`)
- **Build Command**: `npm ci && npm --workspace backend run build`
- **Start Command**: `npm --workspace backend run start`
- **Health Check Path**: `/health` (returns `200 { "ok": true }` with no secrets)
- **Port Binding**: Express listens on `0.0.0.0` using `process.env.PORT` (Render injects `PORT` automatically).
- **Environment Variables** (set in Render Dashboard, never committed):
  - `NODE_ENV=production`
  - `TRUST_PROXY=1` (important so `express-rate-limit` reads client IPs behind Render's proxy)
  - `ALLOWED_ORIGINS=https://your-frontend.vercel.app` (exact origin, HTTPS, no trailing slash; comma-separate if multiple)
  - `SUPABASE_URL=https://<project-ref>.supabase.co`
  - `SUPABASE_PUBLISHABLE_KEY=<publishable-key>`
  - `SUPABASE_SECRET_KEY=<secret-key>`
  - AI provider variables, `AI_ALLOWED_PROVIDERS`, `AI_PROVIDER_ORDER`, `AI_ROUTE_CONFIG`, `AI_CALL_MICROS`, `AI_DAILY_MICROS`, `OPENROUTER_MAX_PRICE` (see [providers.md](providers.md))

### SSE Streaming Check on Render

After deploy, verify streaming headers are preserved and unbuffered:

```bash
curl -i https://your-backend.onrender.com/health
# Confirm 200 OK, Cache-Control: private, no-store, X-Request-Id header
```

The backend sets `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: private, no-store, no-transform`, and `X-Accel-Buffering: no`, and emits `: heartbeat` every 8 seconds. If using any additional proxy/CDN (such as Cloudflare) in front of the backend, disable response buffering and compression for `/api/mentor/*`.

## 3. Frontend on Vercel

- **Root Directory**: `frontend` (or configure workspace install at repo root!)
  - Recommended with npm workspaces: set Vercel **Install Command** to `npm --prefix .. ci`, **Build Command** to `npm run build`, **Framework Preset** `Next.js` (or keep Root Directory at repo root with Build Command `npm ci && npm --workspace frontend run build` and Output Directory `frontend/.next`).
- **Node.js Version**: `24.x`
- **Environment Variables** (public values only — **never** put `SUPABASE_SECRET_KEY` or AI keys in Vercel):
  - `NEXT_PUBLIC_API_URL=https://your-backend.onrender.com` (HTTPS, no trailing slash)
  - `NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>`
  - `NEXT_PUBLIC_OTP_SECONDS=600`
  - `NEXT_PUBLIC_RESEND_SECONDS=60`
  - `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<public-site-key-if-enabled>`

## 4. Final Post-Deploy Checks

1. Update **Supabase -> Authentication -> URL Configuration**:
   - **Site URL**: `https://your-frontend.vercel.app`
   - **Redirect URLs**: `https://your-frontend.vercel.app/**`
2. Verify CORS: open the deployed frontend in Chrome, confirm requests to `https://your-backend.onrender.com/api/me/bootstrap` succeed with no CORS errors.
3. Verify no localhost URLs exist in production frontend env (`NEXT_PUBLIC_API_URL` uses `https://`).
4. Run an explicitly authorized OTP check with a new inbox and a returning inbox (verifying custom SMTP delivery and numeric `{{ .Token }}` rendering).
5. Confirm `GET /api/me` without Authorization returns `401`.

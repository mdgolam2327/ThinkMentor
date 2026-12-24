# Setup Guide (Local & Hosted)

This guide covers macOS local setup, real email OTP testing with Supabase + Mailpit, hosted Supabase Auth + custom SMTP (Resend worked example), anti-abuse controls, migrations, and environment diagnostics.

## 1. Local Environment Files

Never commit or print real environment files (`.gitignore` excludes `.env*` except `.env.example`).

### `frontend/.env.local` (public browser values only)

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Base URL of the standalone Express backend (use HTTPS in production) |
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` | Supabase project URL (must match backend `SUPABASE_URL`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | *(from Supabase dashboard/CLI)* | Publishable (public) key only — never `sb_secret_` or `service_role` |
| `NEXT_PUBLIC_OTP_SECONDS` | `600` | Display expiry matching Supabase Auth `otp_expiry` (server is authoritative) |
| `NEXT_PUBLIC_RESEND_SECONDS` | `60` | Client cooldown matching Supabase Auth `max_frequency` (server is authoritative) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | *(blank locally)* | Optional Cloudflare Turnstile public site key when CAPTCHA is enabled in Supabase Auth |

### `backend/.env.local` (server-only values)

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Listener port (`process.env.PORT` honored in cloud hosts) |
| `TRUST_PROXY` | `false` | Set to `1` behind a single reverse proxy (e.g. Render) so IP rate limits use client IPs |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated exact origins allowed by CORS (no trailing slashes) |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Must match frontend `NEXT_PUBLIC_SUPABASE_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | *(from Supabase)* | Used for `auth.getUser(token)` and per-request RLS-scoped clients |
| `SUPABASE_SECRET_KEY` | *(from Supabase)* | Used only for narrowly scoped backend RPCs and verified self-account deletion |
| `GEMINI_*`, `OPENROUTER_*`, `CLOUDFLARE_*`, `NVIDIA_NIM_*`, `GPT_OSS_*`, `AI_*` | *(see [providers.md](providers.md))* | Optional AI provider keys, consent allowlist, route config, timeouts, and spending caps |

Missing AI keys do **not** block sign-in, onboarding, profiles, history, or strict curated practice.

## 2. Local Supabase CLI + Mailpit (No External Email Sent)

1. Install and start **Docker Desktop** on macOS.
2. From the repository root:
   ```bash
   npm ci
   npm run supabase -- config validate
   npm run supabase -- start
   ```
3. `supabase/config.jsonc` automatically configures:
   - API port `54321`, Postgres 17 port `54322`, Studio `54323`, Mailpit `54324`
   - `enable_signup: true`, `enable_confirmations: true`, `enable_anonymous_sign_ins: false`
   - `otp_length: 6`, `otp_expiry: 600`, `max_frequency: "60s"`
   - Both HTML OTP templates (`./supabase/templates/confirmation.html` and `./supabase/templates/magic_link.html`)
4. Apply migrations in order (automatic on fresh `supabase start`, or reset locally with):
   ```bash
   npm run supabase -- db reset
   ```
   Migration order:
   1. `supabase/migrations/20261224122516_study.sql`
   2. `supabase/migrations/20261224122517_mentor.sql`
   3. `supabase/migrations/20261224122518_hardening.sql`
5. Generate both local env files (refuses to overwrite existing `.env.local` files):
   ```bash
   npm run setup:local
   ```
6. Run diagnostics:
   ```bash
   npm run doctor
   ```
7. Start both apps with `npm start` and open `http://localhost:3000`.
8. Request a code on `/login`, then read the real 6-digit OTP email in Mailpit at `http://127.0.0.1:54324` for both a **new** user (`Confirm your ThinkDSA email`) and a **returning** user (`Your ThinkDSA sign-in code`).

## 3. Running Database Permission Tests

With local Postgres running (Docker):

```bash
npm run supabase -- test db
```

This runs `supabase/tests/permissions.test.sql` (pgTAP checks across all 10 tables, grants, column update limits, and private RPCs). Without Docker, `npm test` also verifies migrations, RLS, leased turns, budgets, and `private.student()` inside isolated in-memory PGlite.

## 4. Hosted Supabase Setup Checklist

1. Create a Supabase project and note its **Project URL**, **Publishable key**, and **Secret key** (server-only).
2. Apply migrations in exact order via `supabase link` + `supabase db push` or the SQL Editor:
   - `20261224122516_study.sql`
   - `20261224122517_mentor.sql`
   - `20261224122518_hardening.sql`
   Then reload the schema cache if prompted: `NOTIFY pgrst, 'reload schema';`.
3. Verify Data API security settings:
   - Confirm only `public` is exposed (`private` schema is never exposed).
   - Confirm anonymous sign-ins are **disabled**.
4. Configure **Authentication -> Providers -> Email**:
   - Enable Email provider.
   - Enable email signups and **Confirm email**.
   - Set **Email OTP length** to `6`.
   - Set **Email OTP expiration** to `600` seconds (10 minutes).
   - Set **Minimum interval per user** / resend cooldown to `60` seconds.
5. Configure **Authentication -> Email Templates** for **both** templates:
   - **Confirm sign up**: copy the full HTML from `supabase/templates/confirmation.html` (must contain literal `{{ .Token }}`, no confirmation URL).
   - **Magic Link** (OTP): copy the full HTML from `supabase/templates/magic_link.html` (must contain literal `{{ .Token }}`, no sign-in link).
6. Configure **Authentication -> URL Configuration**:
   - **Site URL**: your deployed frontend HTTPS origin (e.g. `https://thinkdsa.vercel.app`).
   - **Redirect URLs**: exact allowlist only (e.g. `https://thinkdsa.vercel.app/**`, plus `http://localhost:3000` only if testing locally against that project).
7. Configure **Custom SMTP** (built-in Supabase email is strictly rate-limited and intended only for initial development/authorized project team addresses):
   - **Worked example — Resend**:
     1. Add and verify your sending domain in Resend (add the exact SPF, DKIM, and DMARC DNS records Resend provides and wait until status is **Verified**).
     2. Create a sending-only API key in Resend scoped to that domain.
     3. In **Supabase -> Authentication -> Emails -> SMTP Settings**:
        - Enable Custom SMTP
        - Sender email: an address on your verified domain (e.g. `no-reply@your-verified-domain.example`)
        - Sender name: `ThinkDSA`
        - Host: `smtp.resend.com`
        - Port: `465`
        - Username: `resend`
        - Password: paste the Resend sending credential **only inside Supabase SMTP settings** (never put it in `frontend/` or `backend/` env files or Git).
     4. Check delivery/bounce logs in **Resend -> Logs** and **Supabase -> Authentication -> Logs**.
8. Configure **Rate Limits & CAPTCHA (Email Abuse Control)**:
   - Because browser OTP requests call Supabase Auth directly (bypassing Express), enable abuse controls directly at the Supabase Auth endpoint:
     - Review **Authentication -> Rate Limits** (emails sent per hour, OTP verifications).
     - Enable **Cloudflare Turnstile** in **Authentication -> Attack Protection** (paste Turnstile secret key only in Supabase) and set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in `frontend/.env.local` / Vercel.
9. Run `npm run doctor` with your hosted URL/keys set in env (or temporarily in local files without committing).

## 5. Browser Testing Notes

- `npm run test:e2e` launches Google Chrome via `playwright-core`.
- Test 1 (`Chrome public landing page and login at desktop and mobile widths`) requires only the frontend server on `http://localhost:3000`.
- Test 2 (`Local Supabase and Mailpit...`) requires local Supabase (`54321`), Mailpit (`54324`), Express (`4000`), and Next.js (`3000`) all running locally. It never targets hosted projects.

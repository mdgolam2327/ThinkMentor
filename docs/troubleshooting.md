# Troubleshooting

## 1. Environment & Doctor Diagnostics

Run `npm run doctor` from the repo root. It never prints secret values.

| Symptom | Cause & Fix |
| --- | --- |
| `Missing NEXT_PUBLIC_...` or `Missing SUPABASE_...` | Copy `.env.example` to `frontend/.env.local` and `backend/.env.local`, fill values, restart apps. |
| `Supabase project or publishable key mismatch` | `frontend/.env.local` and `backend/.env.local` point to different projects or keys. Align both to the same Supabase project. |
| `Unsafe public key` | A secret (`sb_secret_...` or `SUPABASE_SECRET_KEY`) was placed in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Remove immediately and rotate the key in Supabase. |
| `... missing. Apply migrations in order and reload PostgREST.` | Apply `study.sql`, `mentor.sql`, and `hardening.sql` in order, then run `NOTIFY pgrst, 'reload schema';`. |
| `... offline` | Local Docker/Supabase isn't running, or URL/firewall blocks access. Start Docker and run `npm run supabase -- start`. |
| `Generated guidance disabled` | Expected until both `AI_ALLOWED_PROVIDERS` is non-empty AND `AI_CALL_MICROS > 0` and `AI_DAILY_MICROS > 0`. Login, profiles, history, and strict mode still work. |

## 2. Email OTP & Auth

- **No email arrives locally**: run `npm run supabase -- status`, confirm Mailpit is reachable at `http://127.0.0.1:54324`. Local Supabase never sends real external mail.
- **Email contains a link instead of a 6-digit code**: check **both** `Confirm sign up` and `Magic Link` templates in Supabase Dashboard. Both must contain literal `{{ .Token }}` and no confirmation URL.
- **429 / resend button disabled after reload**: cooldown is persisted in `localStorage` (`resend`) and enforced server-side (`60s` + hourly limits). Wait for the timer to expire.
- **Hosted email fails or only reaches team emails**: Supabase's built-in mailer is restricted. Configure verified custom SMTP (e.g. Resend) in Supabase SMTP Settings — see [setup.md](setup.md).
- **Anti-abuse check fails to load**: check `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and allow `challenges.cloudflare.com` in network/adblockers, or leave the key blank if Turnstile is disabled in Supabase.
- **Account deletion fails with `reauth`**: deletion requires a fresh OTP session verified after clicking "Begin account deletion" (within 5 minutes of OTP and 10 minutes of starting deletion).

## 3. CORS, Backend Sleeping & Streaming

- **`403 Origin not allowed`**: add the exact frontend origin (scheme + host + port, no trailing slash) to `ALLOWED_ORIGINS` in `backend/.env.local` (or Render dashboard) and restart backend.
- **Sleeping free-tier backend**: the first request may take a moment or time out. ThinkDSA preserves your Supabase session on network errors, 403s, or 503s — retry without signing out.
- **Streaming disconnects or buffers**: ensure any reverse proxy preserves `X-Accel-Buffering: no` and `Cache-Control: no-transform`. The client automatically resumes via `POST /api/mentor/resume` from the last acknowledged chunk ID.
- **Duplicate/conflicting request `409`**: wait for the active turn on that conversation to finish, cancel it, or start a fresh turn. Reloading attaches to an in-flight turn.

## 4. AI Providers & Monaco

- **Redacted `AI route unavailable ...` warning**: check key formatting (single/CSV/JSON array), model ID validity, `CLOUDFLARE_ACCOUNT_ID` (32 hex chars) pairing, or quota replenishment in the provider dashboard.
- **Strict mode doesn't debug code**: by design. Select **Generated · AI review** when creating a custom problem (with at least one allowed provider configured).
- **Monaco assets unavailable warning**: `monaco-editor` is an optional dependency. Run `npm ci` with network access (without `--omit=optional`) to enable Monaco; otherwise the Code tab cleanly falls back to a plain textarea editor without losing drafts.

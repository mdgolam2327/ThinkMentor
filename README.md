# ThinkMentor (Stateless Local-Storage Edition)

A stateless AI study mentor serving **all students** across two distinct tracks:
- **Technical** (`Python`, `Java`, `C++`, `JavaScript`, `Auto`): coding, DSA, debugging, algorithms, and CS theory.
- **Non-Technical** (`Mathematics`, `Physics`, `Chemistry`, `General`, `Auto`): step-by-step academic and science problem solving.

In **Hint & Explain Mode**, the mentor never reveals the final answer, full code, worked derivation, or balanced chemical equation (enforced by `promptBuilder.ts`, `leakGuard.ts`, stripped `internal_scratchpad`, and an independent reviewer pass). **Answer Mode** provides full solutions only after explicit user confirmation.

There is **no database, no login/account, no Supabase, and no server-side chat history**. All chats, pinned problem, track/subject selection, code drafts, notes, and hint counts are stored temporarily in browser `localStorage` only.

## Architecture

- `frontend/` — Next.js App Router, React, Tailwind CSS, Zod, optional lazy-loaded Monaco editor (plain-text fallback). Separate `localStorage` keys for pinned problem, language, `hintsGiven`, `hintMessages`, and `answerMessages`.
- `backend/` — Standalone Express 5 + TypeScript stateless API with Zod validation, CORS allowlist, rate limiting, `MemoryHealth` circuit breaker/budgets, **Hint & Explain Mode** (`stripScratchpad` + `leakGuard` + independent reviewer), **Answer Mode**, and 5-provider AI fallback rotation (`gemini`, `openrouter`, `cloudflare`, `nvidia_nim`, `groq` via `GPT_OSS_API_KEYS`).
- `scripts/` — `run.mjs` (runs both apps together) and `doctor.mjs` (safe redacted env check).
- `docs/` — Setup, API contract, AI provider rotation, deployment, and troubleshooting.

## Quick Start

```bash
# 1. Install dependencies
npm ci

# 2. Configure local env files from examples (do not commit .env.local files)
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env.local
# Add your AI provider keys, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS, and AI_DAILY_MICROS in backend/.env.local

# 3. Check config (never prints secrets)
npm run doctor

# 4. Run frontend (http://localhost:3000) and backend (http://localhost:4000)
npm start
```

## Available Commands

| Command | Purpose |
| --- | --- |
| `npm start` / `npm run dev` | Run frontend (`:3000`) and backend (`:4000`) together |
| `npm run build` | Production build for both `frontend/` and `backend/` |
| `npm run lint` | Run ESLint across `frontend`, `backend`, `scripts`, and `tests` |
| `npm run typecheck` | Type-check `frontend`, `backend` (src + tests), and `tests` |
| `npm test` | Run backend API, LeakGuard/mentor, provider-rotation, and DOM UI tests |
| `npm run doctor` | Validate non-secret environment readiness |

Per-app production scripts:
- `npm --workspace frontend run build` / `npm --workspace frontend run start`
- `npm --workspace backend run build` / `npm --workspace backend run start`

## Browser Cache Keys (`localStorage`)

- `dsa_mentor_problem` — pinned problem object
- `dsa_mentor_language` — `"en" | "bn" | "hi"`
- `dsa_mentor_programming` — `"Python" | "C++" | "Java" | "JavaScript" | "Go"`
- `dsa_mentor_hints_given` — non-negative integer (unlimited hints)
- `dsa_mentor_hint_messages` — Hint & Explain Mode chat array (kept separate)
- `dsa_mentor_answer_messages` — Answer Mode chat array (kept separate)
- `dsa_mentor_code` / `dsa_mentor_notes` — local code draft and notes
- `dsa_mentor_notice_accepted` — first-visit local-storage notice flag (`"true"` after clicking **OK**)

## Stateless Backend Endpoints

- `GET /health` -> `{ ok: true }`
- `GET /api/config` -> `{ providers, aiEnabled, catalog }`
- `POST /api/chat/hint` — stateless Hint & Explain Mode (unlimited hints, explain-only, hidden scratchpad stripped, LeakGuard + independent reviewer)
- `POST /api/chat/answer` — stateless Answer Mode (requires `confirmed !== false`)

## Documentation

- [Setup guide](docs/setup.md)
- [API contract](docs/api.md)
- [AI providers & rotation](docs/providers.md)
- [Deployment (Vercel + Render)](docs/deployment.md)
- [Troubleshooting](docs/troubleshooting.md)

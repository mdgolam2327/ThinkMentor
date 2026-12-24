# API Contract & Streaming Protocol

All business endpoints live under `/api` on the standalone Express backend (`backend/`). The Next.js frontend contains no route handlers or server actions for business logic.

## Common Rules

- **Authentication**: every `/api/*` route requires `Authorization: Bearer <supabase-access-token>`. Express verifies the token with `auth.getUser(token)`, requires a verified email (`email_confirmed_at`), rejects anonymous users, and creates an RLS-scoped per-request client. IDs/roles from request bodies are never trusted.
- **Headers**:
  - Responses include `Cache-Control: private, no-store` and `X-Request-Id: <uuid>`.
  - Strict CORS origin allowlist (`ALLOWED_ORIGINS`); disallowed origins receive `403`. `Access-Control-Expose-Headers: X-Request-Id` is enabled on allowed origins.
  - JSON body limit: `100kb` (`inflate: false`).
- **Rate Limits**:
  - Global `/api` IP limit: `600` requests / minute (set `TRUST_PROXY=1` on Render so proxy clients aren't bucketed together).
  - Authenticated `/api` per-user limit: `120` requests / minute.
- **Standard Error Shape**:
  ```json
  {
    "error": {
      "code": "session | email | origin | invalid | conflict | missing | forbidden | rate | schema | auth | database | reauth | revoke | deletion | retry | unavailable | interrupted | offline | setup",
      "message": "Human-readable safe error message",
      "requestId": "00000000-0000-4000-8000-000000000000"
    }
  }
  ```
- **Logging Privacy**: tokens, raw code, email addresses, chat content, and provider bodies are never logged.

## Health Check (unauthenticated)

- `GET /health` -> `200 { "ok": true }` (no secrets; still enforces `ALLOWED_ORIGINS` when an `Origin` header is present).

## Identity, Profile & Deletion

| Method & Path | Body / Query | Response | Notes |
| --- | --- | --- | --- |
| `POST /api/me/bootstrap` | — | `{ profile, preferences, email, catalog, providers }` | Idempotent transaction creating missing `profiles` and `user_preferences` rows for the verified UID. Preserves existing edits and onboarding completion. |
| `GET /api/me` | — | `{ email, profile, preferences }` | Verified read-only email from Auth plus stored rows. |
| `PUT /api/me/onboard` | `{ display_name, experience, programming, language, detail, topics, personalize, memory }` | `{ profile, preferences }` | Sets `completed_at` atomically once; subsequent calls preserve existing completed profile. |
| `PUT /api/me/profile` | same as onboard | `{ profile, preferences }` | Updates editable profile and preferences. |
| `PUT /api/me/preferences` | `{ programming, language, detail, topics, personalize, memory }` | `{ profile, preferences }` | Updates learning preferences/memory only. |
| `POST /api/me/reauth` | — | `{ ok: true }` | Records current `session_id` and UTC start time in backend-only `deletion_checks`. |
| `DELETE /api/me` | `{ confirm: "DELETE" }` | `{ ok: true }` | Requires a **new** OTP-verified session (`session_id !== prior_session`, `amr` OTP timestamp within 5 min and after `reauth` start within 10 min). Globally revokes sessions, then deletes the current Auth user (cascading all owned rows). Never accepts a target UID. |

Validated field enums:
- `experience`: `"New" | "Practicing" | "Advanced"`
- `programming`: `"Python" | "C++" | "Java" | "JavaScript" | "Go"`
- `language`: `"en" | "bn" | "hi"`
- `detail`: `"Short" | "Detailed"`
- `topics`: up to 8 from `"Arrays" | "Strings" | "Trees" | "Graphs" | "Sorting" | "Recursion" | "Math" | "Dynamic programming"`
- `memory`: string up to `500` chars (only sent to AI when `personalize: true` and mode is `generated`)

## Study Workspace & Progress

| Method & Path | Body / Query | Response | Notes |
| --- | --- | --- | --- |
| `GET /api/progress` | — | `{ problems, attempts, solved, independent, hints, weekly: number[7] }` | Computed from live DB records via `study_stats()` under caller RLS. |
| `GET /api/conversations` | `?page=0&q=` | `{ rows: Conversation[], more: boolean }` | Paginated (20/page), case-insensitive title search with LIKE wildcard escaping. |
| `POST /api/conversations` | `{ id, catalog: "lanterns" \| "tickets" }` OR `{ id, title, problem, difficulty, mode: "strict" \| "generated" }` | `Conversation` | Idempotent by client UUID `id` for same owner/problem/mode. |
| `GET /api/conversations/:id` | — | `Conversation & { learning_progress, last }` | Includes latest `mentor_requests` status for reconnect recovery. |
| `PATCH /api/conversations/:id` | `{ title?, notes?, code?, draft? }` | `{ id }` | Column-granted RLS update only; cannot alter `owner`, `stage`, `mode`, `revision`, or `status`. |
| `DELETE /api/conversations/:id` | — | `{ id }` | Deletes owned conversation and cascaded rows. |
| `GET /api/conversations/:id/messages` | `?page=0` | `Message[]` | Paginated (100/page) ordered descending by `seq`, including owner `feedback`. |
| `PUT /api/conversations/:id/solved` | `{ solved: boolean }` | `Conversation` | Atomically updates `conversations.status` and `learning_progress.solved(_at)`. |
| `PUT /api/feedback` | `{ message_id, helpful, revealed, note? }` | `{ ok: true }` | Scoped to owned assistant messages only; unique per `(owner, message_id)`. |

## Authenticated Mentor SSE Streaming

| Method & Path | Body | Notes |
| --- | --- | --- |
| `POST /api/mentor/turn` | `{ conversation, request, action, content, retry? }` | Atomically claims `request` UUID with input fingerprint before opening SSE. Rejects conflicting fingerprint reuse or concurrent running turns with `409`. |
| `POST /api/mentor/resume` | `{ conversation, request, after? }` | Re-verifies ownership, waits/recovers expired leases (`75s`), and replays committed chunks strictly after `after`. Never re-runs generation for a committed reply. |
| `POST /api/mentor/cancel` | `{ conversation, request, after? }` | Marks running request `cancelled` and aborts active upstream provider signal. Returns `{ ok: true }`. |

`action` values: `"explain" | "simplify" | "next" | "review" | "mistake" | "constraints" | "followup"`. (`review`, `mistake`, and `followup` require non-empty `content` up to `16500` chars.)

### SSE Headers & Events

Response headers:
- `Content-Type: text/event-stream; charset=utf-8`
- `Cache-Control: private, no-store, no-transform`
- `X-Accel-Buffering: no`

Keepalive comment every 8 seconds: `: heartbeat\n\n`.

Ordered events:
1. `event: status` — JSON string status (e.g. `"Understanding your problem"`, `"Checking the hint"`).
2. `id: <1..N>` / `event: chunk` — `{ "text": "<up to 6 grapheme clusters>" }` (Unicode/Bengali/Devanagari safe via `Intl.Segmenter`). Only emitted **after** validation, review, and DB commit.
3. `id: <N+1>` / `event: done` — `{ "id", "content", "kind", "stage" }` (terminal event).
4. `event: error` — `{ "error": { "code", "message", "requestId" } }` (terminal event if interrupted/unavailable/cancelled).

## Strict vs Generated Modes & Latency

- In **strict** mode (default for catalog problems), only reviewed prewritten questions are returned.
- In **generated** mode, candidate hints are buffered privately, validated with Zod and regex filters, reviewed by an independent semantic reviewer call, and committed in one DB transaction before streaming starts. This avoids splicing partial outputs across providers at the cost of higher initial time-to-first-token.

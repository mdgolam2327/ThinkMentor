# AI Providers, Rotation & Failover

All AI SDKs, keys, routing rules, circuit breakers, and budgets live exclusively inside `backend/`. The frontend never receives provider credentials or endpoints.

## Supported Adapters

| Provider ID | Key Env Var | Model Env Var | Endpoint / SDK |
| --- | --- | --- | --- |
| `gemini` | `GEMINI_API_KEY` | `GEMINI_MODEL` | Official `@google/genai` SDK pinned to `https://generativelanguage.googleapis.com` |
| `cloudflare` | `CLOUDFLARE_API_KEYS` | `CLOUDFLARE_MODEL` | `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions` |
| `nvidia_nim` | `NVIDIA_NIM_API_KEYS` | `NVIDIA_NIM_MODEL` | `https://integrate.api.nvidia.com/v1/chat/completions` |
| `groq` | `GROQ_API_KEYS` (preferred) or `GPT_OSS_API_KEYS` (legacy alias) | `GPT_OSS_MODEL` | `https://api.groq.com/openai/v1/chat/completions` (Groq `gsk_...` keys only; default model `openai/gpt-oss-20b`; `openai/gpt-oss-120b` also supported if available) |
| `openai` *(optional, opt-in)* | `OPENAI_API_KEY` (or `OPENAI_API_KEYS`) | `OPENAI_MODEL` | `https://api.openai.com/v1/chat/completions` (OpenAI `sk-...` keys only; omitted from default order unless explicitly added to both `AI_PROVIDER_ORDER` and `AI_ALLOWED_PROVIDERS`) |

Keys are strictly isolated by provider: `sk-...` keys placed in `GROQ_API_KEYS`/`GPT_OSS_API_KEYS` are skipped with a redacted warning (never sent to Groq), and `gsk_...` / `sk-or-...` keys placed in `OPENAI_API_KEY` are skipped (never sent to OpenAI).

OpenRouter has been removed from this project and is rejected as an unknown provider if referenced in `AI_PROVIDER_ORDER` or `AI_ALLOWED_PROVIDERS`.

Check each provider's live model catalog and pricing before filling model variables (for example: Google AI Studio for current Gemini models, Cloudflare Workers AI `@cf/...` IDs, NVIDIA NIM catalog IDs, Groq `openai/gpt-oss-20b` / `openai/gpt-oss-120b`, or OpenAI models if opted in).

## Key Parsing Syntax (Fake Placeholders)

Every key variable (including singular `GEMINI_API_KEY` and `OPENAI_API_KEY`) accepts:

- **Single key**: `GEMINI_API_KEY=example_gemini_key_1`
- **Comma-separated list**: `NVIDIA_NIM_API_KEYS=example_nim_key_1,example_nim_key_2`
- **JSON string array**: `GROQ_API_KEYS='["example_groq_key_1","example_groq_key_2"]'`

Whitespace is trimmed, duplicates are removed, and malformed entries (spaces inside a key, empty CSV slots, invalid JSON, non-strings, > 64 entries) skip only that misconfigured provider with a redacted warning. Route identity is `sha256(provider + ":" + key)`, so replacing a key creates a fresh healthy identity and never inherits the old key's failure state.

## Privacy Gate & Fail-Closed Defaults

A provider can receive student content **only** when it appears in **both** lists:

```dotenv
AI_PROVIDER_ORDER=gemini,cloudflare,nvidia_nim,groq
AI_ALLOWED_PROVIDERS=
```

Additionally, **both** spending gates must be positive before any AI call is dispatched:

```dotenv
# Example values in USD millionths ($0.01 per call, $1.00 daily ceiling) — audit for your models first!
AI_CALL_MICROS=0
AI_DAILY_MICROS=0
```

Other safety limits:
- `AI_TIMEOUT_MS=12000` (per upstream request; empty values fall back to default)
- `AI_DEADLINE_MS=50000` (overall turn budget)
- `AI_MAX_ATTEMPTS=8` (generation + review + rewrite combined)
- `AI_USER_CALLS=80` / `AI_USER_TOKENS=500000` (UTC daily per-client-IP-hash caps)

Never send email addresses, UIDs, OTPs, tokens, or unrelated conversations to AI providers.

## Quota Grouping & Cloudflare Account Pairing (`AI_ROUTE_CONFIG`)

By default, all keys of a provider share one quota group (Gemini is tracked per project; Cloudflare defaults to the account ID). Use non-secret `AI_ROUTE_CONFIG` JSON to map `provider:zero-based-slot` to distinct quota groups, Cloudflare accounts, languages, context size, or strict JSON schema support:

```dotenv
AI_ROUTE_CONFIG='{"gemini:0":{"group":"proj-a"},"gemini:1":{"group":"proj-b"},"cloudflare:0":{"account":"00000000000000000000000000000000","group":"cf-a"},"cloudflare:1":{"account":"11111111111111111111111111111111","group":"cf-b"},"groq:0":{"strict":true}}'
```

Keys are never tried against a different provider, and Cloudflare tokens are never sprayed across unrelated accounts.

## Failure Classification & Failover Rules

All health and probe state is stored in backend in-memory `MemoryHealth` (`backend/src/ai/health.ts`) with a single recovery probe after cooldown and UTC daily budget ceilings (no database required; state resets on backend restart).

| Failure | Scope & Behavior |
| --- | --- |
| Confirmed exhausted credits / billing quota (`402` credits, `insufficient_quota`, `exceeded your current quota`, `PerDayPerProject`, `requestsperday`) | Marks quota group unavailable until documented reset header or restart. Skips sibling keys sharing that group and immediately tries the next eligible independent route (including during review). |
| Temporary `402` with `Retry-After` / in-flight limit | Treated as **temporary** throttling (respects `Retry-After`). Does not permanently disable the budget. |
| Transient `502`/`503`/`504` upstream overload | Retries once with short jittered backoff (bounded by `attempts`, `deadline`, and `abort`) before cooling down the group and failing over. |
| Temporary throttling (`429`), transient `5xx`, network timeout | Respects `Retry-After` / reset headers with bounded jitter cooldown, discards any unapproved draft, and retries on another eligible quota group. |
| Interrupted / partial upstream output (`finish_reason !== "stop"`, malformed JSON) | Discards entire unapproved buffer, cools down that key (`r.k`), tries another eligible key within the provider first. |
| Invalid or revoked key (`401`, `API_KEY_INVALID`, etc.) | Disables that credential (`r.k`), logs redacted warning (no key value), tries next healthy key/route. |
| Misconfigured model / unsupported schema / account entitlement (`404` or `400` config fault) | Cools down that route (`r.k`) with redacted `FaultCategory`, fails over to healthy routes. |
| Safety refusal, content filter, policy violation, account suspension | **Never routes around.** Stops immediately, returns a safe guiding question or error without advancing hints. |
| All eligible routes unavailable | Preserves local work and returns a localized `503` temporary status with retry option without charging a hint. |

## Adding, Disabling, Replacing & Reactivating Keys Safely

1. **Add**: append the new key to the provider env var (CSV or JSON array), add an `AI_ROUTE_CONFIG` slot entry if it belongs to a separate billing project/Cloudflare account, restart the backend.
2. **Disable**: remove the key from the env var (or remove the provider from `AI_ALLOWED_PROVIDERS`) and restart the backend.
3. **Replace**: swap the old key with the new key in the env var and restart. Because `k = sha256(provider + ":" + key)`, the new key starts clean.
4. **Reactivate an exhausted quota group** (only after actually replenishing credits or confirming quota reset): restart the backend process so `MemoryHealth` clears the in-memory circuit breaker state.

## Safe Per-Provider Diagnostic

Run locally or in Render Shell (never prints secrets, account IDs, or upstream bodies):

```bash
npm run check:providers
```

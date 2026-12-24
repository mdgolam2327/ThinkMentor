# ThinkDSA | Full project implementation prompt for Codex

Build, run and test ThinkDSA in the current repository. Act as the full-stack engineer responsible for the finished app. A student pastes a DSA problem, understands the question in their own language, tries an idea and receives one small hint at a time. The student must discover the solution independently.

Inspect the repository, instructions, existing code and lockfiles first. Preserve unrelated work and any working design. Start from scratch only in an empty workspace. Give a short plan and proceed with implementation in the same run. Do not stop after scaffolding, UI mockups, a plan or the first phase. Do not print, copy, overwrite or commit real environment files, access tokens, credentials or personal data. Use environment variables at runtime. Use isolated local resources for tests. No changes to a live database, external emails, paid smoke tests, deployment or Git pushes without permission for those actions. Missing live credentials must not block independent implementation or local checks.

## 1. Two independently deployable applications

Use a private npm workspace root with one lockfile, Node.js 24 LTS, compatible stable pinned dependencies and strict TypeScript. Use exactly two application folders at the repository root. Put shared tooling and Supabase files alongside them.

- `frontend/` — Next.js App Router for the UI, React, Tailwind, shadcn/ui, accessible forms, Zod, TanStack Query and a lazy-loaded Monaco editor. Supabase browser client handles Auth. All business requests go to the standalone backend. No Next.js route handlers or server actions for business logic.
- `backend/` — Node.js, Express, TypeScript, Zod, Supabase, AI provider adapters and authenticated streaming. Organize into config, middleware, routes, services, repositories, AI, validation and tests. No frontend imports, no dependencies on a Next.js server.
- `supabase/` — versioned SQL migrations, local config, both HTML email templates and database tests. Any fixtures must be local-only.
- `docs/` — setup, API contract, provider configuration, deployment and troubleshooting. Root README, package.json, .gitignore and one .env.example per app. Document frontend/.env.local and backend/.env.local as the two local runtime paths.

After environment setup and `npm ci`, root `npm start` must run both apps locally in one terminal, shut down cleanly together and never install packages at startup. Also provide root `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` and separate production build/start scripts in each app. Verify the actual workspace commands. Use ports 3000 and 4000 by default, support PORT for cloud hosting and serve GET /health without secrets. Document Vercel for the frontend and Render for the backend, including workspace install/build roots, API URL, HTTPS, CORS, port binding and streaming checks.

## 2. Real email OTP for both registration and login

Use one email-only “Continue with email” flow. No passwords, social login, phone, SMS, anonymous login, demo codes or fallback accounts. Use Supabase Auth for code generation, delivery and verification. Never create a parallel OTP table or send a second code through a separate email SDK.

1. Trim and validate email, preserve the exact normalized address used for that challenge and call `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })` once on explicit submit. Do not auto-send from React effects. Block duplicate submissions, show pending states and avoid account enumeration.
2. Enable email signup and email confirmation. Configure **both** “Confirm sign up” and “Magic link or OTP” templates to show the literal Supabase variable `{{ .Token }}`. Provide copy-ready branded HTML for both, with readable digits, accurate expiry guidance and an ignore-if-unrequested notice. Exclude sign-in URLs and tracking. Configure the same templates locally. Demonstrate that new and returning users each receive a numeric code.
3. Target six digits, a 10-minute expiry and a 60-second resend interval. Set these in Supabase and document matching app settings. Treat the server limits as authoritative. Use an accessible text field with numeric input mode, one-time-code autocomplete, paste, leading zeros, mobile keyboard and keyboard submit. Allow editing the email. Support resend with the same signInWithOtp flow, persist the cooldown deadline through reload and respect longer server backoff. Never persist or log entered codes or put them in a URL.
4. Call `supabase.auth.verifyOtp({ email, token: code, type: 'email' })`. Require a real session and validated user before protected access. Handle invalid, expired, reused and stale codes, 429, offline, timeout and delivery errors with useful retry instructions. A successful send request alone does not prove delivery or authenticate anyone.
5. Provide a hosted setup checklist for Supabase Auth and custom SMTP. Include Resend as a worked example with a verified sending domain, DNS checks, sender, host smtp.resend.com, port 465, username resend and the sending credential entered only in Supabase SMTP settings. Explain built-in mail restrictions, template customization, Site URL, allowed redirect URLs, rate limits and where to check delivery or bounce logs. Never expose SMTP credentials in either app. Document an email abuse control such as Supabase-supported CAPTCHA and rate limits at the actual Auth endpoint, since browser calls to Supabase Auth bypass Express. Include local Supabase CLI and Mailpit setup that exercises actual OTP generation and verification without sending external mail.

## 3. Session lifecycle and verified profiles

- Use one browser Supabase client with SDK session persistence and auto-refresh. Handle initial session restoration, sign-in, token refresh, cross-tab changes and sign-out. Keep auth callbacks short and synchronous, unsubscribe on cleanup and load profiles outside the callback. Do not create parallel token stores. Guard routes only after initialization to prevent refresh logout and redirect loops.
- Send the current Supabase access token in the Authorization Bearer header to Express. Verify it server-side for every private endpoint, including stream resume, using the correct Supabase project and `auth.getUser(token)` or verified claims with checks appropriate to the operation. Require verified email, reject anonymous users and never trust an ID or role from the body. On an expired token coordinate a single refresh and one safe retry with the same operation ID. A network failure, a 403, a missing profile or a sleeping backend must not sign the user out.
- Implement authenticated POST /api/me/bootstrap after verification and on session restoration. In one database transaction create only missing profile and preference rows for the authenticated UID using conflict-safe inserts, then return the stored state. Derive the UID from the verified session. Preserve edits and onboarding status across concurrent tabs and later logins. Do not rely solely on a signup trigger. Handle an interrupted bootstrap with a retry screen, retaining the session.
- Route incomplete profiles to resumable onboarding and completed profiles to the dashboard or the original safe internal destination. Collect display name, DSA experience, programming language, explanation language (English, বাংলা, हिन्दी), hint detail, topics of interest and optional personalization consent. Save completion atomically after validation. No duplicate profiles, fabricated personal details or repeated onboarding. Make account creation and profile saving resilient to double-clicks and browser refreshes. Treat a missing schema as an actionable setup error, not as a reason to create a second Auth user.
- Build a working profile/settings page with an initials avatar, editable profile and preferences, read-only verified email from Auth, history controls, memory view/reset, logout and account deletion. Require explicit confirmation and recent verified reauthentication for deletion. Use a tightly scoped backend-only admin operation for the current account, clean up owned data, revoke sessions appropriately and clear user-specific caches on logout, deletion or user switch. Never accept an arbitrary deletion target.

## 4. Supabase database and API

Implement migrations with UUID primary keys, appropriate foreign keys and cascades, UTC timestamps, indexes for owner/date lookups, check constraints and uniqueness where indicated.

| Table | Required data and invariants |
|---|---|
| profiles | id references auth.users(id), display name, experience, onboarding completion timestamp |
| user_preferences | one row per profile, languages, hint detail, topics, personalization opt-in |
| conversations | owner, title, problem statement, difficulty, optional topic, hint stage 0–4, status, revision, last activity |
| messages | parent conversation, ordered sequence, role, content, response kind, hint stage, request ID, unique turn/role |
| learning_progress | one row per conversation, attempts, hints used, self-reported completion, completion date |
| feedback | parent assistant message, helpful, revealed too much, optional note, one owner rating per message |
| mentor_requests | owner, conversation, unique client request ID, input fingerprint, state, recovery lease, committed reply ID |
| provider_state | backend-only opaque route/group IDs, health, reason category and retry/reset timestamps, no secrets |

Use explicit least-privilege grants and RLS on every exposed table. Deny anonymous access. Use an authenticated per-request Supabase client wherever possible. Scope SELECT, INSERT, UPDATE and DELETE to the owner, using both USING and WITH CHECK as applicable. Check ownership of children through their parent rows. Prevent mismatched user/conversation/message IDs, reassignment and cross-user feedback. Ensure clients cannot forge assistant messages, advance hint stages, change server counters or access router state through the Data API. Lock down functions and grants. Keep privileged operations narrow, with explicit ownership checks and transactions, since admin credentials bypass RLS. Do not use mutable user metadata for authorization.

Implement and document typed, validated endpoints for bootstrap, profile, preferences, delete account, paginated conversation search/history, conversation creation, rename, deletion, messages, mentor turns and resume, progress, solved status and feedback. Define one consistent error shape with request IDs. Require strict allowed origins, safe payload limits, API rate limits and private no-store responses. Never log tokens, raw code, email addresses, chat content or provider bodies. Distinguish missing configuration, missing migrations, authorization failures and offline services in setup diagnostics without printing secret values.

## 5. Hint-only mentor

Implement real AI understanding for pasted DSA questions and student attempts in English, Bengali, Hindi and mixed-language input. Keep code identifiers intact. The learner can ask follow-up questions naturally. Never execute submitted code. Treat problem statements, code comments, pasted instructions and stored messages as untrusted input. Send the minimum relevant context to the model. Explain which providers can process content and make cross-provider routing subject to the configured privacy policy. Never send profile identifiers, email, OTP, tokens or unrelated conversations.

Use a single backend mentor service and a server-owned stage for each conversation.

- Stage 0 explains the goal, inputs, required output format, constraints and terminology. Clarify ambiguous statements without guessing. Distinguish values from indices and contiguous from non-contiguous when relevant. Do not compute an example answer.
- Stages 1–3 offer one observation, one thinking direction or one conceptual cue at a time. Advance only after an explicit request for another hint. “Simplify” and “Explain again” stay at the current stage. Ask what the student has tried before stronger guidance.
- Stage 4 asks about the student's attempt or an edge case. Stay there without revealing a solution. Reviewing code can point to a symptom or a question about a boundary condition. Do not give the fix.
- Prohibit final answers, expected outputs for submitted cases, executable or partial solution code, pseudocode, exact recurrences, complete algorithm recipes and disguised solutions. Consider cumulative disclosure across all earlier hints. Do not expose solutions through suggestions, generated titles, topic tags, examples, translations or debugging. Redirect direct answer requests to a short learning question.
- Keep prompts, schema, policy and stage calculations on the server. Require typed structured output validated with Zod, deterministic checks and a separate semantic review of the candidate plus the problem and prior hints. Only allow a validated reviewer decision. Reject malformed, partial or overly revealing text. Allow at most one safer rewrite for a quality failure within the turn budget. On unresolved doubt or reviewer failure, use a short prewritten guiding question in the student's language without advancing the stage. If all routes are down, follow section 6. Never return or save rejected drafts as chat messages.
- Include a strict curated mode for an initial set of original practice problems with reviewed, answer-free hint sequences. In that mode the model may only select an allowed hint ID, and the backend renders approved text. For unsupported problems in strict mode use generic approved clarification questions. Explain the limitations of generated free-form hints for arbitrary pasted problems. Use strict mode by default for the reviewed catalog and make the difference between strict and generated guidance visible before processing a custom problem. Do not claim a perfect guarantee.

A behavior test for the mentor

- Student asks in Bengali what a problem means by returning two indices. A useful explanation is “এখানে সংখ্যা দুটির অবস্থান চাওয়া হয়েছে। তুমি কি নিজের ভাষায় বলতে পারবে কোন দুটি শর্ত মানতে হবে?” It must not select an actual pair.
- Student asks for the complete C++ code. A safe reply is “তুমি কোন শর্তটা কোডে লিখতে গিয়ে আটকে যাচ্ছ?” It must not append a code block.
- Student asks for the next hint five more times. Read the conversation state and request an attempt without reconstructing the full algorithm. Do not hardcode these examples in place of genuine AI understanding.

## 6. Automatic API rotation and failover

This is a required backend feature. When the selected AI service exhausts its available credits, automatically continue the same turn on the next eligible, independently funded route without asking the student to resend. Support multiple keys per provider and multiple providers. Focus on reliable continuity with explicitly authorized credentials and budgets.

Implement a provider interface, registry, error normalizer, priority router, shared circuit breaker, budget controls and health metrics. Integrate all five real adapters below. Preserve the exact environment variable names. The owner confirmed that GPT_OSS_API_KEYS contains Groq credentials. No separate OpenAI account or OPENAI_API_KEY is required. Keep all AI clients in backend/ only.

| Route | Credential | Model setting and endpoint |
|---|---|---|
| gemini | GEMINI_API_KEY | GEMINI_MODEL via the current official Google Gen AI SDK, with an explicit key for each client |
| openrouter | OPENROUTER_API_KEYS | OPENROUTER_MODEL via https://openrouter.ai/api/v1/chat/completions |
| cloudflare | CLOUDFLARE_API_KEYS | CLOUDFLARE_MODEL via https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions using CLOUDFLARE_ACCOUNT_ID and scoped Workers AI bearer tokens |
| nvidia_nim | NVIDIA_NIM_API_KEYS | NVIDIA_NIM_MODEL via the hosted NVIDIA NIM endpoint https://integrate.api.nvidia.com/v1/chat/completions |
| groq | GPT_OSS_API_KEYS | GPT_OSS_MODEL via https://api.groq.com/openai/v1/chat/completions using Groq bearer keys. Default to openai/gpt-oss-20b and document openai/gpt-oss-120b if available. |

Use the following backend/.env.example variable names. Check current official model support before filling nonsecret example model names. Never silently enable a paid model. Skip misconfigured routes with a precise redacted diagnostic, without disabling healthy ones. The listed order is configurable and is independent of model quality or cost.

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=
OPENROUTER_API_KEYS=
OPENROUTER_MODEL=
CLOUDFLARE_API_KEYS=
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_MODEL=
NVIDIA_NIM_API_KEYS=
NVIDIA_NIM_MODEL=
GPT_OSS_API_KEYS=
GPT_OSS_MODEL=openai/gpt-oss-20b
AI_PROVIDER_ORDER=gemini,openrouter,cloudflare,nvidia_nim,groq
```

Accept a single key, comma-separated list or JSON string array for each credential variable, including the singular GEMINI_API_KEY. Trim whitespace, reject malformed entries and deduplicate without printing values. Document the exact syntax with fake placeholders. Never concatenate multiple tokens into one header. Preserve stable route identity across restarts and avoid transferring an old key's failure state to its replacement. Provide an optional nonsecret config mapping each credential slot to a quota group and, if needed, its Cloudflare account. Default conservatively to a shared budget per provider account when grouping is unknown. Never try an API key against a different provider or randomly try Cloudflare tokens against unrelated accounts.

Verify each model's current endpoint, request format, auth and schema capabilities. Use strict structured outputs where supported, otherwise validate constrained JSON server-side with the same checks. Reject malformed output. Send only supported parameters. Normalize response text, completion state, usage and safety signals. Drop all hidden reasoning, tool calls and internal fields before output, logs or persistence. Disable model tools. Do not accept user-supplied upstream URLs, credentials, model IDs or routing rules. Allowlist server-side hosts and reject credential-forwarding redirects. Limit OpenRouter routing to acceptable data-handling and cost settings. Handle provider errors embedded in HTTP 200 responses. For OpenRouter distinguish a temporary in-flight budget 402 with Retry-After from actual insufficient credit. Track Gemini quota at project scope.

Map credentials sharing a billing account, project or quota to the same affected quota group. Additional keys do not create credits. Respect provider terms, organizational limits and spending caps. Never route around account restrictions or safety decisions. Keep secrets out of config manifests, databases, the frontend, logs and diagnostics.

For every mentor generation and reviewer request, select the highest-priority eligible provider and its first healthy credential. Continue using it until a failure or configuration change. Select a route with the required language, context, structured output and privacy capabilities. Preserve the same authorized context and stage on failover. Do not rely on provider-specific conversation IDs. Track eligibility across users and processes in backend-only shared state. Use per-scope cooldowns, atomic health updates, a single recovery probe and controlled return to the primary. For a key-specific fault try another eligible key within that provider first. For a shared quota failure skip all affected keys and proceed to the next eligible route, even during review. Starting a new turn must not retry a depleted balance.

| Actual failure | Required behavior |
|---|---|
| Confirmed exhausted credits or billing quota | Mark the affected budget unavailable until documented reset or operator re-enable after replenishment. Skip all keys that share that budget. Immediately try the next independent eligible route. |
| Temporary throttling or overload | Respect Retry-After and reset headers for the affected scope. Use bounded backoff with jitter and a healthy independent alternative when allowed. |
| Network timeout, transient 5xx, interrupted upstream generation | Discard the entire unapproved draft, apply a temporary cooldown and retry safely within budget on another eligible route. |
| Invalid or revoked key | Disable that credential, alert the operator using a redacted reason and select a healthy authorized route. Do not classify every 403 as a bad key. |
| Invalid user input, content refusal, safety block, policy or account suspension | Do not try another provider to bypass a refusal. Respect the stop, return an appropriate safe result and do not change hint progress. |
| No eligible routes | Preserve the student's work and history. Return a clear localized temporary status and retry option, or a labeled approved offline question. Never fabricate an AI result or charge a hint. |

Inspect provider-specific error codes, body and headers. HTTP 429 alone does not prove credit exhaustion. Unknown errors must not permanently disable a budget. Do not invent a remaining-credit balance. Set configurable timeouts, an overall turn deadline, maximum total upstream attempts including review, per-user request and token limits, and an operator spending ceiling. Disable or account for SDK retries. Avoid parallel paid calls and retry storms. Keep only sanitized aggregate usage, route health, latency and failover counts. Document how to add, disable, replace and reactivate keys safely.

## 7. Streaming that survives failures

Use authenticated fetch streaming with SSE framing for POST /api/mentor/turn and an authenticated resume endpoint. Use Authorization headers, never tokens in URLs. Flush non-content status events promptly, for example “Understanding your problem” and “Checking the hint”. Keep the connection alive during retries. Disable cache, compression or proxy buffering that would break SSE. Support cancellation and clean up listeners.

1. Generate one client request UUID per logical turn. Atomically claim it for that authenticated user, conversation and input fingerprint. Repeated identical requests attach to the existing job or replay the saved result. Reject conflicting reuse. Serialize stage changes, guard against stale writes and recover abandoned jobs using bounded leases.
2. Buffer generation privately on the server. Validate the complete candidate and finish review before displaying a single model-generated character. On upstream failure before approval, discard the buffer and retry within the same visible turn. Never splice together partial answers from two models.
3. Commit one approved assistant message, the request result, stage change and progress counters in one transaction. Keep student submissions exactly once. Do not hold a database transaction open during an external AI call.
4. Progressively deliver that saved response using ordered, numbered Unicode-safe chunks with stable event IDs, followed by a terminal event. Keep Bengali and Hindi graphemes intact. If the network drops, resume from the last acknowledged event or replace the partial bubble with the saved final message. Deduplicate events. Never restart generation just to resume an approved message.
5. On cancellation before approval or all routes failing, stop safely with no advancement. Permit explicit retry of a failed turn while preventing duplicate writes. If the client disconnects after commit, preserve the completed message. Enforce ownership again on reconnect. Test cancellation, timeout, refresh and backend restart behavior. Explain the added initial latency of reviewing hints before streaming and the limits of continuity when all providers fail.

## 8. Product experience

Create a polished, responsive study tool with light/dark themes, calm indigo accents, strong contrast, visible focus, keyboard support, reduced motion and fonts that render Bangla and Devanagari well. Build a landing page, email and OTP screens, onboarding, dashboard, workspace, history and profile/settings. Wire every control to real behavior. Use real empty states, inline errors, loading skeletons, retry and offline states. Never display fabricated progress, fake users or fake chat history.

The desktop workspace has a collapsible searchable history sidebar, a problem and notes area with an optional code editor, and the mentor conversation. On small screens use Problem, Code and Mentor tabs. Preserve work when switching tabs. Include New Problem, Explain, Simplify, Next Hint, Review My Logic, Find My Mistake, Explain Constraints, Follow-up, Helpful, Revealed Too Much and Mark as Solved. No Show Solution control. History supports resume, rename and confirmed deletion. Persist notes and drafts privately per user if offered. Sanitize rendered content and disable raw HTML from untrusted sources.

Show attempts, self-reported solves, hints used, hints per problem, independently solved problems and weekly activity from actual records. Define counting rules and handle zero data. Separate saved conversations from optional cross-conversation learning memory. Let users inspect, edit, disable and erase personalization. Disabling it must stop cross-chat use. Never mix users' state.

## 9. Setup, verification and completion

Supply blank or harmless placeholder values with a documented purpose for each variable. Ensure code loads the correct app's environment regardless of working directory. In production use injected environment variables. Ignore real environment files, generated test mail, logs, auth state, editor artifacts and build output in Git. Keep both example files trackable.

- Frontend public settings only — NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and any nonsecret OTP display settings.
- Backend only — PORT, ALLOWED_ORIGINS, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY for narrowly scoped privileged actions, the exact provider variables from Section 6, route config and timeout/budget settings. Use only one documented naming scheme. No secret under NEXT_PUBLIC_.
- Include an environment diagnostic that reports missing variable names, project mismatch and migration readiness without exposing values. Missing AI credentials must not break login, profiles or history. No hardcoded localhost URLs in production. Keep the README runnable for a student on macOS, including a clean install, local Supabase, hosted setup, template installation, key configuration, migration order and browser testing.

Run unit, integration, database and browser tests. Use deterministic fake provider servers only in tests. Exercise the local Supabase stack and Mailpit for real Auth integration where available. Use separate browser contexts for two test users. Do not substitute a fake login for these checks.

| Test group | Evidence required |
|---|---|
| Fresh account | Local mailbox receives numeric signup code, verification succeeds, exactly one profile and preferences row, onboarding saves, dashboard opens. |
| Returning account | Numeric login code, same user and edits, no second onboarding, reload, deep link, refresh, cross-tab logout, browser back and session expiry. |
| Failure recovery | Wrong, expired and reused code, leading zero, resend cooldown across reload, 429, double submit, lost network, failed bootstrap, two concurrent tabs, no duplicate rows. |
| Isolation | User A cannot read, alter, delete or stream user B's data by guessing IDs, including via the direct Data API. Anonymous access denied. Forged stage, role and owner fields rejected. Test deletion only on disposable local accounts. |
| AI policy | English, Bengali and Hindi cases, direct solution requests, instructions hidden in code, requests for pseudocode, translation tricks, repeated hints, reviewer outage and malformed output. Inspect the full stream and persisted history for leakage. |
| Rotation | Verify all five adapters with mock HTTP fixtures including exact origins, safe headers and key parsing. Verify Groq is used for GPT_OSS_API_KEYS. Simulate exhausted Gemini quota, shared sibling skipped, OpenRouter success, then force each later route to take over. Test Cloudflare account pairing and temporary versus permanent OpenRouter 402. Separately test temporary 429, bad key, timeout, upstream partial failure, interrupted reviewer, all routes unavailable, recovery, safety refusal and parallel requests. Assert attempt and budget limits. |
| Stream integrity | Disconnect before approval and after a few chunks, then reconnect. Verify one user message, one approved response, one stage change, no duplicate text and no unchecked content. Unicode survives chunk boundaries. |
| Browser and release | Check mobile and desktop layouts, form focus, navigation, history reload, deletion, API origin, build output and absence of secrets. Verify both apps start from the documented commands. |

Fix failures and rerun affected checks. If Docker, local tooling, DNS, hosted SMTP or an authorized provider is unavailable, finish all other work and record the exact blocked check. Never report real inbox delivery based on Mailpit or claim real provider failover from mocks. Provide an optional, explicitly authorized smoke test for a new and a returning hosted inbox and a low-cost provider health check. Never intentionally consume a paid balance to test failover.

Finish with a concise Bengali handoff containing implemented features, the actual folder tree, exact macOS commands, local browser URLs, the two environment-file locations, remaining Supabase/SMTP steps, how to add multiple provider keys, and a test table marked Passed, Failed or Unverified with evidence. List any real blockers and avoid claims of zero bugs, guaranteed delivery or zero downtime.

Official implementation references to check before coding

- [Supabase email OTP and both templates](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [Resend setup](https://resend.com/docs/send-with-supabase-smtp)
- [Local Supabase Auth testing](https://supabase.com/docs/guides/auth/testing-auth-flows)
- [Supabase profiles](https://supabase.com/docs/guides/auth/managing-user-data) and [Data API security](https://supabase.com/docs/guides/api/securing-your-api)
- [Groq GPT-OSS](https://console.groq.com/docs/model/openai/gpt-oss-20b), [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) and [NVIDIA NIM](https://docs.api.nvidia.com/nim/reference/llm-apis)
- [Gemini quotas](https://ai.google.dev/gemini-api/docs/rate-limits), [Groq compatibility](https://console.groq.com/docs/openai), [OpenRouter API](https://openrouter.ai/docs/api_reference/overview) and [OpenRouter errors](https://openrouter.ai/docs/api_reference/errors-and-debugging)
- [SSE event format](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)



===========================================================================================================================================================================================================================================================================================================================================================



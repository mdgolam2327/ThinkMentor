# Stateless API Contract

ThinkDSA uses stateless Express endpoints with **no Bearer JWT checks, no auth middleware, and no database persistence**.

## Common Security Controls

- `helmet()` headers, `x-powered-by` disabled, `Cache-Control: private, no-store`, `X-Request-Id`
- Strict CORS origin allowlist (`ALLOWED_ORIGINS`), `Access-Control-Expose-Headers: X-Request-Id`
- JSON payload limit: `100kb` (`inflate: false`)
- Rate limits: `600` req/min globally on `/api`, `30` req/min per IP on `/api/chat/*`
- Standard error shape: `{ "error": { "code", "message", "requestId" } }`

## Endpoints

### `GET /health`
Returns `200 { "ok": true }` with no secrets.

### `GET /api/config`
Returns non-secret metadata: `{ "providers": string[], "aiEnabled": boolean, "catalog": { ... } }`.

### `POST /api/chat/hint`
Hint & Explain Mode (track-aware `technical` / `non_technical`, unlimited hints, explain-only option, `internal_scratchpad` stripped strictly in backend memory, `leakGuard.ts` + independent reviewer, temperature `0.2`).

Request body:
```json
{
  "problem": "string (1..6000)",
  "track": "technical | non_technical",
  "subject": "Python | Java | C++ | JavaScript | Mathematics | Physics | Chemistry | General | Auto",
  "language": "en | bn | hi",
  "action": "explain | hint | check_approach | edge_cases | simplify | followup",
  "message": "string (required for check_approach, followup)",
  "history": [{ "role": "user | assistant", "content": "string" }],
  "hintsGiven": 0
}
```
Response:
```json
{
  "reply": "string",
  "kind": "approved | guiding | redirect",
  "action_used": "explain | hint | check_approach | edge_cases | simplify | followup | redirect",
  "hintsGiven": 1,
  "explainOnly": false,
  "track": "technical | non_technical",
  "subject": "string"
}
```

### `POST /api/chat/answer`
Answer Mode (temperature `0.1`; `technical` returns brute-force + optimal approach, complete code, and Time/Space complexity; `non_technical` returns step-by-step derivation, formulas/laws, substituted calculations, units/verification, and final answer).

Request body:
```json
{
  "problem": "string (1..6000)",
  "track": "technical | non_technical",
  "subject": "string",
  "language": "en | bn | hi",
  "action": "solution | explain_solution | followup",
  "message": "string (required for followup)",
  "history": [{ "role": "user | assistant", "content": "string" }],
  "hintsGiven": 0,
  "confirmed": true
}
```
Response:
```json
{
  "reply": "string",
  "mode": "answer",
  "track": "technical | non_technical",
  "subject": "string",
  "hintsGiven": 0
}
```

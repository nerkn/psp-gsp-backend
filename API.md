# HireBand API Reference

Base URL: `http://localhost:3000/api`

A live Swagger UI is at `/api/docs` and the raw OpenAPI JSON at `/api/docs-json`.
This document is the human-readable reference for reviewers; all field names,
statuses, and codes below come directly from the DTOs, controllers, and the
`GlobalExceptionFilter`.

## Common headers

| Header | Required | Applies to | Description |
|---|---|---|---|
| `X-Brand-Id` | Yes (auth + webhooks) | `/api/auth/*`, `/api/webhooks/*` | Tenant / brand identifier. Missing or blank -> `400 BAD_REQUEST`. |
| `X-Correlation-Id` | Optional | all requests | Echoed back on every response (`CorrelationIdMiddleware`). If absent, a UUID is generated. Included in every `ErrorEnvelope` and in pino logs as `correlation_id`. |
| `Authorization` | Yes (profile) | `GET /api/profile/me` | `Bearer <jwt>` issued by `/api/auth/login`. |
| `Idempotency-Key` | Optional (webhooks) | `/api/webhooks/*` | Client-supplied idempotency key. When omitted it is derived as `type:provider:providerEventId`. See [Idempotency](#idempotency). |
| `Content-Type` | Yes (POST bodies) | all `POST` | `application/json`. |

### Error envelope

Every error response is shaped by `GlobalExceptionFilter` into `ErrorEnvelope`
(`src/common/dto/error-response.dto.ts`):

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "code": "CONFLICT",
  "message": "Email already registered",
  "correlationId": "a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f",
  "details": { "field": "email" }
}
```

| Field | Type | Meaning |
|---|---|---|
| `statusCode` | number | HTTP status |
| `error` | string | HTTP reason phrase |
| `code` | string | Stable machine-readable code: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION`, `INTERNAL` |
| `message` | string | Human-readable message (validation joins all messages with `; `) |
| `correlationId` | string | Echoed from `X-Correlation-Id` (or generated) |
| `details` | any? | Optional extra context (e.g. validation fields, internal detail in non-prod) |

Stable `code` strings are produced by `AppError` subclasses
(`src/common/errors/errors.ts`). Validation-array responses from `class-validator`
are flattened to `422 VALIDATION`.

---

## Authentication

### POST /api/auth/register

Create a user scoped to the `X-Brand-Id` tenant. Passwords are hashed with bcrypt
(cost 10).

- Auth: none
- Headers: `X-Brand-Id` (required), `Content-Type: application/json`
- Request body (`RegisterDto`):

```json
{ "email": "alice@brandA.com", "password": "supersecret" }
```

`email` must be a valid email; `password` length 8–72.

- Success `201` (`ProfileDto`):

```json
{
  "id": "a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f",
  "email": "alice@brandA.com",
  "brandId": "brandA",
  "role": "user",
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

- Errors: `400 BAD_REQUEST` (missing `X-Brand-Id`), `409 CONFLICT` (email already
  registered under that brand), `422 VALIDATION` (bad email / password length).

```bash
curl -i -X POST http://localhost:3000/api/auth/register \
  -H 'X-Brand-Id: brandA' \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@brandA.com","password":"supersecret"}'
```

### POST /api/auth/login

Verify credentials and issue a JWT. A `sessions` row (with a fresh `jti`) is
created so the token can be revoked later.

- Auth: none
- Headers: `X-Brand-Id` (required), `Content-Type: application/json`
- Request body (`LoginDto`):

```json
{ "email": "alice@brandA.com", "password": "supersecret" }
```

- Success `200` (`AuthResponseDto`):

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "tokenType": "bearer",
  "expiresIn": 3600
}
```

`expiresIn` is the parsed value of `JWT_EXPIRES_IN` in seconds.

- Errors: `400 BAD_REQUEST` (missing `X-Brand-Id`), `401 UNAUTHORIZED`
  (`Invalid credentials` — same message whether the email or password is wrong),
  `422 VALIDATION`.

```bash
curl -i -X POST http://localhost:3000/api/auth/login \
  -H 'X-Brand-Id: brandA' \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@brandA.com","password":"supersecret"}'
```

### GET /api/profile/me

Return the authenticated user's profile. Requires a valid, non-revoked,
non-expired session backing the JWT (`JwtStrategy.validate` checks the `jti`
against the `sessions` table).

- Auth: `Authorization: Bearer <jwt>` (required)
- Headers: `Authorization`
- Request body: none
- Success `200` (`ProfileDto`): same shape as the `register` response.
- Errors: `401 UNAUTHORIZED` (`Session invalid or expired`), `404 NOT_FOUND`
  (`User not found`).

```bash
curl -i http://localhost:3000/api/profile/me \
  -H "Authorization: Bearer <accessToken>"
```

---

## Webhooks

PSP (payment service provider) and GSP (government / tax service provider)
callbacks share one canonical contract (`CallbackPayloadDto`) and one handler
(`HandleCallbackUseCase`). The `provider` segment is a path parameter; there is
no per-provider schema branch yet (see [DECISIONS.md](./DECISIONS.md)).

### Webhook payload contract (`CallbackPayloadDto`)

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `providerEventId` | string | yes | non-empty | Provider-native event id |
| `amount` | number | yes | numeric | Amount in the smallest unit / face value (provider-defined) |
| `currency` | string | yes | exactly 3 chars | ISO 4217 code |
| `reference` | string? | no | — | Optional merchant/order reference |
| `occurredAt` | string? | no | ISO 8601 | When the event occurred at the provider |

### POST /api/webhooks/psp/:provider

- Auth: none (uses `X-Brand-Id`)
- Headers: `X-Brand-Id` (required), `Idempotency-Key` (optional),
  `Content-Type: application/json`
- Path: `:provider` is a free-form segment, e.g. `stripe`, `adyen`.
- Request body (`CallbackPayloadDto`):

```json
{
  "providerEventId": "evt_1",
  "amount": 100,
  "currency": "USD",
  "reference": "ref_123",
  "occurredAt": "2024-01-01T00:00:00.000Z"
}
```

- Success `201` (new event) or `200` (idempotent replay) (`CallbackResultDto`):

```json
{ "id": "a3f2c9b1-7e2d-4c6a-9b1f-0d8e7c6b5a4f", "replay": false, "status": "processed" }
```

`status` is one of `received | processing | processed | failed` (the raw_event
lifecycle). On a replay the same `id` and the stored `status` are returned.

- Errors: `400 BAD_REQUEST` (missing `X-Brand-Id`), `422 VALIDATION` (payload
  failed validation, or unknown field — `forbidNonWhitelisted`).

### POST /api/webhooks/gsp/:provider

Identical contract and behaviour to the PSP route; only the logical event type
(`gsp`) differs and is used for idempotency-key derivation. Example providers:
`taxgov`, `efatura`.

```bash
curl -i -X POST http://localhost:3000/api/webhooks/gsp/taxgov \
  -H 'X-Brand-Id: brandA' \
  -H 'Idempotency-Key: K1' \
  -H 'Content-Type: application/json' \
  -d '{"providerEventId":"evt_1","amount":18,"currency":"TRY"}'
```

### Idempotency

Every webhook request is deduplicated by `HandleCallbackUseCase`. The key is:

- `Idempotency-Key` header value, if present and non-blank, **else**
- the derived key `type:provider:providerEventId` (e.g. `psp:stripe:evt_1`).

The canonical payload (providerEventId/amount/currency/reference/occurredAt,
nulls for missing optionals) is SHA-256 hashed and stored on the `idempotency_keys`
row. The whole find-or-create runs inside a single DB transaction; if a
concurrent insert trips the `23505` unique violation on
`UQ_idempotency_keys_brand_key`, the handler resolves the winner **by key, then
by `(brand,type,provider,providerEventId)`** and returns a replay.

- New event -> `201 Created`, `replay:false`.
- Duplicate (same key) -> `200 OK`, `replay:true`, **same `id`** as the first call.

Two-call dedup example:

```bash
# 1st call: creates the raw_event, runs the ledger, returns 201 + id
curl -s -X POST http://localhost:3000/api/webhooks/psp/stripe \
  -H 'X-Brand-Id: brandA' \
  -H 'Idempotency-Key: K1' \
  -H 'Content-Type: application/json' \
  -d '{"providerEventId":"evt_1","amount":100,"currency":"USD"}'
# -> {"id":"<RAW_ID>","replay":false,"status":"processed"}

# 2nd call: same key -> 200, same id, ledger NOT re-invoked
curl -i -X POST http://localhost:3000/api/webhooks/psp/stripe \
  -H 'X-Brand-Id: brandA' \
  -H 'Idempotency-Key: K1' \
  -H 'Content-Type: application/json' \
  -d '{"providerEventId":"evt_1","amount":100,"currency":"USD"}'
# HTTP/1.1 200
# -> {"id":"<RAW_ID>","replay":true,"status":"processed"}
```

### Tenant isolation

The tenant is the `X-Brand-Id` header. Every repository method takes `brandId`
**first** and every query filters `brand_id`, so storage is scoped at the data
layer (not just the controller). Concretely:

- `users.findByEmail(brandId, email)` / `existsByEmail` — email uniqueness is per
  brand (`UQ_users_brand_email`); the same email can exist under different brands.
- `raw_events` are written and read with `brandId`; the dedup unique index is
  `(brand_id,type,provider,provider_event_id)` and the idempotency unique index
  is `(brand_id,key)`. Same key under two brands creates two distinct events.
- `sessions` are scoped by `brandId`; `JwtStrategy` checks `jti` within the
  token's brand.

The `tenant-leakage.e2e-spec.ts` proves this end-to-end.

---

## Health & docs

### GET /api/health

- Auth: none
- Success `200`:

```json
{ "status": "ok", "timestamp": 1700000000000 }
```

### GET /api/docs

Swagger UI (HTML). No auth.

### GET /api/docs-json

Raw OpenAPI 3 document (`SwaggerModule.createDocument`). No auth.

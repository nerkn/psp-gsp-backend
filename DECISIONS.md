# DECISIONS — Architecture Trade-off Log

This document records the non-obvious choices in the codebase, why each was made,
and the cost / future work it implies. It is intended for senior engineers
reviewing architecture maturity. Every statement below is grounded in the actual
source (file paths are cited).

## 1. Tenant source: `X-Brand-Id` header on webhooks

**Choice.** The tenant for every auth and webhook request is taken from the
`X-Brand-Id` request header (`src/identity/presentation/controllers/auth.controller.ts`,
`src/callbacks/presentation/controllers/webhooks.controller.ts`). There is no
provider registry and no signature verification.

**Rationale.** This is an MVP; real PSP/GSP webhook signing (Stripe signatures,
GSP certificate mTLS) is provider-specific and needs real provider credentials to
test. Routing by header keeps the whole flow exercisable from `curl`/Supertest
without fixtures, and lets the tenant identity be decided once, at the edge.

**Trade-off / future.** A header is forgeable. The deliberate mitigation is that
isolation is **enforced in the repository layer, not the controller** — every
method on `UsersRepository`, `SessionsRepository`, `RawEventsRepository`, and
`IdempotencyRepository` takes `brandId` as its first argument and every TypeORM
`where`/`update` filters `brand_id`. When a real tenant-resolution middleware
(provider signature verification, mTLS, or a `provider -> brand` lookup table) is
added, only the *source* of `brandId` changes; no repository or use-case needs to
change. The composite unique indexes are all `(brand_id, …)` so multi-tenancy is
also enforced at the DB level.

## 2. Migrations via TypeORM CLI; `synchronize: false` everywhere

**Choice.** `synchronize: false` is set in **both** the runtime
`PersistenceModule` (`src/persistence/persistence.module.ts`) and the CLI
`DataSource` (`src/persistence/data-source.ts`). The app module even sets
`migrations: []` so the runtime process never applies migrations implicitly;
schema changes only happen through `npm run migration:generate|run|revert`, which
all point `-d src/persistence/data-source.ts`. The initial schema is
`src/persistence/migrations/1782828691088-InitSchema.ts`.

**Rationale.** `synchronize: true` is convenient but silently drops/alters
columns in production and is unsuitable for any service that handles money.
Generating SQL diffs into version-controlled migration files is the only safe way
to evolve a ledger-adjacent schema.

**Trade-off / future.** Slightly more ceremony (a migration step in CI/CD). The
test database is **not** synced either: the e2e suite boots the same
`synchronize:false` app and requires the test schema to be migrated once
(`DB_PORT=5433 DB_NAME=hireband_test npm run migration:run`). Each spec then
`TRUNCATE`s tables rather than recreating them, which is faster than a full
re-sync and proves the migrations actually produce the expected schema.

## 3. Idempotency key: header-or-derived, canonical hash, transactional 23505 handling

**Choice.** In `HandleCallbackUseCase.execute`
(`src/callbacks/application/use-cases/handle-callback.use-case.ts`):

- The dedup key is the `Idempotency-Key` header if present and non-blank, else the
  derived string `type:provider:providerEventId`.
- The canonical payload (`{providerEventId, amount, currency, reference ?? null,
  occurredAt ?? null}`) is SHA-256 hashed (`payloadHash`).
- The find-or-create of both `raw_events` and `idempotency_keys` runs inside a
  single `dataSource.transaction(...)`.
- If a concurrent insert throws a TypeORM `QueryFailedError` with Postgres code
  `23505` (unique violation on `UQ_idempotency_keys_brand_key`), the handler calls
  `resolveUniqueViolation`, which looks the winner up **by key first, then by
  `(brand,type,provider,providerEventId)`**, and returns a replay.

**Rationale.** Providers retry. The guarantee we want is "at-most-one persisted
event, and the same logical event always returns the same `raw_event.id` and
stored `status`", even under concurrent retries. Doing the lookup inside the same
transaction that inserts, plus a unique-violation fallback, makes that correct
without `SELECT ... FOR UPDATE` locks. The SHA-256 hash gives a future
content-equality check (replay-vs-divergent-payload) without storing raw PII in
the key table.

**Trade-off / future.** The 23505 path is a safety net for the race; in the
common case the transactional lookup hits first. The derivation rule is part of
the contract, so changing it later would need a coordinated rollout. A future
improvement: when a *different* payload arrives under the same key, surface that
as a `409 CONFLICT` (divergent idempotency) rather than silently replaying.

## 4. Sessions table backs JWTs (revocable tokens)

**Choice.** `POST /api/auth/login` creates a row in `sessions` carrying a fresh
`jti`, and the JWT payload is `{sub, email, brandId, jti}`
(`src/identity/application/use-cases/login.use-case.ts`,
`src/identity/infrastructure/jwt.strategy.ts`). `JwtStrategy.validate` loads the
session by `(brandId, jti)` and rejects if it is missing, `revokedAt` is set, or
`expiresAt` has passed.

**Rationale.** Stateless JWTs cannot be revoked. By persisting every issued token
and checking it on each request, we get immediate revocation (logout, breach
response) at the cost of one indexed lookup per protected call. The `sessions`
table is scoped and indexed by `brand_id`, `user_id`, and `jti`, and cascades on
user delete.

**Trade-off / future.** Per-request session lookup adds latency vs pure stateless
JWT. For higher scale, swap in Redis-backed sessions behind the same
`SessionRepositoryPort`; the strategy and login use case are unchanged.

## 5. No balance writes — best-effort ledger via outbox semantics

**Choice.** PSP/GSP adapters and `HandleCallbackUseCase` only **parse, validate,
and persist the `raw_event`**. No `balances`/`accounts` table exists and nothing
mutates a balance. A `LedgerPort` (`LEDGER_PORT` DI token,
`src/callbacks/domain/ports/ledger.port.ts`) is invoked **after** the
raw_event/idempotency transaction commits. The default binding is
`NoOpLedgerAdapter` (`src/callbacks/infrastructure/no-op-ledger.adapter.ts`),
which only logs. The handoff is best-effort: if `ledger.onEvent` throws, the
raw_event is marked `status='failed'` and the request still returns successfully
(no exception escapes); it is logged at `error`.

**Rationale.** The web callback's job is durable capture, not accounting. By
treating the persisted `raw_event` as the source of truth and the ledger call as
a side effect, a ledger outage never rejects a provider callback (which would
force a provider retry storm). The `failed` raw_events remain in the table and
can be reprocessed by a future worker — a classic outbox/transactional-outbox
shape, minus the outbox table.

**Trade-off / future.** The current adapter is a stub. A real implementation
should: (a) be its own service or transactional outbox with at-least-once
delivery, (b) be idempotent on `raw_event.id`, and (c) flip status
`received -> processing -> processed`. Swapping `NoOpLedgerAdapter` for a real
adapter is a one-line module change (`src/callbacks/callbacks.module.ts`).

## 6. Observability: structured logs + correlation id

**Choice.** Logging is `nestjs-pino` 4 with JSON output, switched to
`pino-pretty` when `NODE_ENV !== 'production'`
(`src/app.module.ts`). `pinoHttp` derives its request id from the
`x-correlation-id` header and stamps every log line with `correlation_id`.
`CorrelationIdMiddleware` reads `X-Correlation-Id` (or generates a UUID) and
echoes it on **every** response, and the `GlobalExceptionFilter` includes it in
every `ErrorEnvelope`. Log level is derived from the response status: `error`
for 5xx, `warn` for 4xx, `info` otherwise. The filter logs `warn` for 4xx and
`error` for 5xx, attaching the original error object for 5xx.

**Rationale.** A payments/tax backend must be debuggable from logs alone across
distributed retries. One correlation id flowing from header -> logs -> error
body makes any provider retry traceable end-to-end without guessing.

**Trade-off / future.** No metrics/tracing export yet. Adding OpenTelemetry
tracing keyed on the same correlation id is the natural next step, and the pino
config already exposes the id via `customProps`.

## 7. Error model: `AppError` + stable `code` strings

**Choice.** A small base class `AppError` (`src/common/errors/app-error.ts`)
carries `statusCode`, `code`, and optional `details`. Subclasses
(`src/common/errors/errors.ts`) fix the mapping: `ConflictError(409,CONFLICT)`,
`NotFoundError(404,NOT_FOUND)`, `UnauthorizedError(401,UNAUTHORIZED)`,
`ForbiddenError(403,FORBIDDEN)`, `ValidationError(422,VALIDATION)`,
`BadRequestError(400,BAD_REQUEST)`. `GlobalExceptionFilter`
(`src/common/filters/global-exception.filter.ts`) maps every error to
`ErrorEnvelope`; `class-validator` array messages are flattened to
`422 VALIDATION`; unknown errors become `500 INTERNAL` with `details` exposed
only when `NODE_ENV !== 'production'`.

**Rationale.** Clients (and our own e2e suite) need stable machine-readable
`code`s, not English strings. Centralising the mapping in one filter guarantees a
consistent envelope and consistent logging regardless of where the error
originated (use case, guard, controller, or framework).

**Trade-off / future.** The `details` shape is intentionally `any` for
flexibility; tightening it per-code (e.g. validation field list) is a future
typed improvement.

## 8. Known limitation: `raw_events.provider_event_id` is nullable

**Choice.** The `provider_event_id` column is `nullable: true`
(`src/persistence/entities/raw-event.entity.ts`) and the composite unique index
`UQ_raw_events_brand_type_provider_provider_event_id` therefore only dedupes when
`provider_event_id` is non-null (Postgres treats NULLs as distinct in unique
indexes).

**Rationale.** The column was left nullable at the schema level so the service
could accept provider events that legitimately have no native id; the
`idempotency_keys` table is then the sole dedup authority for those events.

**Trade-off / future.** Today the HTTP DTO (`CallbackPayloadDto`) actually marks
`providerEventId` as `@IsString() @IsNotEmpty()`, so the HTTP path requires it
and the divergence is invisible over the wire — but the schema permits it, which
is a latent footgun. Two clean options going forward: (a) add a partial unique
index `WHERE provider_event_id IS NOT NULL` and require the header key
otherwise, or (b) make `providerEventId` non-null in both the DTO and the column
and drop the nullable. This should be resolved before a non-HTTP ingestion path
is added.

## 9. Test strategy: dedicated `db-test`, truncate-per-suite, `maxWorkers: 1`

**Choice.** Unit specs (`*.spec.ts` under `src/`) mock the repository/ledger
ports and exercise use cases in isolation. E2E specs
(`test/*.e2e-spec.ts`, `test/jest-e2e.json`) boot the full Nest app via
`createTestApp()` (which points at the `db-test` container: `DB_PORT=5433`,
`DB_NAME=hireband_test`) and drive it with Supertest. Each spec `TRUNCATE`s all
four tables in `beforeAll`, and the e2e Jest config sets `maxWorkers: 1`.

**Rationale.** Money flows require testing against a **real** Postgres to catch
enum/unique/transaction behaviour that a mock hides. A second container keeps the
app DB clean; `TRUNCATE` per suite is fast and deterministic; serial execution
avoids two suites racing to register the same `(brand,email)` or `idempotency-key`
(the uniqueness is per-brand, and tests intentionally reuse brandA/brandB/K1).

**Trade-off / future.** Serial execution caps throughput; acceptable at this
size. Scaling would mean partitioning brands per worker (`brandA-w1`, etc.) or
spinning up ephemeral databases per worker.

## 10. `provider` is a path param — one canonical contract

**Choice.** Routes are `/api/webhooks/psp/:provider` and
`/api/webhooks/gsp/:provider` with `:provider` an opaque string. There is **no
per-provider schema branch**: every provider must map its native event onto the
single `CallbackPayloadDto` (`{providerEventId, amount, currency, reference?,
occurredAt?}`).

**Rationale.** A single canonical contract keeps the persistence, idempotency,
and ledger paths identical for every provider, and lets `curl` impersonate any
provider for testing. New providers integrate by writing an adapter that produces
the canonical DTO — no core change.

**Trade-off / future.** Today that mapping is the caller's responsibility (there
is no adapter layer in-process). A future `ProviderAdapter` registry (one class
per provider, each exposing `normalize(rawRequest) -> CallbackPayloadDto` +
`verifySignature`) is the obvious extension and slots in above the controller
without touching the use case.

## 11. `JWT_SECRET` is a placeholder — must be overridden in production

**Choice.** `.env.example` ships `JWT_SECRET=replace-with-a-real-secret`. The
`zod` env schema only enforces `min(1)`, so the placeholder passes validation.

**Rationale.** A non-empty default keeps local bring-up frictionless; secrets are
a deployment concern.

**Trade-off / future.** Production **must** override this with a high-entropy
secret injected via the environment/secret manager (not committed), and should
define a rotation plan (the `jti`+sessions model already supports issuing a new
token without a password change). A follow-up hardening: fail boot when
`NODE_ENV=production` and `JWT_SECRET` equals the placeholder or is shorter than
a minimum length.

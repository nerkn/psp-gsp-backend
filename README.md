# HireBand Backend

NestJS + TypeORM + PostgreSQL backend that demonstrates the hard parts of a
multi-tenant payment/tax platform: **identity & sessions**, **idempotent
PSP/GSP webhook ingestion**, **per-tenant data isolation**, and a
**ledger-ready outbox** for downstream balance writes. All design choices are
documented in [DECISIONS.md](./DECISIONS.md); the HTTP surface is specified in
[API.md](./API.md).

## Tech stack

| Concern | Choice |
|---|---|
| Runtime / language | Node.js 20+, TypeScript 5.4 |
| Framework | NestJS 10 |
| ORM | TypeORM 0.3 (`synchronize: false`, migrations only) |
| Database | PostgreSQL 16 (`postgres:16-alpine`) via `pg` |
| Auth | Passport-JWT + `@nestjs/jwt`, bcrypt password hashing |
| Validation | `class-validator` + `class-transformer` |
| Config | `@nestjs/config` + `zod` schema validation |
| Logging | `nestjs-pino` 4 (JSON; `pino-pretty` in dev) |
| API docs | `@nestjs/swagger` 7 (Swagger UI + OpenAPI JSON) |
| Tests | Jest 29 + `ts-jest`, Supertest for e2e |

## Prerequisites

- Node.js 20+ (developed on Node 20; 24 verified locally)
- Docker + Docker Compose (for PostgreSQL)
- `npm` (packages are installed locally, not via any package manager we install for you)

## Quick start

```bash
# 1. Start Postgres (app db on :5432, test db on :5433)
docker compose up -d postgres db-test

# 2. Configure environment
cp .env.example .env

# 3. Install deps + apply the schema migration
npm install
npm run migration:run

# 4. Run the API (watch mode)
npm run start:dev
```

The API is then reachable at `http://localhost:3000/api`, Swagger UI at
`http://localhost:3000/api/docs`, and OpenAPI JSON at
`http://localhost:3000/api/docs-json`.

### One-command run

```bash
docker compose up -d postgres && \
  npm install && \
  npm run migration:run && \
  npm run start:dev
```

## Configuration

All variables are loaded from `.env` (a tiny loader in `src/config/env.ts` and
`src/persistence/data-source.ts` reads it) and validated with a `zod` schema.
Missing/invalid config fails fast at boot.

| Variable | Default in `.env.example` | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP listen port |
| `DB_HOST` | `localhost` | Postgres host |
| `DB_PORT` | `5432` | Postgres port (app) |
| `DB_USER` | `hireband` | Postgres user |
| `DB_PASSWORD` | `hireband` | Postgres password |
| `DB_NAME` | `hireband` | App database |
| `DB_TEST_NAME` | `hireband_test` | E2E database (on port 5433) |
| `JWT_SECRET` | `replace-with-a-real-secret` | HMAC secret for JWTs — **must be overridden in production** |
| `JWT_EXPIRES_IN` | `1h` | Access-token lifetime (`<n>(h\|m\|s)`) |
| `NODE_ENV` | `development` | Enables `pino-pretty`; gates internal-error detail in `GlobalExceptionFilter` |

## Database & migrations

Schema is **never** auto-synced. `synchronize: false` is set in both the runtime
TypeORM module (`src/persistence/persistence.module.ts`) and the CLI
`DataSource` (`src/persistence/data-source.ts`). The only way schema changes is
via TypeORM migrations, generated/run/reverted through the CLI data source:

```bash
# Generate a new migration from entity changes (name is the trailing arg)
npm run migration:generate -- src/persistence/migrations/MyMigration

# Apply pending migrations
npm run migration:run

# Roll back the last migration
npm run migration:revert
```

The initial schema lives in `src/persistence/migrations/1782828691088-InitSchema.ts`
and creates four tables — `users`, `sessions`, `raw_events`, `idempotency_keys` —
with the tenant-scoped unique indexes (e.g.
`UQ_raw_events_brand_type_provider_provider_event_id`,
`UQ_idempotency_keys_brand_key`, `UQ_users_brand_email`).

## Project structure

```
src/
  main.ts                          Bootstrap: Swagger, ValidationPipe, GlobalExceptionFilter, /api prefix
  app.module.ts                    Root module: pino logging, CorrelationIdMiddleware, feature modules
  config/env.ts                    zod-validated env config
  common/
    dto/error-response.dto.ts      ErrorEnvelope shape
    errors/                        AppError + Conflict/NotFound/Unauthorized/Forbidden/Validation/BadRequest
    filters/global-exception.filter.ts   Maps every error to ErrorEnvelope; logs warn(4xx)/error(5xx)
    middleware/correlation-id.middleware.ts   Reads/echoes X-Correlation-Id on every response
    decorators/current-user.decorator.ts
    health/                        GET /api/health
  identity/
    application/dto/               RegisterDto, LoginDto, AuthResponseDto, ProfileDto
    application/use-cases/         register, login (creates session + JWT)
    domain/ports/                  user + session repository ports
    infrastructure/                users/sessions repos, JwtStrategy, bcrypt PasswordHasher
    presentation/                  AuthController, ProfileController, JwtAuthGuard
  callbacks/
    application/dto/               CallbackPayloadDto, CallbackResultDto
    application/use-cases/         HandleCallbackUseCase (idempotent persist + outbox ledger handoff)
    domain/ports/                  raw-event, idempotency, ledger ports
    infrastructure/                raw-events/idempotency repos, NoOpLedgerAdapter (LEDGER_PORT)
    presentation/                  WebhooksController (POST /webhooks/psp/:provider, /gsp/:provider)
  persistence/
    data-source.ts                 TypeORM CLI DataSource (synchronize:false)
    persistence.module.ts          TypeORM root config (synchronize:false, migrations:[])
    entities/                      user, session, raw-event, idempotency-key
    migrations/                    InitSchema + future migrations
test/
  helpers/e2e-setup.ts             createTestApp (db-test), truncateAll, registerAndLogin
  webhook-contract.e2e-spec.ts     DTO + HTTP contract for callbacks
  callback-idempotency.e2e-spec.ts Header vs derived key, 201 vs 200, same-id replay
  tenant-leakage.e2e-spec.ts       Cross-brand isolation across auth, storage, idempotency
```

## Testing

```bash
npm test            # unit specs (jest, mocked ports)
npm run test:e2e    # integration specs (Supertest against real Postgres)
```

Unit specs (`*.spec.ts` in `src/`) mock repository/ledger ports and exercise the
use cases in isolation (register/login, handle-callback happy/replay/ledger-failure).

E2E specs (`test/*.e2e-spec.ts`, `test/jest-e2e.json`) boot the full Nest app via
`createTestApp()` and drive it with Supertest against a **real Postgres**:

- `webhook-contract.e2e-spec.ts` — `CallbackPayloadDto` validation (class-validator)
  and the HTTP contract (201 valid, VALIDATION envelope on missing/extra fields).
- `callback-idempotency.e2e-spec.ts` — header key, derived key, 201-vs-200,
  same-id replay, distinct payload isolation, status transitions to `processed`.
- `tenant-leakage.e2e-spec.ts` — same email/key under two brands stay isolated
  across `users`, `raw_events`, `idempotency_keys`, and `/profile/me`.

The e2e suite uses the dedicated **`db-test`** container (`db=hireband_test`,
port `5433`). Each spec `TRUNCATE`s all tables in `beforeAll`, and the suite runs
with `maxWorkers: 1` to avoid brand/cross-test collision. Before the first e2e
run, apply migrations to the test database once:

```bash
DB_PORT=5433 DB_NAME=hireband_test npm run migration:run
```

## API docs

- Swagger UI: `http://localhost:3000/api/docs`
- OpenAPI JSON: `http://localhost:3000/api/docs-json`
- Full request/response reference: [API.md](./API.md)

## Scripts

| Script | Command |
|---|---|
| `start` | `node dist/main.js` |
| `start:dev` | `nest start --watch` |
| `build` | `nest build` |
| `test` | `jest --passWithNoTests` |
| `test:e2e` | `jest --config ./test/jest-e2e.json` |
| `lint` | `eslint "{src,apps,libs,test}/**/*.ts" --fix` |
| `typeorm` | `typeorm-ts-node-commonjs` (CLI base) |
| `migration:generate` | `… migration:generate -d src/persistence/data-source.ts` |
| `migration:run` | `… migration:run -d src/persistence/data-source.ts` |
| `migration:revert` | `… migration:revert -d src/persistence/data-source.ts` |

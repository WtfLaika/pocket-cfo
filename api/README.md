# Pocket CFO API

NestJS 12 + PostgreSQL backend for the Pocket CFO mobile app. It replaces the app's mocked data (accounts, transactions, budgets, recurring payments, insights, sync, export) with real, persisted, multi-tenant features.

| Concern | Choice |
| --- | --- |
| Framework | NestJS 12 (ESM), Express adapter, URI versioning (`/v1`) |
| Database | PostgreSQL 16 via Prisma 7 (`@prisma/adapter-pg`), UUIDv7 keys |
| Jobs | BullMQ on Redis: simulated bank sync, repeatable scheduler |
| Realtime | Socket.IO gateway (`/realtime` namespace), per-user rooms |
| Validation | Zod schemas through Nest's `StandardSchemaValidationPipe`; the same schemas feed OpenAPI |
| Auth | Google OAuth2/OIDC ID-token exchange + email/password (argon2id); short-lived JWT access tokens + rotating refresh tokens |
| Tests | Vitest unit tests + Supertest e2e against real Postgres and Redis |

## Quick start

```bash
cd api
cp .env.example .env            # then set JWT_ACCESS_SECRET (openssl rand -base64 48)
docker compose up -d --wait     # Postgres :5433, Redis :6380
bun install
bun run prisma:generate
bun run prisma:migrate          # applies migrations
bun run prisma:seed             # demo@pocketcfo.app / demo-password-123 (development only)
bun run start:dev               # http://localhost:4000, Swagger UI at /docs
```

Scripts: `lint`, `typecheck`, `test`, `test:e2e`, `test:cov`, `build`, `start:prod`.

## Architecture

```
src/
  config/        zod-validated environment (fails fast at boot)
  common/        money, pagination cursors, dates, error filter, request-id logging
  auth/          register / login / google / refresh / logout, JWT guard (global, opt-out with @Public)
  users/         GET/PATCH /me (currency, locale, onboarding flag)
  accounts/      CRUD + net-worth summary
  transactions/  cursor pagination + filters; writes adjust account balances atomically
  budgets/       limits per category; spent/remaining computed per month from the ledger
  recurring/     pure detector (monthly cadence, price-change) + refresh endpoint
  insights/      period summary, period-over-period change, 12-point trend, top categories
  sync/          BullMQ queue, processor, scheduler, status endpoint (simulated bank)
  exports/       streamed CSV, PDF report
  realtime/      authenticated Socket.IO gateway fed by domain events
  health/        /health/live and /health/ready (Postgres + Redis)
prisma/          schema, migrations, idempotent seed
test/            e2e specs, fakes for Google and the bank
```

### Decisions worth knowing

- **Money is integer minor units** (`BIGINT` in Postgres, `amountMinor` in JSON). No floats anywhere; the app converts for display. JPY has exponent 0, everything else 2.
- **Tenant isolation by construction.** Every query includes `userId`; writes use `updateMany`/`deleteMany` with the owner in the `WHERE` clause. Cross-tenant access returns 404, not 403 (no existence oracle). Covered by an e2e test.
- **Balances stay consistent.** Creating, editing, moving or deleting a transaction updates the account balance in the same DB transaction using atomic `increment`/`decrement`.
- **Refresh-token rotation with reuse detection.** Opaque 384-bit tokens, stored as SHA-256 hashes. A token can be spent once (atomic `updateMany ... WHERE usedAt IS NULL`); replaying a spent token revokes the whole token family. Expired tokens are purged by a nightly cron.
- **Google sign-in** exchanges an ID token obtained on-device (Authorization Code + PKCE via `expo-auth-session`) for the API's own tokens. Accounts are linked by email only when Google reports the email as verified, which prevents pre-registration takeover. Set `GOOGLE_CLIENT_IDS` to enable it; the verifier sits behind an abstract class so tests and future providers can swap it.
- **Login timing:** unknown emails verify against a dummy argon2 hash so response time does not reveal which emails are registered.
- **Sync is a simulation** (`SimulatedBank`, ~10% failure rate) behind the same queue/worker/event pipeline a real aggregator would use: 3 attempts with exponential backoff, `FAILED` state and `SyncEvent` history after the last one, one job per account (`jobId`) so repeated taps collapse. The repeatable "sync everything" job lives in Redis, so it fires once per tick however many API instances run.
- **Exports stream.** CSV is produced in 500-row batches through `csv-stringify`; free-text cells are neutralised against spreadsheet formula injection. The PDF uses the built-in Helvetica font, so it only renders Latin-1 text.
- **Errors** share one envelope (`statusCode`, `error`, `message`, `requestId`, `path`, `timestamp`); Prisma errors map to 404/409 and internals never leak. Each response carries `x-request-id`.
- **Logging** uses Nest's built-in `ConsoleLogger` (JSON in production, sensitive keys redacted); one structured line per request, query strings omitted.
- **Currency:** one per user. Amounts are stored as minor units with no conversion, so `PATCH /v1/me` answers 409 to a currency change once a non-zero balance, transaction, budget or recurring payment exists.
- **Rate limiting:** 120 req/min/IP globally, 10/min on credential endpoints, 60/min on token refresh. The default store is in-memory; use a Redis-backed `ThrottlerStorage` when running several instances.

## API surface (all under `/v1`, bearer auth unless noted)

| Area | Endpoints |
| --- | --- |
| Auth (public) | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout` |
| Profile | `GET /me`, `PATCH /me` |
| Accounts | `GET /accounts`, `GET /accounts/summary`, `GET/PATCH/DELETE /accounts/:id`, `POST /accounts` |
| Transactions | `GET /transactions?limit&cursor&category&accountId&type&search&from&to`, `POST`, `GET/PATCH/DELETE /transactions/:id` |
| Budgets | `GET /budgets?month=YYYY-MM`, `POST`, `PATCH/DELETE /budgets/:id` |
| Recurring | `GET /recurring`, `POST /recurring/refresh` |
| Insights | `GET /insights/summary?days=30` |
| Sync | `POST /sync`, `POST /sync/accounts/:id` (202), `GET /sync/status` |
| Export | `GET /exports/transactions.csv`, `GET /exports/report.pdf` (`from`, `to`) |
| Health (unversioned, public) | `GET /health/live`, `GET /health/ready` |

Realtime: connect to `/realtime` with `io(url + '/realtime', { auth: { token: accessToken } })`. Events: `transaction.created|updated|deleted`, `account.synced`, `sync.failed`. The server disconnects the socket when the access token expires (reason `io server disconnect`). Refresh the token and call `connect()` again, then refetch, because events sent in between are not replayed.

## Testing

```bash
bun run test        # unit: money, cursors, dates, budgets, recurring detector, insights math, CSV safety
bun run test:e2e    # needs Postgres + Redis (docker compose up -d); uses its own pocketcfo_test DB and Redis DB 15
```

CI (`.github/workflows/api.yml`) runs lint, typecheck, unit, e2e against service containers, build, and a Docker image build.

## Deployment

```bash
docker build -t pocket-cfo-api .
docker run -p 4000:4000 --env-file .env pocket-cfo-api
```

The image is multi-stage, runs as a non-root user, applies pending migrations on start (`RUN_MIGRATIONS=false` to opt out) and exposes a `HEALTHCHECK` on `/health/live`. Use `/health/ready` for readiness probes.

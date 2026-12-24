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
  recurring/     detector (monthly, price-change) + refresh; user-scheduled payments (weekly to yearly) posted by a BullMQ job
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
- **Google sign-in** exchanges an ID token obtained on-device (iOS: Authorization Code + PKCE via `expo-auth-session`; Android: Google's native account picker, whose tokens are issued for the Web client ID) for the API's own tokens. Signing in never creates an account: an unknown Google user gets `404`, and the app sends them to the create-account form, whose Google button repeats the request with `createAccount: true`. A Google sign-in joins an existing account by email (with or without a password) only when Google reports the email as verified; otherwise it answers 401. Registration does not verify addresses, so someone could register an address before its owner does. When Google vouches for the owner, linking to a password account therefore ends every session that account already had (the same revocation as "sign out everywhere"), which cuts off anyone who registered it first. The password itself is kept, so a squatter who knows it could still sign in afterwards; closing that needs email verification at registration. Set `GOOGLE_CLIENT_IDS` (the iOS and Web client IDs) to enable it; the verifier sits behind an abstract class so tests and future providers can swap it.
- **Access tokens are verified against the database.** The signature and expiry are checked first, then one primary-key read confirms the account exists and that the token's `ver` equals the user's current `sessionsVersion`. That read is the price of cutting off deleted accounts and signed-out devices before the 15-minute expiry; both the HTTP guard and the realtime handshake go through `TokenService.verifyAccessToken`.
- **Account deletion** (`DELETE /v1/me`, required by app-store rules and GDPR) needs a second proof of identity, so a stolen access token alone cannot erase an account: the account's password, or a fresh Google ID token for the Google identity linked to it. A wrong proof answers 403 (not 401, which the app reads as an expired session). Every table references `users` with `ON DELETE CASCADE`, so one delete removes the profile, identities, refresh tokens, accounts, transactions, budgets, recurring payments and sync history; the user's sockets are closed. Access tokens are checked against the account on every request and socket handshake (see below), so one issued before the deletion is refused with 401 at once. After a plain logout (one device) the access token still verifies until `JWT_ACCESS_TTL` (15 minutes by default) runs out.
- **Sign out everywhere** (`DELETE /v1/me/sessions`) revokes every refresh token of the user, used or not, so no device can renew its session, and closes their realtime sockets. It needs no second proof: the worst a stolen token can do is make the owner sign in again, and it is what someone does after losing a device. It also bumps the user's `sessionsVersion`, which is stamped into every access token as `ver`, so tokens issued before it are refused at once on every device, and sockets cannot reconnect with them. Token issuing (login, refresh) and the sign-out lock the user's row, so a refresh racing the sign-out cannot leave a live session behind.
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
| Profile | `GET /me`, `PATCH /me`, `DELETE /me` (permanent; body `{ password }` or `{ idToken }` confirms identity, 204), `DELETE /me/sessions` (sign out everywhere, 204) |
| Accounts | `GET /accounts`, `GET /accounts/summary`, `GET/PATCH/DELETE /accounts/:id`, `POST /accounts` |
| Transactions | `GET /transactions?limit&cursor&category&accountId&type&search&from&to`, `POST`, `GET/PATCH/DELETE /transactions/:id` |
| Budgets | `GET /budgets?month=YYYY-MM`, `POST`, `PATCH/DELETE /budgets/:id` |
| Recurring | `GET /recurring`, `POST /recurring`, `PATCH /recurring/:id`, `DELETE /recurring/:id`, `POST /recurring/:id/skip`, `POST /recurring/refresh` |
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

## CI/CD

`.github/workflows/api.yml` runs on every pull request and every push to `main` that touches `api/`:

| Job      | What it does |
| -------- | ------------ |
| `verify` | lint, typecheck, unit tests, applies every migration to an empty database and fails if `schema.prisma` has changes without a migration (`prisma migrate diff --exit-code`), e2e tests against Postgres and Redis, build. On pull requests it also warns about `DROP` / `TRUNCATE` / `DELETE FROM` in new migrations. |
| `image`  | builds the production image, boots it in production mode against Postgres and Redis (so the entrypoint applies the migrations), and requires `/health/live`, `/health/ready` and a `401` from `GET /v1/recurring`. Nothing is pushed. |
| `deploy` | `main` only, after both jobs pass and a reviewer approves the `production` environment: uploads `api/` to Railway with `railway up`, waits for the new deployment to reach `SUCCESS`, then smoke-tests the public URL. |

`.github/workflows/security.yml` scans the whole history for leaked secrets (gitleaks) and audits dependencies (`bun audit`) on every push, pull request and weekly. The API audit blocks on high severity; the client audit only warns because its findings are in Expo build tooling.

Railway builds the same `Dockerfile` that CI boots (`railway.json`) and only switches traffic once `/health/live` passes, so a deployment that fails to start leaves the previous one serving. The service runs a single replica because migrations run on boot.

### One-time setup

1. Railway: create a **project token** for the `pocket-cfo-api` project, `production` environment (Project Settings, Tokens).
2. GitHub, Settings, Environments, new environment `production`:
   - Required reviewers: yourself, so every deploy waits for your approval.
   - Secret `RAILWAY_TOKEN`: the project token.
   - Variable `API_URL`: the public URL of the API, for example `https://api-production-8d48bb45.up.railway.app`.
3. Optional: protect `main` and require the `verify` and `image` checks.

Take a Postgres backup before approving a deploy that includes a migration: migrations run automatically when the new version boots.

### Rolling back

Railway dashboard, `api` service, Deployments, pick the previous deployment, Rollback. Rolling back does not undo migrations, so write migrations that the previous version can still run against (add columns before using them, drop them a release later).

## Deployment (manual)

```bash
docker build -t pocket-cfo-api .
docker run -p 4000:4000 --env-file .env pocket-cfo-api
```

The image is multi-stage, runs as a non-root user, applies pending migrations on start (`RUN_MIGRATIONS=false` to opt out) and exposes a `HEALTHCHECK` on `/health/live`. Use `/health/ready` for readiness probes.

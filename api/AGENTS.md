This is a NestJS 12 + Prisma 7 + PostgreSQL + Redis API (ESM, Bun for package management, Node at runtime). Prioritize correctness, tenant isolation and predictable behavior. See [README.md](README.md) for setup and architecture.

## Commands

Run everything inside `api/`.

```bash
docker compose up -d --wait   # Postgres :5433, Redis :6380
bun run start:dev             # http://localhost:4000, Swagger at /docs
bun run lint                  # oxlint, type-aware
bun run typecheck             # tsc --noEmit
bun run test                  # Vitest unit tests
bun run test:e2e              # Supertest against real Postgres + Redis
bun run prisma:migrate        # create/apply a migration in development
bun run prisma:generate       # regenerate the client after editing schema.prisma
```

Run lint, typecheck and tests before declaring any task done. Load the `nestjs-best-practices` skill when writing or refactoring Nest code, and `nestjs-code-review` before merging; for queries and migrations use `prisma-client-api` / `prisma-cli`, and `api-security-best-practices` for anything touching auth or input.

## Code style

Follow the existing conventions in `src/`. When this section and the code disagree, fix the code or ask; do not invent a third style.

### Project structure

- One feature module per domain folder (`accounts/`, `transactions/`, ...), each with `*.module.ts`, `*.controller.ts`, `*.service.ts`, and `*.schemas.ts` (Zod). Put cross-cutting code in `common/` and configuration in `config/`. Do not import one feature's internals from another; export a service from its module instead.
- Avoid circular module dependencies. If two features need each other, extract the shared piece or communicate through domain events (`common/events.ts`, `@nestjs/event-emitter`) as `realtime/` does.
- Keep a single responsibility per class. Controllers translate HTTP to a service call and nothing else; services hold business rules; pure logic (money, dates, cursors, the recurring detector) lives in plain functions that can be unit-tested without Nest.
- Do not edit `src/generated/` (Prisma output) by hand.

### TypeScript and modules

- Strict mode. No `any` (the lint rule is off for decorators and Prisma edge cases, not for convenience); use `unknown` and narrow it. Annotate return types of public service methods and exported functions.
- ESM: relative imports end in `.js` (`'../common/money/money.js'`). Use `import type` for type-only imports.
- Name files in kebab-case with a role suffix (`token.service.ts`, `jwt-auth.guard.ts`, `all-exceptions.filter.ts`), classes in PascalCase, and tests `*.spec.ts` beside the code or `*.e2e-spec.ts` in `test/`.

### Dependency injection

- Constructor injection only, with `private readonly` parameters. No `ModuleRef.get`, no `new Service()`, no service locator.
- Depend on abstractions at external boundaries, so tests and future providers can swap them. For example, `GoogleIdTokenVerifier` and `SimulatedBank` are replaced by fakes in `test/`. Use an abstract class or an injection token, not a string.
- Keep providers singleton-scoped. Request-scoped providers need a stated reason, because they make everything that depends on them request-scoped too.
- Use `forwardRef` only as a last resort, after trying to remove the cycle.

### Controllers, validation and serialization

- Validate every `@Body`, `@Param` and `@Query` with a Zod schema through the validation pipe (`@Body({ schema })`). Never read `req.body` directly. Derive DTO types from the schema (`z.infer`), so the OpenAPI docs, runtime validation and types cannot drift.
- Never return Prisma entities. Map them to view types (`account.view.ts`) so internal columns (`passwordHash`, `userId`, token hashes) cannot leak, and so `BigInt` becomes the `amountMinor` number the wire format uses.
- Version routes through URI versioning (`/v1`). A breaking response change means a new version, not an edit.
- Document every route for Swagger (`@ApiTags`, `@ApiBearerAuth`, response schemas) and use explicit status codes (`@HttpCode`).
- Validate ids with the `uuidParam` schema from `common/finance.ts`.

### Errors

- Throw Nest `HttpException` subclasses (`NotFoundException`, `ConflictException`, ...) from services. Do not return `null` to signal failure or throw bare `Error` for expected cases.
- The global exception filter (`common/filters/all-exceptions.filter.ts`) owns the error envelope. Do not build error bodies in controllers, and do not leak stack traces or SQL errors to the client.
- Every promise is awaited or deliberately handled; `no-floating-promises` is an error. Event handlers and queue processors catch and log their own failures so one bad job cannot crash the process.
- A resource that belongs to another user is a 404, not a 403, so ids cannot be probed.

### Database (Prisma)

- Every query is scoped by `userId`. Fetch with `findFirst({ where: { id, userId } })` and write with `updateMany` / `deleteMany` carrying the owner in the `WHERE` clause. A missing `userId` filter is a security bug.
- Multi-step writes that must stay consistent (a transaction and the account balance, token rotation) run in one `prisma.$transaction`, using atomic `increment` / `decrement` rather than read-modify-write.
- Money is integer minor units (`BIGINT` / `amountMinor`). Use the helpers in `common/money`; never use floats. JPY has exponent 0.
- Avoid N+1 queries: use `include` / `select`, `Promise.all` for independent reads, or a single aggregate (`groupBy`). Select only the columns you return. Paginate lists with cursors (`common/pagination`), never unbounded `findMany`.
- Schema changes are migrations (`prisma migrate dev`), committed with the code that needs them. Never `db push` against a shared database, and never edit an applied migration. Add an index for every new filter or sort path.

### Security

- Authentication is global: `JwtAuthGuard` protects every route, and `@Public()` is the explicit opt-out. Authorization (ownership, roles) is checked in guards or in the query itself, never trusted from the request body.
- Credentials and token routes are rate limited (`@nestjs/throttler`). Anything new that is expensive or unauthenticated needs a limit too.
- Hash passwords with argon2id; store refresh tokens only as SHA-256 hashes and look them up by hash; never compare raw secrets with `===`, and keep login timing flat (unknown emails verify against a dummy hash). Do not log tokens, passwords or `Authorization` headers (request logging redacts them; keep it that way).
- Sanitize anything that ends up in an export or a document (CSV cells are neutralized against formula injection).
- Keep `helmet` and the CORS allow-list in `setup-app.ts` when changing bootstrap code, and do not widen CORS to `*`.

### Configuration and logging

- Read configuration only through the validated env module (`config/env.ts`, Zod, fails fast at boot) and `ConfigService`. Do not touch `process.env` elsewhere, and add every new variable to `.env.example` and the schema together. Never commit `.env`.
- Log with Nest's `Logger` (`new Logger(Class.name)`), never `console.*`. Include identifiers, not payloads. Use `log` for lifecycle, `warn` for recoverable, `error` with the error object for failures.
- Support graceful shutdown (`enableShutdownHooks`): close queues, sockets and the Prisma client in `onModuleDestroy`.

### Queues, events and realtime

- Background work runs in BullMQ processors with retries, exponential backoff and a `jobId` so repeated requests collapse. Jobs must be idempotent.
- Emit domain events after the data is committed, not before. The realtime gateway authenticates the handshake and emits only to the owning user's room.

### Testing

- Unit-test services and pure functions with Vitest and `Test.createTestingModule`, replacing external services (Google, the bank, Redis) with fakes. Do not mock Prisma for query logic; cover that in e2e.
- E2E tests (`test/*.e2e-spec.ts`) run through Supertest against real Postgres and Redis. Cover the happy path, validation failure, 401, and cross-tenant access (404) for every new endpoint.
- A bug fix comes with a test that fails without it. Tests never depend on each other's data or on execution order.

### Health and operations

- Keep `/health/live` and `/health/ready` accurate: a new hard dependency gets a readiness check. The Docker image runs as non-root and applies `prisma migrate deploy` on start.

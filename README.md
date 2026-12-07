# Pocket CFO

Personal-finance app: an Expo / React Native client and a NestJS API.

```
.
├── client/   Expo SDK 57, React Native 0.86, Expo Router, NativeWind, Zustand, TanStack Query
├── api/      NestJS 12, Prisma 7, PostgreSQL 16, Redis + BullMQ, Socket.IO, Swagger
└── .github/workflows/   app.yml (client CI), api.yml (api CI + Docker build)
```

The packages are independent (no workspace hoisting): each has its own lockfile and `node_modules`, which keeps Metro and the API Docker build simple. The root `package.json` only holds convenience scripts.

## Quick start

```bash
bun run install:all        # install both packages

# API (needs Docker for Postgres and Redis)
cd api
cp .env.example .env
docker compose up -d --wait   # Postgres :5433, Redis :6380
bun run prisma:generate && bun run prisma:migrate && bun run prisma:seed
bun run start:dev          # http://localhost:3000/docs

# Client (needs a development build; the API URL is derived automatically in dev)
cd client
bun run ios                # or: bun run android, then bun run start
```

Demo user after seeding: `demo@pocketcfo.app` / `demo-password-123`.

## Common scripts (from the repo root)

| Script                                  | Does                                  |
| --------------------------------------- | ------------------------------------- |
| `bun run lint` / `typecheck` / `test`   | Runs the check in `client` then `api` |
| `bun run client`, `client:ios`, `client:android` | Start the Expo app           |
| `bun run api`, `api:up`, `api:down`     | Start the API / its Docker services   |

See [api/README.md](api/README.md) for the API architecture and endpoints, and [client/AGENTS.md](client/AGENTS.md) for client conventions.

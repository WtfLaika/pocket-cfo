# Pocket CFO monorepo

Two independent packages, each with its own `package.json`, `bun.lock` and `node_modules`. Run commands inside the package you are changing.

| Path      | What                                      | Instructions                      |
| --------- | ----------------------------------------- | --------------------------------- |
| `client/` | Expo / React Native app (Expo Router)     | [client/AGENTS.md](client/AGENTS.md) — read before touching Expo APIs |
| `api/`    | NestJS 12 + Prisma 7 + PostgreSQL + Redis | [api/AGENTS.md](api/AGENTS.md) — code style and rules; setup in [api/README.md](api/README.md) |

Shared at the repo root: `.agents/skills` (agent skills, symlinked from `.claude/skills`), `.github/workflows` (`app.yml` for `client/**`, `api.yml` for `api/**`), `LICENSE`.

Before declaring a task done, run lint and typecheck in every package you changed (`bun run lint`, `bun run typecheck`; the root scripts run both packages).

A Husky `pre-commit` hook runs lint-staged (configs in `client/lint-staged.config.mjs` and `api/lint-staged.config.mjs`): ESLint on staged client files, Prettier + oxlint on staged api files, and `tsc --noEmit` for each package with staged TypeScript. Run `bun install` at the repo root (or `bun run install:all`) to enable it.

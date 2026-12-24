# Pocket CFO monorepo

Two independent packages, each with its own `package.json`, `bun.lock` and `node_modules`. Run commands inside the package you are changing.

| Path      | What                                      | Instructions                      |
| --------- | ----------------------------------------- | --------------------------------- |
| `client/` | Expo / React Native app (Expo Router)     | [client/AGENTS.md](client/AGENTS.md) — read before touching Expo APIs |
| `api/`    | NestJS 12 + Prisma 7 + PostgreSQL + Redis | [api/AGENTS.md](api/AGENTS.md) — code style and rules; setup in [api/README.md](api/README.md) |

Shared at the repo root: `.agents/skills` (agent skills, symlinked from `.claude/skills`), `.github/workflows` (`app.yml` for `client/**`, `api.yml` for `api/**`), `LICENSE`.

Before declaring a task done, run lint and typecheck in every package you changed (`bun run lint`, `bun run typecheck`; the root scripts run both packages).

A Husky `pre-commit` hook runs lint-staged (configs in `client/lint-staged.config.mjs` and `api/lint-staged.config.mjs`): ESLint on staged client files, Prettier + oxlint on staged api files, and `tsc --noEmit` for each package with staged TypeScript. Run `bun install` at the repo root (or `bun run install:all`) to enable it.

## Agent security guard

`.claude/settings.json` and `.claude/hooks/guard-sensitive.mjs` stop agents from reading, editing, copying or deleting secrets (`.env` and `.env.*` except the templates `.env.example`, `.env.sample`, `.env.template` and `.env.dist`; keys and keystores; Firebase config; `~/.ssh`, `~/.aws`; CLI tokens). Do not try to work around a block: put new variables in `.env.example` with placeholder values and ask the user to set the real ones.

- Static `permissions.deny` / `ask` rules also cover Railway and Expo MCP tools (listing variables and credentials is denied; deploys, deletes and restores ask first).
- The `PreToolUse` hook splits every shell command into simple commands and judges each one, looks inside `bash -c` / `eval`, and treats shell globs (`.env*`, `.e?v`, `.*`, `*.pem`) as possible secret files. It also blocks secret-looking content in written files and shell commands, and asks before force pushes, `git clean -x`, destructive Prisma / SQL / Docker commands, network transfers (`curl`, `scp`), `--no-verify`, and edits to the guard files.
- `Grep` with `output_mode: "content"` and secret-like text (`token`, `secret`, `DATABASE_URL`, ...) must set `type` or `glob`, so env and key files cannot match.
- Blocks are appended to `.claude/logs/security-audit.log` (gitignored; tool and reason only, never contents).
- Run the guard's tests with `node --test .claude/hooks/guard-sensitive.test.mjs`. It is pattern matching, not a sandbox: values built at run time cannot be seen.

# AGENTS.md

Multi-provider AI chat workspace built with Next.js App Router — bring-your-own API keys, encrypted credential storage, streaming chat, conversation persistence, UI personalization, and a Tauri v2 desktop shell.

## Setup commands

- Install deps: `pnpm install` (Node 22+, pnpm 11.8.0 — pinned by `packageManager`)
- Start dev:    `pnpm dev` → http://localhost:3000
- Build:        `pnpm build` (Next standalone output; `prebuild` stubs native bindings)
- Test:         `pnpm test`
- E2E:          `pnpm test:e2e` (Playwright; `pnpm test:e2e:install` fetches the browser)
- Lint:         `pnpm lint`
- Typecheck:    `pnpm typecheck`
- Database:     `pnpm db:generate` / `pnpm db:init` (SQLite) / `pnpm db:migrate` (PostgreSQL)
- Quality gate: `pnpm quality:check` (lint + complexity regression) · `pnpm db:drift-check` (Prisma schema parity)

`pnpm install` also wires the pre-commit hook (`prepare` → `core.hooksPath=.githooks`).

## Project layout

- `src/app/` — App Router pages and API routes (`src/app/api/**/route.ts`, 18 handlers)
- `src/components/` — UI: chat, sidebar, projects, settings, auth, theme, plus shadcn `ui/`
- `src/hooks/` — `useChat`, `useApiKeys`, `usePreferences`, `useProviders`, `useJsonResource`
- `src/lib/` — `ai/`, `auth/`, `crypto/`, `db/`, `email/`, `api/`, plus metrics, tracing, alerting, cache, rate limiting
- `src/stores/` — Zustand stores (chat, personalization, toast)
- `src/types/`, `src/validators/`, `src/test/` — shared types, Zod schemas, Vitest setup
- `prisma/` — dual schema: `schema.prisma` (PostgreSQL) + `schema.sqlite.prisma` (SQLite), selected by `prisma.config.ts` from `DATABASE_URL`
- `scripts/` — build helpers; `scripts/quality/` holds the lint, complexity, drift-check and hook tooling
- `src-tauri/` — Tauri v2 desktop shell (Rust); bundled via `scripts/build-desktop.mjs`
- `documents/` — ADRs (`documents/adr/`) and QA runbooks
- `public/openapi.json` — OpenAPI 3.0 contract for the HTTP API
- `.github/workflows/` — `ci.yml` (quality → test+typecheck → build → docker) and `desktop.yml` (Tauri installers)

## Code style

- TypeScript strict (`tsconfig.json: strict: true`); path alias `@/*` → `src/*`
- ESLint flat config `eslint.config.mjs` (`eslint-config-next` core-web-vitals + typescript); `pnpm lint` runs `--max-warnings 0`, so warnings fail the build
- No Prettier — formatting is ESLint's job; Tailwind CSS 4 with shadcn/ui tokens in `src/app/globals.css`
- Per-function complexity is gated: existing functions may not exceed their entry in `scripts/quality/complexity-baseline.json`, and new functions are capped at complexity 10. Refactor instead of raising the baseline — `pnpm quality:baseline` only prints the JSON, and baseline edits must be explicit and reviewed
- The parent directory holds a stray `package.json`/`pnpm-lock.yaml`; Next's tracing root is deliberately pinned via `outputFileTracingRoot` in `next.config.ts` — do not "fix" that pin

## Testing instructions

- Unit/integration: `pnpm test` (Vitest 4 — `node` project for `src/**/*.test.ts`, `jsdom` project for `src/**/*.test.tsx`)
- End-to-end: `pnpm test:e2e` (Playwright, specs in `e2e/`). The suite runs against the real server with its own database and its own seeded account — `scripts/e2e-server.mjs` sets `DATABASE_URL` before seeding, because the seeding helper reads it from the environment and would otherwise write the account into the developer's own database
- UI-only suite: `pnpm test:ui`
- The quality tooling has its own runner: `pnpm quality:test` (`node --test`)
- Co-locate tests as `*.test.ts` / `*.test.tsx` beside the source they cover; shared setup is `src/test/setup.ts`
- v8 coverage spans `src/lib`, `src/app/api`, `src/components`, `src/hooks`
- Lint, typecheck and the full test suite must be green before opening a PR

## PR & commit conventions

- Branch from `master`; never push directly to `master`
- Conventional commits with a scope, matching existing history: `feat(chat):`, `fix(metrics):`, `docs(adr):`, `chore(sidebar):`, `ci:`
- Record architectural decisions as a numbered ADR in `documents/adr/` (e.g. `001-encryption-choice.md`)
- Open PRs via `gh pr create` once CI is green; CI runs on `master`/`main`/`develop` and on every pull request

## Security

- Never commit secrets — `.env*` is gitignored except `.env.example`. `.env` holds `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_SECRET_KEY` (≥32 chars; AES-256-GCM + PBKDF2)
- User API keys are encrypted in `src/lib/crypto`; never log or return plaintext keys
- Rate limiting: production resolves to `RATE_LIMIT_BACKEND=redis-rest` and fails closed without valid Upstash credentials; single-instance deployments set `memory`
- Security headers and the CSP are centralized in `next.config.ts` — extend them there rather than weakening them per route
- `METRICS_TOKEN` gates `/api/metrics`; when unset, that endpoint must answer 404 in production
- Sentry is off until `NEXT_PUBLIC_SENTRY_DSN` is set. `src/lib/observability/sentry.ts` scrubs every report — no request body, no query string, no cookies, no credential headers, no identity — and the scrubber is unit-tested. Do not widen it
- The Sentry Node SDK imports `node:inspector`, and Turbopack turns that into a server chunk whose file name contains a colon, which Windows cannot create. `next.config.ts` aliases `node:inspector` to `src/lib/observability/node-inspector-stub.ts`; without that alias the standalone copy fails with `EINVAL` on Windows
- The Content-Security-Policy is centralized in `next.config.ts`. The Sentry ingest host is added to `connect-src` only when a DSN is configured, and it is derived from the DSN rather than written as a wildcard

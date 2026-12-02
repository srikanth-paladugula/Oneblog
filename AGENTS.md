---
title: OneBlog Agent Guide
description: Operational reference for AI coding agents working in the OneBlog repository, including workspace map, commands, invariants, and gotchas
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: reference
keywords:
  - agents
  - coding agents
  - developer guide
  - commands
  - architecture
---

## Repository Overview

OneBlog is a multi-user blog and research paper aggregator organized into four sub-projects:

| Folder   | Purpose                                                   | Runtime / Tooling                                       |
|----------|-----------------------------------------------------------|---------------------------------------------------------|
| `api/`   | REST API, authentication, scrapers, LLM client, scheduler | Node.js 22 (ESM), Fastify 5, Prisma 6, PostgreSQL 16    |
| `ui/`    | Responsive SPA reader, papers PDF viewer, bookmarks       | React 19, Vite 6, TailwindCSS, Radix UI, TanStack Query |
| `infra/` | Local container stack and Azure Container Apps IaC        | Docker Compose, Azure Bicep, PowerShell                 |
| `jobs/`  | Cross-browser end-to-end test suite                       | Playwright                                              |
| `docs/`  | Functional and technical documentation plus diagrams      | Markdown and vector diagrams                            |

Read `.github/copilot-instructions.md` alongside this file for the full project constitution.

## Essential Commands

Run commands inside the relevant workspace directory.

### Backend (`api/`)

```bash
npm install
npm run db:generate    # Regenerate Prisma Client after schema changes
npm run db:migrate     # Create/apply local PostgreSQL migration
npm run db:push        # Sync schema directly during prototyping
npm run db:seed        # Upsert singleton Setting row and default LLM providers
npm run dev            # Hot-reload Fastify API on http://localhost:3001
npm run build          # TypeScript compilation (tsc) to api/dist/
npm test               # Run Vitest unit and integration tests
npm run lint           # Run ESLint on api/src/
```

### Frontend (`ui/`)

```bash
npm install
npm run dev            # Vite dev server on http://localhost:5173 (proxies /api -> 3001)
npm run build          # Type-check (tsc -b) and build production bundle to ui/dist/
npm test               # Run Vitest + Testing Library unit tests
npm run lint           # Run ESLint across ui/
```

### End-to-End Tests (`jobs/`)

```bash
npm install
npx playwright install
npm test               # Starts API + UI servers via webServer config and runs specs
```

### Containers and Azure Infrastructure (`infra/`)

```bash
docker compose -f infra/docker-compose.yml up --build
az bicep build --file infra/main.bicep
```

## Architecture and Module Boundaries

### Backend Layering (`api/src/`)

Follow this dependency direction strictly:

`api/routes` -> `application/services` -> `infrastructure/repositories` -> `Prisma`

* Register new Fastify route plugins in `api/src/api/routes/index.ts` and wire them in `api/src/app.ts`.
* Place Zod input schemas in `api/src/domain/dtos/` and return formatted validation errors using `formatZodError` (`api/src/api/utils/format-zod-error.ts`).
* Keep external network calls inside `api/src/infrastructure/scraping/` and `api/src/infrastructure/llm/`.
* Protect admin endpoints with `preHandler: [requireAdmin]`.
* Keep `api/src/config/env.ts` as the single source of truth for validated environment variables.

### Frontend Structure (`ui/src/`)

* Top-level routes are declared in `ui/src/App.tsx` and wrapped with `ProtectedRoute` and `Layout` for authenticated pages.
* Blog and Paper workspaces split into `Feed` and `Manage` tabs under `ui/src/pages/tabs/`.
* Centralize API calls in `ui/src/lib/` and expose reactive queries/mutations through hooks in `ui/src/hooks/`.
* Use Radix primitives and Tailwind utilities in `ui/src/components/ui/`.

## Project-Specific Invariants and Gotchas

1. Because `api/package.json` declares `"type": "module"`, all relative imports in `api/src/` must end with `.js` (even when targeting `.ts` source files) so compiled output in `api/dist/` runs under Node.js 22.
2. `api/prisma/schema.prisma` targets `postgresql`. Do not introduce SQLite syntax or commit `*.db` files.
3. `telemetry.ts` must load before all other modules in `api/src/server.ts`, and `env.ts`, `app.ts`, and `scheduler` must be dynamically imported only after `loadSecrets()` and `configureDatabaseAuth()` finish populating `process.env`.
4. `api/src/config/env.ts` fails fast at startup if `JWT_SECRET` (min 32 chars), `JWT_REFRESH_SECRET` (min 32 chars), or `ENCRYPTION_KEY` (exact 64-char hex string) is missing.
5. When adding a new production secret to `api/src/config/env.ts`, also add its kebab-case Key Vault mapping to `SECRET_MAP` in `api/src/config/secrets.ts` and document it in `docs/technical.md` and `api/.env.example`.
6. `ui/Dockerfile` copies `ui/nginx.conf` to `/etc/nginx/templates/default.conf.template`, where Nginx substitutes `${API_URL}` at container boot. Keep `/api/` proxying intact.
7. `GET /api/blogs/import/:importId/stream` calls `reply.hijack()` and writes directly to `reply.raw` with `X-Accel-Buffering: no`. Preserve those headers so Nginx does not buffer progress events.
8. `Blog` and `Post` rows are shared across users while user membership and custom titles live in `UserBlog`. Always authorize blog and post actions through the user's `UserBlog` relationship.
9. Never bypass `DOMPurify.sanitize` in `PostReader.tsx` or `PaperReader.tsx`, and preserve the mobile fallback branch in `PaperReader.tsx` for iOS and Android browsers.

## Verification Checklist Before Completing Work

* Confirm no secrets, `.env` files, or personal credentials are staged or hardcoded.
* Run `npm run build` and `npm test` in each modified package (`api/` and/or `ui/`).
* Validate Bicep compilation (`az bicep build --file infra/main.bicep`) after editing any file in `infra/`.
* Update [Functional Documentation](./docs/functional.md) or [Technical Documentation](./docs/technical.md) when behavior, endpoints, environment variables, or deployment steps change.

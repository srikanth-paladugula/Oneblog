---
title: OneBlog Copilot Constitution
description: Project-wide engineering principles, architectural invariants, coding conventions, and security rules for GitHub Copilot in the OneBlog repository
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: reference
keywords:
  - copilot instructions
  - constitution
  - architecture
  - security
  - guidelines
---

## Project Identity

OneBlog is a full-stack blog and research paper aggregation platform with four workspaces:

* `api/` contains the Fastify 5, Prisma 6, TypeScript (ESM), and PostgreSQL 16 backend
* `ui/` contains the React 19, Vite 6, TailwindCSS, Radix UI, and TanStack Query frontend
* `infra/` contains Docker Compose and modular Azure Bicep templates for Azure Container Apps
* `jobs/` contains Playwright end-to-end tests

## Non-Negotiable Principles

### 1. Preserve Layered Backend Architecture

Keep strict separation across `api/src/`:

* Route handlers in `api/src/api/routes/` validate input with Zod DTOs, enforce auth/admin hooks, delegate to `application/services/`, and map errors to safe HTTP responses. Never place Prisma queries directly in route files.
* Business orchestration lives in `api/src/application/services/`.
* Validation contracts and DTO types live in `api/src/domain/dtos/`.
* External integrations (Prisma repositories, RSS/`llms.txt`/HTML scrapers, LLM HTTP clients, background scheduler) live in `api/src/infrastructure/`.
* Configuration, secrets, encryption, logging, email, and OpenTelemetry instrumentation live in `api/src/config/`.

### 2. Security and Privacy by Default

* Never hardcode or commit API keys, JWT secrets, database passwords, encryption keys, OAuth client secrets, or personal credentials. Keep `.env` files excluded via `.gitignore` and use `api/.env.example` with placeholder values only.
* Every new `/api/*` route is protected by default through `registerAuthHook` in `api/src/api/middleware/auth.middleware.ts`. Do not add prefixes to `publicPrefixes` without explicit justification.
* Protect administrative endpoints with the `requireAdmin` pre-handler.
* Scope all user-owned reads and writes (`UserBlog`, `Bookmark`, `ReadProgress`, `UserSetting`, `BlogShare`) by `req.user.id` to prevent horizontal privilege escalation.
* Validate every request body and query string with Zod and format errors via `formatZodError`.
* Encrypt sensitive per-user settings (such as BYOK LLM API keys) with `encrypt`/`decrypt` from `api/src/config/encryption.ts` (AES-256-GCM) and never return raw keys in API responses.
* Sanitize all untrusted scraped HTML in the UI with DOMPurify using explicit tag and attribute allowlists, forcing `rel="noopener noreferrer"` on external links.
* Mask email addresses in cross-user search endpoints (`/api/users/search`).

### 3. Scraping Compliance and Resilience

* Follow the three-tier discovery order: RSS/Atom feed first, `llms.txt` second, and HTML scraping only when `isAllowedByRobots` permits `OneBlog/1.0`.
* Honor `robots.txt` `Crawl-Delay` directives in background refresh jobs.
* Deduplicate global blogs by `Blog.url` and posts by `(blogId, link)` so shared feeds never duplicate storage or outbound traffic.
* Bound all external HTTP fetches (scraping and LLM calls) with explicit timeouts (`AbortSignal.timeout`).

### 4. Telemetry and Startup Order

* Keep `import "./config/telemetry.js";` as the very first application import in `api/src/server.ts`, before loading routes, Fastify, or Prisma.
* Preserve the bootstrap sequence in `api/src/server.ts`: telemetry initialization, Azure Key Vault secret loading (`loadSecrets`), Entra ID PostgreSQL token setup (`configureDatabaseAuth`), then dynamic import of `env`, `app`, and `scheduler`.
* Use structured logging from `api/src/config/logger.ts` with correlation IDs rather than raw `console.log` in request handlers and services.
* Never leak stack traces or internal database errors in 500 responses; rely on the centralized Fastify error handler in `api/src/app.ts`.

### 5. TypeScript and Frontend Standards

* Maintain TypeScript `strict: true` across both `api/` and `ui/`.
* In `api/` (Node ESM with `"type": "module"`), always include explicit `.js` extensions on relative TypeScript imports (for example, `import { env } from "./config/env.js";`).
* In `ui/`, use the `@/` path alias for imports under `ui/src/`, TanStack Query hooks under `ui/src/hooks/` for all API communication, and Radix UI / Tailwind components under `ui/src/components/ui/`.
* Maintain responsive behavior for both desktop split-pane layouts and mobile drawers, including `PaperReader`'s mobile fallback when rendering PDFs.
* Preserve accessibility attributes (`role`, `aria-label`, `aria-selected`, `aria-expanded`, keyboard navigation).

### 6. Database and Infrastructure Discipline

* PostgreSQL 16 is the canonical database defined in `api/prisma/schema.prisma`. Do not reintroduce SQLite-only syntax or commit `*.db` files.
* Create proper Prisma migrations for schema changes (`npm run db:migrate` in `api/`) and keep `api/prisma/seed.ts` idempotent.
* Keep Azure infrastructure modular inside `infra/modules/*.bicep` and avoid hardcoded secrets or personal domain defaults in parameter files intended for public use.
* Update `ui/nginx.conf` carefully when changing API routes, keeping `${API_URL}` templating intact for Docker Compose and Azure Container Apps.

### 7. Verification and Documentation

* Run targeted builds and tests for every modified workspace before completing a task (`npm run build`, `npm test`, `npm run lint` inside `api/` and/or `ui/`).
* Add focused tests for newly introduced behavior or bug fixes in `api/tests/` or `ui/src/`.
* Update [Functional Documentation](../docs/functional.md) and [Technical Documentation](../docs/technical.md) whenever user-facing features, environment variables, schema models, API routes, or deployment workflows change.
* Follow Conventional Commits (`feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `build`) with imperative commit subjects.

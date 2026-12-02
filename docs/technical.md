---
title: OneBlog Technical Documentation
description: Architecture, technology stack, database schema, security design, local development prerequisites, and deployment guide for OneBlog
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: reference
keywords:
  - oneblog
  - architecture
  - fastify
  - react
  - prisma
  - postgresql
  - azure container apps
  - bicep
---

## System Architecture

OneBlog uses a containerized two-tier web architecture backed by PostgreSQL 16. In production, both containers run in Azure Container Apps with passwordless access to Azure Key Vault, Azure Container Registry, and Azure Database for PostgreSQL via a single user-assigned Managed Identity.

![OneBlog System and Azure Cloud Architecture](./images/system-architecture.svg)

### Request and Data Flow

```mermaid
flowchart LR
    Browser["Browser (React 19 SPA)"] -->|HTTPS| Nginx["UI Container (Nginx :80)"]
    Nginx -->|"Static assets"| Browser
    Nginx -->|"/api/* proxy"| API["API Container (Fastify 5 :3001)"]
    API -->|"Prisma ORM"| PG[("PostgreSQL 16")]
    API -->|"Secrets on boot"| KV["Azure Key Vault"]
    API -->|"Traces & Metrics"| AI["Application Insights"]
    API -->|"BYOK Summaries"| LLM["OpenAI / Google / Anthropic / Groq / Foundry"]
    API -->|"Verification Email"| Resend["Resend API"]
    API -->|"OAuth 2.0"| OAuth["Google / Microsoft Entra ID"]
    Scheduler["Background Scheduler"] -->|"RSS / llms.txt / HTML"| Feeds["External Blogs & arXiv"]
    Scheduler --> PG
```

### Backend Layered Architecture

The API (`api/src/`) follows a clean four-layer architecture with strict inward dependency direction:

```text
api/src/
├── api/                 # HTTP routes, Fastify auth/admin middleware, Zod error formatter
├── application/         # Business orchestration services (auth, blog, post, bookmark, share, settings)
├── domain/              # Zod request/response DTO schemas and validation contracts
├── infrastructure/      # Prisma repositories, scraping pipeline, LLM client, background scheduler
├── config/              # Env validation, Key Vault secrets, Entra PG auth, encryption, telemetry, email, logger
├── app.ts               # Fastify instance builder, plugins, OpenAPI docs, global error handler
└── server.ts            # Process bootstrap: telemetry -> Key Vault -> Entra DB -> Fastify + Scheduler
```

> [!IMPORTANT]
> `api/src/config/telemetry.ts` must be imported before all other application modules in `api/src/server.ts` so OpenTelemetry auto-instrumentation attaches to HTTP, database, and outbound fetch calls.

## Technology Stack and Components

### Frontend (`ui/`)

| Component                | Version   | Role                                                                           |
|--------------------------|-----------|--------------------------------------------------------------------------------|
| React & React DOM        | 19.x      | Component-based SPA rendering                                                  |
| TypeScript               | 5.7+      | Static typing across pages, hooks, and API clients                             |
| Vite                     | 6.x       | Development server with `/api` proxy and optimized production bundling         |
| React Router DOM         | 7.x       | Client-side routing and protected route guards                                 |
| TanStack React Query     | 5.x       | Server-state caching, optimistic mutations, pagination, and background refresh |
| TailwindCSS + Typography | 3.4+      | Utility styling and `prose` article typography                                 |
| Radix UI Primitives      | Latest    | Accessible dialog, dropdown, popover, select, tabs, toast, tooltip primitives  |
| React Hook Form + Zod    | 7.x / 4.x | Form state management and client-side schema validation                        |
| DOMPurify                | 3.3+      | XSS-safe HTML sanitization for scraped article content                         |
| React Markdown           | 10.x      | Safe Markdown rendering for AI-generated summaries                             |
| PapaParse                | 5.5+      | Client-side CSV parsing (import) and serialization (export)                    |
| Nginx (Alpine)           | Latest    | Static asset hosting, SPA fallback routing, and `/api/` reverse proxying       |

### Backend (`api/`)

| Component                              | Version   | Role                                                                       |
|----------------------------------------|-----------|----------------------------------------------------------------------------|
| Node.js                                | 22 LTS    | JavaScript runtime (ESM modules)                                           |
| Fastify                                | 5.x       | High-performance HTTP server and plugin ecosystem                          |
| `@fastify/jwt` & `@fastify/cookie`     | 10.x/11.x | JWT signing/verification with `HttpOnly` cookie transport                  |
| `@fastify/cors`                        | 10.x      | Origin-restricted CORS with credentials enabled                            |
| `@fastify/rate-limit`                  | 10.x      | Route-scoped rate limiting (AI summarization, key testing, auth endpoints) |
| `@fastify/swagger` & Swagger UI        | 9.x/5.x   | Live OpenAPI specification served at `/docs`                               |
| Prisma ORM & PostgreSQL                | 6.x / 16  | Type-safe relational data access and schema migrations                     |
| Zod                                    | 3.24+     | Runtime validation for environment variables, request bodies, and queries  |
| Argon2                                 | 0.44+     | Memory-hard password hashing for local accounts                            |
| `rss-parser`, Cheerio, `robots-parser` | Latest    | RSS/Atom parsing, `llms.txt`/HTML scraping, and `robots.txt` compliance    |
| Resend                                 | 6.x       | Transactional email delivery for 6-digit verification codes                |
| Azure Identity & Key Vault SDK         | 4.x       | Managed Identity credential chain, Key Vault loading, Entra PG tokens      |
| Azure Monitor OpenTelemetry            | 1.16+     | Distributed traces, custom metrics, and Application Insights export        |
| Pino & `pino-pretty`                   | 13.x      | Structured JSON logging with request correlation IDs                       |

### Testing and Infrastructure (`jobs/`, `infra/`)

| Component       | Scope         | Role                                                                        |
|-----------------|---------------|-----------------------------------------------------------------------------|
| Vitest          | `api/`, `ui/` | Unit and integration test runner with TypeScript and ESM support            |
| Testing Library | `ui/`         | React component DOM testing with `jsdom`                                    |
| Playwright      | `jobs/`       | End-to-end browser verification across Chromium, Firefox, and Mobile Safari |
| Docker Compose  | `infra/`      | Local multi-container stack (`postgres`, `api`, `ui`)                       |
| Azure Bicep     | `infra/`      | Modular Infrastructure as Code for all Azure cloud resources                |

## Repository Structure

```text
Oneblog/
├── api/                         # Fastify 5 + Prisma 6 + TypeScript backend
│   ├── prisma/                  # schema.prisma, migrations/, seed.ts
│   ├── src/                     # Layered source code
│   ├── tests/                   # Vitest unit and integration tests
│   ├── .env.example             # Environment variable template
│   └── Dockerfile               # Multi-stage Node 22 Alpine container image
├── ui/                          # React 19 + Vite 6 + TailwindCSS frontend
│   ├── public/                  # Favicons and brand assets
│   ├── src/                     # Pages, tabs, components, hooks, API client
│   ├── nginx.conf               # SPA fallback + envsubst ${API_URL} proxy
│   └── Dockerfile               # Multi-stage Vite build -> Nginx Alpine image
├── infra/                       # Deployment automation and IaC
│   ├── docker-compose.yml       # Local full-stack container orchestration
│   ├── main.bicep               # Root Azure resource-group orchestrator
│   ├── main.bicepparam          # Parameter template for Bicep deployments
│   ├── deploy.ps1               # End-to-end PowerShell Azure deployment script
│   └── modules/                 # Modular Bicep templates (identity, acr, kv, pg, cae, ai, api, ui)
├── jobs/                        # Playwright E2E test suite
├── docs/                        # Functional & technical documentation + diagrams & screenshots
├── .github/                     # Copilot constitution, PR template, issue templates
├── AGENTS.md                    # Coding-agent guide and workspace invariants
└── README.md                    # High-level project overview and documentation index
```

## Database Schema

OneBlog stores relational data in PostgreSQL 16 via `api/prisma/schema.prisma`. Blogs and scraped posts are stored globally and linked to users through `UserBlog`, eliminating duplicate scrapes when multiple users follow the same publication.

```mermaid
erDiagram
    User ||--o{ UserBlog : tracks
    Blog ||--o{ UserBlog : tracked_by
    Blog ||--o{ Post : contains
    User ||--o{ RefreshToken : owns
    User ||--o{ EmailVerification : verifies
    User ||--o{ Bookmark : creates
    Bookmark ||--o{ BookmarkPost : groups
    Post ||--o{ BookmarkPost : saved_in
    User ||--o{ ReadProgress : records
    Post ||--o{ ReadProgress : tracked_for
    User ||--o{ UserSetting : configures
    User ||--o{ BlogShare : sends
    User ||--o{ BlogShare : receives
    Blog ||--o{ BlogShare : shared_via
```

| Model               | Purpose                                                                          | Key Constraints / Indexes                              |
|---------------------|----------------------------------------------------------------------------------|--------------------------------------------------------|
| `User`              | Account identity, Argon2 hash, OAuth provider ID, role (`USER`/`ADMIN`), lockout | Unique `email`; index `(provider, providerId)`         |
| `RefreshToken`      | Persisted JWT refresh tokens for rotation and revocation                         | Unique `token`; indexes on `userId`, `expiresAt`       |
| `EmailVerification` | Time-bound 6-digit email verification and OAuth link codes                       | Indexes on `userId`, `expiresAt`                       |
| `Blog`              | Global tracked blog or paper source (`type`: `blog` or `paper`; `feedType`)      | Unique `url`; index `createdAt`                        |
| `UserBlog`          | Many-to-many user subscription with optional per-user `customTitle`              | Unique `(userId, blogId)`                              |
| `Post`              | Scraped article or paper metadata, content, tags JSON, and shared `aiSummary`    | Unique `(blogId, link)`; index `(blogId, publishedAt)` |
| `Setting`           | Singleton (`id = 1`) global scrape limits, interval, and JSON LLM provider list  | Primary key `id = 1`                                   |
| `Bookmark`          | User-owned named bookmark collection                                             | Unique `(userId, label)`                               |
| `BookmarkPost`      | Many-to-many join linking posts to bookmark collections                          | Composite PK `(bookmarkId, postId)`                    |
| `ReadProgress`      | Per-user scroll percentage (0 to 100) and `isRead` status per post               | Unique `(userId, postId)`                              |
| `UserSetting`       | Per-user key/value store (encrypted `summarizationKey`, `summarizationPrompt`)   | Unique `(userId, settingKey)`                          |
| `BlogShare`         | Peer-to-peer share invitations with `PENDING`, `ACCEPTED`, or `DISMISSED` status | Unique `(senderId, receiverId, blogId)`                |

## Scraping Pipeline and Compliance

Feed validation (`BlogService.validateUrl`) and periodic ingestion (`api/src/infrastructure/scheduler/index.ts`) follow a deterministic three-tier discovery strategy:

1. Check `<link rel="alternate">` tags and common feed paths using `rss-parser` for RSS and Atom feeds.
2. Fall back to checking structured `llms.txt` text feeds via `txt.scraper.ts`.
3. When no structured feed exists, check `robots.txt` rules for user agent `OneBlog/1.0`. If permitted, probe HTML extraction with Cheerio; if blocked by `robots.txt` or requiring JavaScript rendering, reject the URL with a clear diagnostic reason.

Operational safeguards:

* `robots.txt` policies are cached per origin for 1 hour (`api/src/infrastructure/scraping/robots.ts`).
* The background scheduler respects `Crawl-Delay` directives before scraping each domain.
* Up to 5 posts per blog with empty bodies are backfilled per cycle via `fetchArticleContent`, also repairing publication dates that defaulted to scrape time.

## Security Architecture

* Authentication middleware (`api/src/api/middleware/auth.middleware.ts`) protects all `/api/*` endpoints except `/api/auth/*`, `/api/health`, and `/docs`.
* Admin-only routes (`PATCH /api/settings`, `PUT /api/settings/model-providers`) enforce role verification via `requireAdmin`.
* JWT access and refresh tokens travel in `HttpOnly` cookies; refresh tokens are stored and rotated in PostgreSQL.
* Local passwords use Argon2 hashing, and 5 failed logins trigger a 15-minute lockout.
* User BYOK LLM API keys are encrypted at rest with AES-256-GCM (`iv:authTag:ciphertext` with 96-bit random IVs) using a 32-byte `ENCRYPTION_KEY`.
* Scraped HTML is sanitized in the browser with DOMPurify using strict tag and attribute allowlists, forced `rel="noopener noreferrer"` on links, and stripped external inline styles.
* Production Azure deployments eliminate static database passwords and secret env files by using a User-Assigned Managed Identity for Key Vault (`Key Vault Secrets User`), ACR (`AcrPull`), and PostgreSQL Entra ID token authentication (auto-refreshed every 45 minutes).

## Observability and Telemetry

When `APPLICATIONINSIGHTS_CONNECTION_STRING` is configured, `api/src/config/telemetry.ts` exports OpenTelemetry traces and metrics to Azure Application Insights:

* Every HTTP request receives an `x-correlation-id` response header derived from the active OpenTelemetry trace ID (or Fastify request ID locally).
* Custom metrics recorded by the API include `http.request.duration_ms`, `scraper.runs.total`, `scraper.errors.total`, `scraper.new_posts.total`, `llm.requests.total`, `llm.errors.total`, and `llm.request.duration_ms`.
* Structured logs are emitted through Pino (pretty-printed in development, JSON in production) and forwarded to Log Analytics in Azure Container Apps.

## API Surface Overview

Interactive OpenAPI documentation is available at `<http://localhost:3001/docs>` when running locally.

| Route Prefix        | Tag       | Highlights                                                                               |
|---------------------|-----------|------------------------------------------------------------------------------------------|
| `/api/auth/*`       | Auth      | Config, signup, email verify/resend, login, refresh, logout, me, OAuth, delete account   |
| `/api/blogs/*`      | Blogs     | Validate URL, CRUD, bulk delete, delete-info, refresh, CSV import + SSE stream           |
| `/api/posts/*`      | Posts     | Paginated feed, distinct tags, post detail, tag updates, progress/read state, AI summary |
| `/api/bookmarks/*`  | Bookmarks | Collection CRUD and post membership add/remove                                           |
| `/api/blogs/share*` | Sharing   | Send shares, pending badge count, list received shares, accept/dismiss, bulk actions     |
| `/api/users/search` | Users     | Privacy-masked user lookup for sharing                                                   |
| `/api/settings/*`   | Settings  | Global settings (admin), LLM provider catalog (admin), BYOK key test/save, prompt        |
| `/api/health`       | System    | Liveness probe returning `{ status: "ok", timestamp }`                                   |

## Local Development Setup

### Prerequisites

Install the following tools before running OneBlog locally:

* **Node.js 22 LTS** or newer and **npm** (verify with `node -v` and `npm -v`)
* **PostgreSQL 16** running locally, OR **Docker Desktop** (recommended for a zero-setup PostgreSQL instance or full container stack)
* **OpenSSL** (or PowerShell / Node `crypto`) to generate 64-character hex secrets for JWT and AES-256-GCM encryption
* **Git** for cloning and managing the repository

### Option A: Native Local Development (Recommended for Active Coding)

#### 1. Start PostgreSQL 16

Start a local PostgreSQL 16 container using Docker (or point `DATABASE_URL` to your existing PostgreSQL server with an empty `oneblog` database):

```bash
docker run -d --name oneblog-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=localpass -e POSTGRES_DB=oneblog -p 5432:5432 postgres:16-alpine
```

#### 2. Configure Backend Environment Variables

Copy `api/.env.example` to `api/.env` and generate strong secrets for `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `ENCRYPTION_KEY`.

On PowerShell:

```powershell
Copy-Item api\.env.example api\.env
node -e "const c=require('crypto'); console.log('JWT_SECRET='+c.randomBytes(32).toString('hex')); console.log('JWT_REFRESH_SECRET='+c.randomBytes(32).toString('hex')); console.log('ENCRYPTION_KEY='+c.randomBytes(32).toString('hex'));"
```

On macOS/Linux (bash):

```bash
cp api/.env.example api/.env
openssl rand -hex 32
```

Paste three distinct 64-character hex values into `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `ENCRYPTION_KEY` in `api/.env`.

> [!NOTE]
> `RESEND_API_KEY`, Google OAuth credentials, Microsoft OAuth credentials, and `APPLICATIONINSIGHTS_CONNECTION_STRING` are all optional for local development. When `RESEND_API_KEY` is omitted, 6-digit email verification codes are printed directly to the backend terminal log.

#### 3. Initialize Database and Start the API

```bash
cd api
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Verify the backend is healthy by opening `<http://localhost:3001/api/health>` and Swagger docs at `<http://localhost:3001/docs>`.

#### 4. Start the Frontend UI

Open a second terminal:

```bash
cd ui
npm install
npm run dev
```

Open `<http://localhost:5173>` in your browser. Vite automatically proxies `/api/*` requests to `<http://localhost:3001>`.

> [!TIP]
> You can also start both services together from VS Code using the **UI + Backend** compound launch configuration in `.vscode/launch.json`.

### Option B: Full-Stack Local Run with Docker Compose

Build and launch PostgreSQL, the Fastify API, and the Nginx-served React UI in containers:

```bash
docker compose -f infra/docker-compose.yml up --build
```

> [!WARNING]
> Before running Docker Compose for interactive login flows, ensure `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `ENCRYPTION_KEY` are supplied to the `api` service (for example via an `env_file` or environment overrides in `infra/docker-compose.yml`), because `api/src/config/env.ts` validates those three variables on startup.

After containers start, apply Prisma migrations and seed default settings:

```bash
docker exec -it bag-api npx prisma migrate deploy
docker exec -it bag-api npx tsx prisma/seed.ts
```

The UI is available at `<http://localhost>` and the API at `<http://localhost:3001>`.

### Running Tests and Checks

| Suite              | Working Directory | Command                              |
|--------------------|-------------------|--------------------------------------|
| Backend unit & API | `api/`            | `npm test`                           |
| Backend build      | `api/`            | `npm run build`                      |
| Backend lint       | `api/`            | `npm run lint`                       |
| Frontend unit      | `ui/`             | `npm test`                           |
| Frontend build     | `ui/`             | `npm run build`                      |
| Frontend lint      | `ui/`             | `npm run lint`                       |
| Playwright E2E     | `jobs/`           | `npx playwright install && npm test` |

## Production Deployment Guidelines (Azure Container Apps)

OneBlog includes modular Bicep templates (`infra/main.bicep` and `infra/modules/*.bicep`) and an automated PowerShell deployment script (`infra/deploy.ps1`).

### Azure Deployment Prerequisites

* An active Azure subscription with permissions to create resource groups, role assignments, Key Vault, Container Registry, PostgreSQL Flexible Server, and Container Apps
* **Azure CLI** (`az`) installed and authenticated (`az login` and `az account set --subscription "<id>"`)
* **PowerShell 7+** (`pwsh`) on Windows, macOS, or Linux (no local Docker daemon required because images are built remotely in Azure Container Registry via `az acr build`)

### Provisioned Azure Resources

| Bicep Module                       | Resource                                        | Key Configuration                                            |
|------------------------------------|-------------------------------------------------|--------------------------------------------------------------|
| `modules/identity.bicep`           | User-Assigned Managed Identity                  | Shared across ACR, Key Vault, PostgreSQL, and Container Apps |
| `modules/acr.bicep`                | Azure Container Registry (Basic)                | Grants `AcrPull` to Managed Identity                         |
| `modules/keyvault.bicep`           | Azure Key Vault (Standard, RBAC)                | Stores `jwt-secret`, `jwt-refresh-secret`, `encryption-key`  |
| `modules/postgres.bicep`           | PostgreSQL Flexible Server 16 (`Standard_B1ms`) | 32 GB storage, 7-day backup, Managed Identity as Entra Admin |
| `modules/container-apps-env.bicep` | Container Apps Environment + Log Analytics      | 30-day log retention                                         |
| `modules/appinsights.bicep`        | Application Insights                            | Connected to Log Analytics workspace                         |
| `modules/container-app-api.bicep`  | API Container App (`<env>-api`)                 | 0.5 vCPU, 1 GiB RAM, 1 to 2 replicas, port 3001              |
| `modules/container-app-ui.bicep`   | UI Container App (`<env>-ui`)                   | 0.25 vCPU, 0.5 GiB RAM, 0 to 2 replicas, port 80             |

### Step-by-Step Azure Deployment

1. Sign in to Azure CLI and verify the active subscription:

   ```powershell
   az login
   az account show
   ```

2. Run the deployment script from `infra/` (choose an `EnvironmentName` of 1 to 12 alphanumeric/hyphen characters):

   ```powershell
   .\infra\deploy.ps1 -EnvironmentName oneblog -Location eastus
   ```

   To bind a custom domain for CORS and OAuth callbacks:

   ```powershell
   .\infra\deploy.ps1 -EnvironmentName oneblog -Location eastus -CustomDomain "https://oneblog.yourdomain.com"
   ```

   The script performs seven automated steps: Azure CLI verification, cryptographic secret generation, resource group creation, Bicep infrastructure deployment, cloud-side Docker image builds in ACR, Container App image updates, and Prisma schema migration execution (`npx prisma migrate deploy`).

3. For subsequent code-only deployments where Azure infrastructure is unchanged, pass `-SkipInfra`:

   ```powershell
   .\infra\deploy.ps1 -EnvironmentName oneblog -SkipInfra
   ```

4. Configure optional OAuth and Resend email secrets in Azure Key Vault (mapped automatically by `api/src/config/secrets.ts`):

   ```powershell
   az keyvault secret set --vault-name "<env>-kv" --name "resend-api-key" --value "<VALUE>"
   az keyvault secret set --vault-name "<env>-kv" --name "resend-from-email" --value "OneBlog <noreply@yourdomain.com>"
   az keyvault secret set --vault-name "<env>-kv" --name "google-client-id" --value "<VALUE>"
   az keyvault secret set --vault-name "<env>-kv" --name "google-client-secret" --value "<VALUE>"
   az keyvault secret set --vault-name "<env>-kv" --name "microsoft-client-id" --value "<VALUE>"
   az keyvault secret set --vault-name "<env>-kv" --name "microsoft-client-secret" --value "<VALUE>"
   az keyvault secret set --vault-name "<env>-kv" --name "microsoft-tenant-id" --value "common"
   ```

   Restart the API Container App revision after adding Key Vault secrets so startup loads the updated values, and register `<APP_URL>/api/auth/google/callback` and `<APP_URL>/api/auth/microsoft/callback` in your OAuth provider consoles.

5. Seed initial global settings and default LLM providers if deploying into a fresh database:

   ```powershell
   az containerapp exec --name "<env>-api" --resource-group "rg-<env>" --command "npx tsx prisma/seed.ts"
   ```

### Deployment Troubleshooting Tips

| Symptom                                       | Resolution                                                                                            |
|-----------------------------------------------|-------------------------------------------------------------------------------------------------------|
| 502 Bad Gateway from UI container             | Nginx resolves `${API_URL}` at startup; ensure `<env>-api` has a healthy replica before restarting UI |
| Windows PowerShell Unicode error in ACR build | `infra/deploy.ps1` passes `--no-logs` to avoid Azure CLI `colorama` encoding errors on Windows        |
| Key Vault soft-delete name conflict           | Purge the soft-deleted vault (`az keyvault purge --name <env>-kv`) or pick a new `EnvironmentName`    |
| OAuth callback mismatch                       | Confirm `APP_URL` and `CORS_ORIGIN` on `<env>-api` match the OAuth provider callback configuration    |

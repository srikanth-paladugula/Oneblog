---
title: OneBlog
description: Production full-stack platform for aggregating engineering blogs and research papers with an in-app reader, embedded PDF viewer, BYOK AI summaries, and Azure Container Apps deployment
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: overview
keywords:
  - oneblog
  - full-stack
  - react
  - fastify
  - postgresql
  - azure
  - ai summarization
---

[![OneBlog](./ui/public/logo.svg)](https://oneblog.srikanthp.com/)

**Live Application:** <https://oneblog.srikanthp.com/>

OneBlog is a production-deployed, multi-user platform that brings engineering blogs and academic research papers into one distraction-free reading workspace. Built end-to-end as a personal project, it demonstrates full-stack web architecture, secure multi-provider authentication, automated content ingestion, Bring-Your-Own-Key (BYOK) LLM integration, and cloud-native Azure infrastructure as code.

![OneBlog Blogs Feed on macOS](./docs/images/oneblog-feed-mac.png)

## Why OneBlog

Engineers and researchers routinely juggle RSS readers, browser tabs, PDF downloads, and separate AI tools to stay current. OneBlog unifies that workflow into a single responsive web application with automatic feed discovery, scroll-tracked reading, inline arXiv PDF viewing, encrypted BYOK AI summarization, curated bookmark collections, and peer-to-peer blog sharing.

## Core Product Capabilities

* Aggregates blogs and academic feeds automatically using three-tier discovery (RSS/Atom, `llms.txt`, and `robots.txt`-compliant HTML scraping) with scheduled background refresh
* Delivers a resizable split-pane reader with XSS-sanitized typography, copyable code blocks, keyboard navigation, and automatic scroll-based read progress
* Renders research papers in a dedicated workspace with inline desktop PDF viewing and automatic arXiv abstract-to-PDF resolution
* Summarizes articles on demand using each user's chosen LLM provider (OpenAI, Google Gemini, Anthropic Claude, Groq, or Azure AI Foundry) with customizable prompts
* Organizes reading lists through named bookmark collections, privacy-safe peer blog sharing, and bulk CSV import (with live Server-Sent Events progress) and export

## Engineering and Architecture Highlights

| Area                  | Implementation                                                                                          |
|-----------------------|---------------------------------------------------------------------------------------------------------|
| Frontend              | React 19, TypeScript (strict), Vite 6, TailwindCSS, Radix UI, TanStack Query v5, DOMPurify              |
| Backend               | Fastify 5, Node.js 22 (ESM), Zod validation, layered clean architecture, OpenAPI Swagger (`/docs`)      |
| Data Layer            | PostgreSQL 16 with Prisma 6 ORM, deduplicated global feeds/posts, per-user ownership and read progress  |
| Security & Auth       | Argon2 hashing, email verification, Google & Microsoft Entra ID OAuth, `HttpOnly` JWT cookie rotation   |
| AI & Cryptography     | Unified multi-provider LLM client with per-user AES-256-GCM encrypted API keys and route rate limits    |
| Cloud & DevOps        | Docker Compose, Nginx reverse proxy, modular Azure Bicep IaC, Azure Container Apps, Key Vault, ACR      |
| Passwordless Cloud DB | User-Assigned Managed Identity with automatic 45-minute Entra ID token refresh for PostgreSQL           |
| Observability & QA    | OpenTelemetry + Azure Application Insights, Pino structured logs, Vitest unit/API tests, Playwright E2E |

![OneBlog System and Azure Cloud Architecture](./docs/images/system-architecture.svg)

## Documentation

| Document                                         | Focus                                                                                              |
|--------------------------------------------------|----------------------------------------------------------------------------------------------------|
| [Functional Documentation](./docs/functional.md) | Walkthrough of every product module and user workflow with live macOS-framed application screens   |
| [Technical Documentation](./docs/technical.md)   | System architecture, database schema, security design, local setup prerequisites, and Azure deploy |
| [Contributing Guidelines](./CONTRIBUTING.md)     | Branching, commit conventions, testing checklist, and pull request workflow                        |
| [Security Policy](./SECURITY.md)                 | Vulnerability disclosure process and built-in security controls                                    |

## Running Locally

Requires **Node.js 22 LTS+** and **PostgreSQL 16** (or **Docker Desktop**). See [Technical Documentation](./docs/technical.md#local-development-setup) for complete prerequisites, environment setup, Docker Compose usage, and Azure deployment steps.

```bash
# 1. Start PostgreSQL 16
docker run -d --name oneblog-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=localpass -e POSTGRES_DB=oneblog -p 5432:5432 postgres:16-alpine

# 2. Configure api/.env from api/.env.example, migrate, seed, and run the API
cd api && npm install && npm run db:generate && npm run db:migrate && npm run db:seed && npm run dev

# 3. Start the React UI in a second terminal (http://localhost:5173)
cd ui && npm install && npm run dev
```

## License

Released under the [MIT License](./LICENSE).

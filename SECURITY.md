---
title: Security Policy
description: Vulnerability reporting process and core security controls implemented in OneBlog
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: reference
keywords:
  - security
  - vulnerability reporting
  - authentication
  - encryption
---

## Supported Versions

Security fixes are applied to the latest `main` branch of OneBlog.

## Reporting a Vulnerability

Do not open a public GitHub issue for suspected security vulnerabilities.

Instead, report vulnerabilities privately through GitHub's **Security** tab using **Report a vulnerability** (Private Vulnerability Reporting) on the repository. Include:

* A clear description of the vulnerability and potential impact
* Step-by-step reproduction instructions or a minimal proof of concept
* Affected files, endpoints, or configuration settings
* Any suggested remediation if known

We aim to acknowledge reports within 3 business days and coordinate a fix before public disclosure.

## Built-In Security Controls

OneBlog implements defense-in-depth protections across its stack:

* Passwords for local accounts are hashed with Argon2 and protected against brute-force attacks by a 15-minute lockout after 5 failed attempts
* Session credentials travel exclusively in `HttpOnly` JWT cookies with server-side refresh token rotation
* All `/api/*` routes require authentication by default except `/api/auth/*`, `/api/health`, and `/docs`, while administrative routes enforce the `ADMIN` role via `requireAdmin`
* User-supplied BYOK LLM API keys are encrypted at rest with AES-256-GCM using a 32-byte key and random 96-bit IVs, and only masked previews are exposed to clients
* Scraped HTML content is sanitized with DOMPurify allowlists in the browser before rendering
* Production Azure deployments authenticate to Azure Key Vault, Azure Container Registry, and PostgreSQL using a User-Assigned Managed Identity and short-lived Entra ID tokens
* High-cost endpoints (such as AI summarization and API key testing) enforce per-route rate limits

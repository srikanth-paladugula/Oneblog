---
title: Contributing to OneBlog
description: Guidelines for reporting bugs, proposing features, developing locally, running checks, and opening pull requests in OneBlog
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: how-to
keywords:
  - contributing
  - pull requests
  - issues
  - conventional commits
---

## Welcome Contributors

Thank you for your interest in contributing to OneBlog. By participating in this project, you agree to abide by the [Code of Conduct](./CODE_OF_CONDUCT.md).

## Ways to Contribute

* Report bugs with reproducible steps using the bug report template
* Suggest enhancements or new modules using the feature request template
* Improve documentation, diagrams, or local setup instructions
* Submit pull requests for bug fixes, performance improvements, tests, or approved features

## Development Workflow

1. Fork the repository and clone your fork locally.
2. Follow the setup prerequisites and instructions in [Technical Documentation](./docs/technical.md) to run PostgreSQL, `api/`, and `ui/`.
3. Create a descriptive branch from `main` (for example, `feat/opml-import` or `fix/reader-scroll-progress`).
4. Follow the project conventions documented in [AGENTS.md](./AGENTS.md) and `.github/copilot-instructions.md`.
5. Add or update focused tests covering your changes.
6. Verify builds, linting, and tests pass before pushing.

## Verification Commands

Run the checks relevant to the directories you changed:

```bash
# Backend checks
cd api
npm run build
npm test
npm run lint

# Frontend checks
cd ui
npm run build
npm test
npm run lint
```

If you modify `infra/*.bicep` or `infra/modules/*.bicep`, compile the template with Azure CLI:

```bash
az bicep build --file infra/main.bicep
```

## Commit Message Style

Use Conventional Commits with imperative, concise descriptions:

* `feat: add OPML feed import support`
* `fix: prevent read progress reset when marking unread`
* `docs: update Azure Key Vault secret list`
* `refactor: extract feed discovery helper`
* `test: add bookmark membership API integration tests`
* `chore: bump Playwright to 1.50`

## Pull Request Checklist

Before requesting a review, verify that your pull request meets these criteria:

* Scope stays focused on one issue or feature without unrelated edits
* No `.env` files, secrets, API keys, or local `.db` artifacts are included
* New API inputs use Zod validation and respect `req.user.id` ownership checks
* Builds, tests, and linters pass for affected packages
* Functional and technical documentation reflect any user-facing or operational changes

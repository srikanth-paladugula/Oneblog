---
title: Pull Request Template
description: Standard checklist and summary structure for OneBlog pull requests
author: OneBlog Contributors
ms.date: 2026-12-02
ms.topic: reference
---

## Summary

Describe what this pull request changes and why.

## Related Issue

Closes #

## Type of Change

* [ ] Bug fix (non-breaking change addressing an issue)
* [ ] New feature (non-breaking change adding functionality)
* [ ] Breaking change (fix or feature changing existing behavior)
* [ ] Documentation or infrastructure update

## Affected Areas

* [ ] Backend (`api/`)
* [ ] Frontend (`ui/`)
* [ ] Infrastructure (`infra/`)
* [ ] End-to-End Tests (`jobs/`)
* [ ] Documentation (`docs/`)

## Verification

Describe the tests, builds, or manual checks you ran:

* [ ] `api`: `npm run build` and `npm test`
* [ ] `ui`: `npm run build` and `npm test`
* [ ] `infra`: `az bicep build --file infra/main.bicep` (if applicable)

## Checklist

* [ ] Changes follow `AGENTS.md` and `.github/copilot-instructions.md`
* [ ] No `.env` files, secrets, or local database files are included
* [ ] Relevant functional or technical documentation has been updated

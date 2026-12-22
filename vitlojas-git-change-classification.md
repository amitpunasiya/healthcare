# VITLOJAS – GIT CHANGE CLASSIFICATION REPORT (READ-ONLY)

**Date:** 2026-12-18  
**Branch / Base Commit:** `main @ 3659be7cec6164044bb9075c6a5703530fac6d69`

---

## 1. Summary Counts (`101` Modified, `344` Untracked)

| Status | Classification | Count | Scope / Examples |
|---|---|---:|---|
| Modified (`M`) | Application Source | `96` | `frontend/src/*`, `admin/src/*`, `mobile/src/*`, `backend/src/*` |
| Modified (`M`) | Infra / Config | `5` | `.dockerignore`, `docker-compose.yml`, `admin/Dockerfile`, `frontend/Dockerfile`, `mobile/app.json` |
| Untracked (`U`) | Application Source | `196` | `gateway/src/*`, `services/*/src/*`, `packages/shared-messaging/src/*`, new `frontend`/`admin`/`mobile`/`backend` modules & `infra/*` scripts |
| Untracked (`U`) | Infra / Config | `51` | `docker-compose.dev|prod|legacy.yml`, `infra/nginx/*`, `infra/postgres/*`, `infra/rabbitmq/*`, `infra/monitoring/*`, `infra/storage/*`, `.env.*.example`, `mobile/eas.json` |
| Untracked (`U`) | Documentation / Reports | `38` | `docs/`, `infra/runbooks/*`, `vitlojas-phase*.md`, `vitlojas-wave*.md`, `vitlojas-pre-etl*.md`, `vitlojas-release-inventory.md`, `vitlojas-production-deployment-checklist.md` |
| Untracked (`U`) | Dependencies / Lockfiles | `24` | `package.json` & `package-lock.json` across `gateway`, `packages/*`, `services/*`, `infra/migrations`, `infra/storage` |
| Untracked (`U`) | Tests | `19` | `gateway/tests/*`, `services/*/tests/*`, `packages/shared-messaging/tests/*`, `infra/migrations/tests/*`, `infra/scripts/*.test.mjs`, `infra/monitoring/*.test.mjs`, `mobile/tests/*` |
| Untracked (`U`) | Database / Prisma | `16` | `services/*/prisma/schema.prisma` (`8`) & versioned SQL migrations (`services/*/prisma/migrations/*`) |
| Untracked (`U`) | Temporary / Obsolete | **`0`** | Zero `.tmp`, `.bak`, `.log`, or scratch artifacts inside repository |

---

## 2. Top-Level Untracked Distribution

- `services/`: `160` files (8 microservices: source, Prisma schemas/migrations, Dockerfiles, tests, lockfiles)
- `infra/`: `45` files (PostgreSQL scripts, RabbitMQ definitions, Nginx TLS/allowlist, Storage init/policy, Migrations ETL/Reconciler, Monitoring, Cutover Runbook)
- `mobile/`: `26` files (New screens, pricing utils, EAS config, tests)
- `backend/`: `24` files (Additive Phase 1–2 models/controllers preserved for rollback standby)
- `frontend/`: `19` files (New profile, lab reports, policies, cart, provider KPI components)
- `gateway/`: `18` files (API Gateway source, Dockerfile, lockfile, E2E/security tests)
- `packages/`: `9` files (`shared-messaging` Outbox/RabbitMQ/Redis library + tests)
- `admin/`: `5` files (Document viewer, Diagnostic bookings, Lab employees, Policies, Smart pricing)
- Root configs & reports: `38` files (`docker-compose.*.yml`, `docs/`, `vitlojas-*.md`)

**Critical File & Duplicate Check:** Zero missing critical release files; zero accidental duplicates; all `.env` secrets and `backups/postgres/*` dumps cleanly ignored by `.gitignore`.

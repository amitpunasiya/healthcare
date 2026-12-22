# VITLOJAS – RELEASE DEPENDENCY & DOCKER DIGEST AUDIT (READ-ONLY)

**Date:** 2026-12-18

---

## 1. Package & Lockfile Consistency (`16 / 16` Complete)

Every deployable workspace package has both `package.json` and `package-lock.json`, enabling deterministic `npm ci` clean installs:

| Package Directory | `package.json` | `package-lock.json` | Prisma Version | Clean `npm ci` Ready |
|---|---|---|---|---|
| `gateway/` | Yes | Yes | — | **PASS** |
| `packages/shared-messaging/` | Yes | Yes | — | **PASS** |
| `services/identity-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/directory-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/catalog-pricing-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/booking-dispatch-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/payment-ledger-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/media-document-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/notification-realtime-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `services/compliance-support-service/` | Yes | Yes | `^6.5.0` | **PASS** |
| `frontend/` | Yes | Yes | — | **PASS** |
| `admin/` | Yes | Yes | — | **PASS** |
| `mobile/` | Yes | Yes | — | **PASS** |
| `backend/` *(Standby)* | Yes | Yes | — | **PASS** |
| `infra/migrations/` | Yes | Yes | `^6.5.0` | **PASS** |
| `infra/storage/` | Yes | Yes | — | **PASS** |

---

## 2. Docker Image Tags & Local SHA-256 Digest Inventory

- **Application Dockerfiles (`12` total):** All Node services/gateway use `node:20-alpine`; `frontend` and `admin` use `node:20-alpine AS builder` + `nginx:alpine AS runner`.
- **Mutable Tag Assessment:**
  - `rustfs/rustfs:latest` (`docker-compose.yml:128`) is gated under `profiles: ["dev-only"]` and **is NOT deployed in `docker-compose.prod.yml`** (production uses AWS S3 Mumbai).
  - Infrastructure images (`postgres:16-alpine`, `redis:7-alpine`, `rabbitmq:3.13-management-alpine`, `nginx:alpine`) use floating minor/patch tags and **can be pinned by exact SHA-256 digest** (`OPTIONAL` hardening at production build):

| Image Tag | Verified Local SHA-256 Digest |
|---|---|
| `postgres:16-alpine` | `sha256:32d89e53fae4fdd5b1dfc4d5b3bab30ddc63bc11828467ac89f80e4fcb9ae585` |
| `redis:7-alpine` | `sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe` |
| `rabbitmq:3.13-management-alpine` | `sha256:606d8c0d6b3c18d1da9afc53bc7cdb2a8d5486df91b5a9830e9e07626c9ae281` |
| `nginx:alpine` | `sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8` |
| `rustfs/rustfs:latest` *(Dev-Only)* | `sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c` |

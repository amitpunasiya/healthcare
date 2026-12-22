# VITLOJAS – VERIFIED RELEASE INVENTORY

**Date:** 2026-12-18  
**Git Baseline:** `main @ 3659be7cec6164044bb9075c6a5703530fac6d69`

---

## 1. Platform & Container Infrastructure Versions

| Component | Verified Version / Image | Notes |
|---|---|---|
| **Node.js** | `v24.19.0` | Host & test runtime |
| **npm** | `11.17.0` | Package manager |
| **Docker Engine** | `Docker version 29.10.1, build c48360f` | Windows Desktop Docker Engine |
| **Docker Compose** | `Docker Compose version v5.8.1` | Supports `docker-compose.yml` + `dev` / `prod` overrides |
| **PostgreSQL** | `postgres:16-alpine` (`vitlojas-postgres`) | `8` isolated logical DBs (`db_identity`..`db_compliance`) |
| **Redis** | `redis:7-alpine` (`vitlojas-redis`) | Password-protected, `noeviction` |
| **RabbitMQ** | `rabbitmq:3.13-management-alpine` (`vitlojas-rabbitmq`) | `vitlojas.events`, `vitlojas.retry`, `vitlojas.dlx`, `18` queues |
| **Object Storage (Dev)** | `rustfs/rustfs:latest` (`vitlojas-rustfs`) | Private S3 dev storage (`dev-only` profile in Compose) |
| **Object Storage (Prod)** | AWS S3 Mumbai (`ap-south-1`) | Configured via `S3_ENDPOINT=https://s3.ap-south-1.amazonaws.com` |
| **Prisma ORM** | `prisma: ^6.5.0` / `@prisma/client` | Installed across all `8` microservices (`^6.5.0` in `package.json`) |

---

## 2. Microservices, Gateway & Shared Packages

| Package / Directory | Package Name & Version | Target Database / Role | Build Status |
|---|---|---|---|
| `gateway/` | `@vitlojas/api-gateway@1.0.0` | Express proxy, JWT, RBAC, Redis rate limit, WS proxy | **PASS** (`tsc`) |
| `packages/shared-messaging/` | `@vitlojas/shared-messaging@1.0.0` | OutboxRelay, RabbitMQ retry/DLQ, Redis idempotency | **PASS** (`tsc`) |
| `services/identity-service/` | `@vitlojas/identity-service@1.0.0` | `db_identity` — OTP auth, JWT/refresh, IDs, deletion | **PASS** (`prisma + tsc`) |
| `services/directory-service/` | `@vitlojas/directory-service@1.0.0` | `db_directory` — Profiles, Fleet, `VIT-LAB-*`, Admin search | **PASS** (`prisma + tsc`) |
| `services/catalog-pricing-service/` | `@vitlojas/catalog-pricing-service@1.0.0` | `db_catalog` — Catalog, coupons, `₹350` pricing engine | **PASS** (`prisma + tsc`) |
| `services/booking-dispatch-service/` | `@vitlojas/booking-dispatch-service@1.0.0` | `db_booking` — Bookings, cart, tracking, recurring visits | **PASS** (`prisma + tsc`) |
| `services/payment-ledger-service/` | `@vitlojas/payment-ledger-service@1.0.0` | `db_payment` — Razorpay, refunds, 24h cash settlements | **PASS** (`prisma + tsc`) |
| `services/media-document-service/` | `@vitlojas/media-document-service@1.0.0` | `db_media` — Private KYC & report uploads/downloads | **PASS** (`prisma + tsc`) |
| `services/notification-realtime-service/` | `@vitlojas/notification-realtime-service@1.0.0` | `db_notification` — Socket.IO, BullMQ, PG prefs, SES/FCM/Expo | **PASS** (`prisma + tsc`) |
| `services/compliance-support-service/` | `@vitlojas/compliance-support-service@1.0.0` | `db_compliance` — 48 policies, AI chatbot, complaints, Audit | **PASS** (`prisma + tsc`) |

---

## 3. Client Applications & Rollback Standby

| Application | Package Name & Version | Verification Summary |
|---|---|---|
| **Customer & Provider Website (`frontend/`)** | `frontend@1.0.0` | `tsc -b && vite build` (`1678 modules`, `0` errors) |
| **Admin Dashboard (`admin/`)** | `admin@1.0.0` | `tsc -b && vite build` (`1591 modules`, `0` errors) |
| **Mobile App — Android & iOS (`mobile/`)** | `carepulse-mobile@1.0.0` (`Expo SDK 58`, `RN 0.88.1`) | `tsc --noEmit` (`0` errors), Android (`1133 modules`) & iOS (`1136 modules`) Metro JS bundles, `4/4` `₹350` pricing tests *(EAS native `.aab`/`.ipa` pending prod)* |
| **Legacy Backend Standby (`backend/`)** | `healthcare-backend@1.0.0` | `tsc` clean (`exit 0`); preserved read-only for `< 2m` rollback standby |

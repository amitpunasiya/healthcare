# Vitlojas — Home Healthcare Marketplace

Vitlojas is an on-demand home healthcare marketplace (`vitlojas.com` / `admin.vitlojas.com`) connecting patients and families with verified physiotherapists, occupational therapists, elder care nurses/caregivers, and diagnostic labs for doorstep home visits (currently operating in Indore, MP, India).

---

## 1. Product Scope & User Roles

### Core Healthcare Categories
1. **Physiotherapy** — Post-surgical rehab, neurological, orthopedic, sports, and geriatric home therapy sessions.
2. **Occupational Therapy** — Pediatric developmental therapy, sensory integration, ADL/functional independence training at home.
3. **Elder Care** — Home nursing, senior daily caregiving, post-hospitalization recovery, and vitals monitoring.
4. **Laboratory Test** — Doorstep sample collection and diagnostic panels (`basePrice`-sorted ascending from lowest price, multi-test cart selection, and digital report delivery).

### Platform Portals & Roles
| Role | Surface | Key Capabilities |
| :--- | :--- | :--- |
| **`CUSTOMER`** | Web (`frontend/`) & Mobile (`mobile/`) | OTP phone login, service discovery & search, multi-test lab booking, cart, 4-step booking flow, Razorpay / cash-on-visit payment, live booking status via Socket.IO, report downloads, support tickets & complaints. |
| **`PROVIDER`** | Web (`frontend/`) & Mobile (`mobile/`) | Registration & KYC document upload, live verification sync, online/offline availability toggle, real-time booking alerts & dispatch workflow, earnings & cash settlement ledger. |
| **`LAB` / `LAB_EMPLOYEE`** | Web (`frontend/`) & Mobile (`mobile/`) | Diagnostic lab portal, collector/employee provisioning (`LAB_EMPLOYEE`), doorstep sample collection tracking, diagnostic report upload/replacement. |
| **`CLINIC`** | Web (`frontend/`) | Multi-provider clinic roster, team availability, and clinic booking oversight. |
| **`ADMIN`** | Admin Web (`admin/`) | Provider/lab/document verification, catalog & pricing rules (`PricingAuditLog`), manual booking desk, payment settlements & refunds, broadcasts/notifications, compliance policies, support & complaints. Restricted via Nginx IP allowlist (`infra/nginx/admin-allowlist.conf`) and isolated port (`:8443`) in production. |

---

## 2. Locked Technology Stack & Architecture

Vitlojas runs a microservices backend backed exclusively by **PostgreSQL 16** (database-per-service isolation). **MongoDB is permanently removed from runtime.**

| Layer | Technologies | Notes |
| :--- | :--- | :--- |
| **API Gateway** | Node.js 20+, TypeScript 5, Express 4, Zod, `jsonwebtoken`, Redis rate limiting | Single entry point on `:5000`; streams multipart uploads & raw Razorpay webhooks before parsing; enforces JWT & `requireRoles(...)`. |
| **Microservices (`services/`)** | Node.js 20+, TypeScript 5, Express 4, Prisma 6 (`@prisma/client`), `pg`, Zod | 8 isolated domain services communicating asynchronously via transactional Outbox + RabbitMQ + Redis idempotency (`packages/shared-messaging`). |
| **Primary Databases** | PostgreSQL 16 (8 logical databases) | `db_identity`, `db_directory`, `db_catalog`, `db_booking`, `db_payment`, `db_media`, `db_notification`, `db_compliance`. |
| **Cache & Messaging** | Redis 7, RabbitMQ 3.13 (`amqplib`), Socket.IO 4 | Redis handles OTP TTL, gateway rate limits, and consumer idempotency; RabbitMQ (`vitlojas.events`, `vitlojas.retry`, `vitlojas.dlx`) guarantees durable outbox delivery. |
| **Media & Storage** | PostgreSQL `db_media.documents.file_data` (`MEDIA_STORAGE_MODE=postgres`) / S3-compatible RustFS dev (`9000`/`9001`) or AWS S3 `ap-south-1` | Self-hosted production stores uploaded KYC documents and reports in PostgreSQL `db_media`; `@aws-sdk/client-s3` remains supported for S3 mode. |
| **Customer & Provider Web (`frontend/`)** | React 18, TypeScript 5, Vite 6, React Router 7, Axios, Lucide React, Leaflet | Custom CSS design-token system (`styles/tokens.css`, `theme/tokens.ts`, `styles/components.css`, `styles/pages.css`) + PWA Web Push (`firebase`). |
| **Admin Dashboard (`admin/`)** | React 18, TypeScript 5, Vite 6, React Router 7, Axios, Lucide React | Uses the same custom CSS design-token system (`admin/src/styles/`). |
| **Mobile App (`mobile/`)** | React Native 0.88, Expo SDK 58, React 19, React Navigation 7, Axios, `socket.io-client` | Expo Go / EAS builds for Android & iOS. |
| **External Integrations** | BlackSMS (OTP/DLT SMS), Razorpay (Orders, Checkouts, Webhooks), Firebase Admin + Web Push (FCM), Amazon SES (optional email) | Configured via `.env` (never committed). |
| **Edge Proxy** | Nginx (`infra/nginx/nginx.conf`, `nginx.prod.conf`) | Serves web SPAs, proxies `/api/` and `/socket.io/` to `api-gateway`, terminates TLS (`443` & `:8443`), enforces `admin-allowlist.conf`. |

---

## 3. Service Port Map

| Component | Container / Directory | Port | Database / Store |
| :--- | :--- | :--- | :--- |
| Nginx (Edge Dev / HTTP) | `infra/nginx/` | `80`, `5173` (dev) | — |
| API Gateway | `gateway/` | `5000` | Redis 7 |
| Identity Service | `services/identity-service/` | `4001` | `db_identity` + Redis |
| Directory Service | `services/directory-service/` | `4002` | `db_directory` + Redis |
| Catalog & Pricing Service | `services/catalog-pricing-service/` | `4003` | `db_catalog` + Redis |
| Booking & Dispatch Service | `services/booking-dispatch-service/` | `4004` | `db_booking` + Redis |
| Payment & Ledger Service | `services/payment-ledger-service/` | `4005` | `db_payment` |
| Media & Document Service | `services/media-document-service/` | `4006` | `db_media` (+ Postgres `bytea` or S3) |
| Notification & Realtime Service | `services/notification-realtime-service/` | `4007` | `db_notification` + Redis |
| Compliance & Support Service | `services/compliance-support-service/` | `4008` | `db_compliance` |
| Admin Panel | `admin/` | `5174` | — |
| PostgreSQL / Redis / RabbitMQ / RustFS | `docker-compose.dev.yml` | `5432` / `6379` / `5672, 15672` / `9000, 9001` | Local stateful volumes |

---

## 4. Quick Start & Common Commands

### Prerequisites
- Node.js `>= 20.x`, npm `>= 10.x`, Docker & Docker Compose
- Copy `.env.docker.example` to `.env` for local development (never commit `.env*` files).

### Start Full Backend + Web Stack (Docker Dev)
```bash
cp .env.docker.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```
- **Customer/Provider Web:** `http://localhost` or `http://localhost:5173` (`VITE_API_BASE_URL=/api/v1`)
- **Admin Dashboard:** `http://localhost:5174`
- **API Gateway Health:** `http://localhost:5000/api/v1/health`

*(Dev OTP bypass in `docker-compose.dev.yml` defaults to `DEV_OTP_BYPASS=true` / `DEV_OTP_CODE=123456`; production `docker-compose.prod.yml` forces `DEV_OTP_BYPASS=false`.)*

### Run Frontend / Admin / Mobile Dev Servers Directly
```bash
# Customer/Provider Web (uses VITE_API_BASE_URL or local proxy)
npm --prefix frontend run dev

# Admin Web
npm --prefix admin run dev

# Mobile (Expo Go on LAN)
cd mobile
# Configure EXPO_PUBLIC_SERVER_IP in mobile/.env.local to your PC's LAN IPv4
npx expo start --lan --port 8081
```

### Build & Test Commands
```bash
# Web builds
npm --prefix frontend run build
npm --prefix admin run build

# Shared messaging & service tests (requires Docker Postgres/Redis/RabbitMQ up)
npm --prefix packages/shared-messaging test
npm --prefix services/directory-service test
npm --prefix gateway test
```

---

## 5. Production Infrastructure, TLS & Backups

- **Production Compose:** `docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml up -d` (see `.env.production.example` and verify via `node infra/scripts/validate-prod-env.mjs`).
- **TLS & Admin Isolation:** Production expects `fullchain.pem` and `privkey.pem` in `${TLS_CERTS_DIR}` (default `./infra/nginx/certs`, gitignored). Admin TLS binds `${ADMIN_BIND_IP:-127.0.0.1}:8443:8443` and enforces `infra/nginx/admin-allowlist.conf`.
- **Object / Media Storage:** Set `MEDIA_STORAGE_MODE=postgres` for self-hosted `db_media` storage, or `s3` for AWS S3 `ap-south-1` (`infra/storage/init-buckets.mjs` initializes RustFS buckets in local dev).
- **Database Backup & Restore (`infra/postgres/`):**
  - Backup all 8 databases with SHA-256 checksums: `infra/postgres/backup-all.ps1` (Windows) or `infra/postgres/backup-all.sh` (Linux).
  - Restore all 8 databases safely (requires SHA-256 match + explicit confirmation): `infra/postgres/restore-all.ps1 -ConfirmFullRestore` or `infra/postgres/restore-all.sh`.

---

## 6. AI & Contributor Instructions

Read [AGENTS.md](./AGENTS.md) before making any code, schema, infrastructure, or UI change.

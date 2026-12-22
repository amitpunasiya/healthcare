# VITLOJAS – Phase 8.20 Docker Image Remediation & Rehearsal Report (Finding T1)

**Date:** 2026-12-22T04:15+05:30 (`2026-12-21T22:45Z`)  
**Phase:** 8.20 – Targeted Remediation of Phase 8.19 Technical Finding T1  
**Scope:** Strictly T1 ONLY — rebuild all 8 stale microservice/gateway Docker images from latest verified source without modifying application source code, verify artifacts inside each image, deploy & verify all 14 Prisma migrations (`64` tables including `notification_preferences`) in a separate isolated rehearsal stack, and preserve all staging volumes, `:5000` legacy backend, and `:8081` Expo Go daemon (`5 PASS / 8 PENDING`).  
**Brand:** VITLOJAS — Your Health, Our Care.

---

## 1. Executive Outcome & Exact Counts

**Phase 8.19 Finding T1 Status:** **`RESOLVED` (`0` stale files remaining across all rebuilt images; `14/14` Prisma migrations and `64/64` tables verified inside isolated container rehearsal)**

| Verification Domain | PASS | FAIL | BLOCKED *(External Prod)* | PENDING *(Device Manual)* | Notes |
|---|---:|---:|---:|---:|---|
| 1. Build Context & Source-to-Image Currency Audit | **8** | **0** | 0 | 0 | Inspected all `8` Dockerfiles, `.dockerignore`s & `42` newer files vs Dec 17 images |
| 2. Rebuilt Docker Images & Compiled Artifact Verification | **8** | **0** | 0 | 0 | All `8` images rebuilt (`0` code edits) & verified `stale_count=0` |
| 3. Isolated Rehearsal 14/14 Prisma Migrations & 64-Table Parity | **8 DBs (`14/14` migrations)** | **0** | 0 | 0 | Upgraded from Phase 8.18 `13/14` (`63` tables) → **`14/14` (`64` tables incl. `notification_preferences`)** |
| 4. DB Role Ownership & Cross-Database Isolation | **4** | **0** | 0 | 0 | Own DB reads succeed (`svc_identity`, `svc_notification`), cross-DB `CONNECT` denied (`rc=2`) |
| 5. Isolated Full-Stack Container Startup, Health & HTTPS Probes | **14 containers + 9 edge probes** | **0** | 0 | 0 | `8/8` services `/health`, `api-gateway:5000`, `nginx`, `5/5` RMQ queue consumers (`q.audit.events=1`), `9/9` edge probes |
| 6. Staging Continuity & Safety Preservation | **4** | **0** | 0 | 0 | `5/5` `healthcare_vitlojas_*` volumes intact, `reconcile` **`33/33 [MATCH]` (`₹0.00` variance)**, `:5000` (`200 OK`) & `:8081` (`packager-status:running`) live |
| **Phase 8.20 Technical Subtotal** | **46** | **0** | 0 | 0 | **Finding T1 100% Closed** *(Note: T2 & T3 from Phase 8.19 remain out of T1 scope)* |
| **External Production Blockers (Held)** | 0 | 0 | **6** | 0 | VPS, DNS/TLS, AWS S3 Mumbai, Live BlackSMS/Razorpay/Secrets, Admin VPN allowlist, App Store signing |
| **Phase 8.13 Android Physical-Device Checklist** | **5** | **0** | 0 | **8** | Preserved paused on `:8081` as instructed |

*(Operational Note: Because the Windows host restarted between Phase 8.19 and Phase 8.20, Docker Desktop, the `:5000` legacy backend daemon, and the `:8081` Expo Go LAN daemon (`REACT_NATIVE_PACKAGER_HOSTNAME=192.168.29.14`) were started cleanly and verified operational.)*

---

## 2. Before vs. After Comparison (All 8 Affected Images)

| # | Image (`healthcare-*:latest`) | Phase 8.19 Stale Timestamp & ID | Newer Disk Files Missed Before Build | Phase 8.20 Rebuilt Timestamp & ID | Post-Build Stale Files | Artifacts Verified Inside Rebuilt Container |
|---:|---|---|---|---|---:|---|
| 1 | `api-gateway` | `2026-12-17 18:06:15 IST` (`ca5b9986e97f`) | `3` (`src/app.ts`, `package.json`, `src/config.ts`) | **`2026-12-22 03:50:04 IST`** (`e10c99e954a0`, `218MB`) | **`0`** | `dist/app.js` contains `/api/v1/notifications` & `verify-document` |
| 2 | `identity-service` | `2026-12-17 18:06:27 IST` (`855b28134d4a`) | `4` (`src/config.ts`, `authController.ts`, `authRoutes.ts`, `otpService.ts`) | **`2026-12-22 03:50:36 IST`** (`4d85bebf3e50`, `1.19GB`) | **`0`** | `dist/config.js` contains `fcmEnabled`; `prisma/migrations` has `20261211000000_init` |
| 3 | `directory-service` | `2026-12-17 17:09:28 IST` (`92e5d0aa05a5`) | `5` (`package-lock.json`, `package.json`, `adminDirectoryController.ts`, `directoryRoutes.ts`, `config.ts`) | **`2026-12-22 03:53:04 IST`** (`31a233d4abd3`, `1.21GB`) | **`0`** | `dist/routes/directoryRoutes.js` contains `complaints`; `2` Prisma migrations present |
| 4 | `catalog-pricing-service` | `2026-12-17 23:03:22 IST` (`c9d6f5c8e9fc`) | `1` (`src/config.ts`) | **`2026-12-22 03:53:54 IST`** (`4d62d91b583d`, `1.19GB`) | **`0`** | `dist/config.js` `production` guard & `2` Prisma migrations present |
| 5 | `booking-dispatch-service` | `2026-12-17 18:06:31 IST` (`863acefc0769`) | `6` (`package-lock.json`, `package.json`, `bookingController.ts`, `bookingRoutes.ts`, `recurringEngine.ts`, `config.ts`) | **`2026-12-22 03:56:23 IST`** (`422ca4495f50`, `1.21GB`) | **`0`** | `dist/app.js` contains `pending-count`; `dist/services/recurringEngine.js` & `1` migration present |
| 6 | `payment-ledger-service` | `2026-12-17 18:06:27 IST` (`2c782f1b984f`) | `5` (`package-lock.json`, `package.json`, `settlementController.ts`, `paymentRoutes.ts`, `config.ts`) | **`2026-12-22 03:59:12 IST`** (`25a370f2723c`, `1.21GB`) | **`0`** | `dist/routes/paymentRoutes.js` `/webhook` + `dist/controllers/settlementController.js` + `2` migrations present |
| 7 | `notification-realtime-service` | `2026-12-17 17:08:56 IST` (`1d95fba8dbc3`) | `11` (incl. `20261218000000_notification_preferences/migration.sql`, `schema.prisma`, `deliveryProviders.ts`, `config.ts`, `notificationController.ts`, `adminNotificationController.ts`, `notificationRoutes.ts`, `notificationEventConsumer.ts`, `realtimeSocketService.ts`, `package*.json`) | **`2026-12-22 04:03:01 IST`** (`59a4825e99b8`, `1.5GB`) | **`0`** | `3` Prisma migrations incl. **`20261218000000_notification_preferences`**; `sesEnabled`/`fcmEnabled` in `dist/config.js`; `notificationPreference` in `dist/controllers/notificationController.js` |
| 8 | `compliance-support-service` | `2026-12-17 23:03:17 IST` (`4f61fea0a644`) | `7` (`package*.json`, `supportController.ts`, `complianceRoutes.ts`, `auditEventConsumer.ts`, `server.ts`, `config.ts`) | **`2026-12-22 04:05:47 IST`** (`c0e6e5699df4`, `1.21GB`) | **`0`** | `dist/services/auditEventConsumer.js`, `dist/controllers/supportController.js` & `2` migrations present |

*(Already rebuilt in Phase 8.18 and verified `stale_count=0`: `healthcare-media-document-service` `d9bc79bcbb4c`, `healthcare-frontend` `7234eff282a4`, `healthcare-admin` `22cb2ad0f23c`.)*

---

## 3. Isolated Rehearsal Schema, 14/14 Migrations & Isolation Comparison

Executed inside dedicated temporary Compose project `vitlojas-rehearsal-820` (dedicated volumes `vitlojas-rehearsal-820_vitlojas_*`, zero `healthcare_vitlojas*` volume mounts verified by assertion, `validate-prod-env.mjs` `41/41` pass):

| Logical DB | Owner Role | Tables *(excl. `_prisma_migrations`)* | Phase 8.18 Migrations | **Phase 8.20 Migrations** | Indexes | Constraints | Prisma Status |
|---|---|---:|---:|---:|---:|---:|---|
| `db_identity` | `svc_identity` | `5` | `1` | **`1`** | `20` | `51` | Up to date |
| `db_directory` | `svc_directory` | `15` | `2` | **`2`** | `47` | `186` | Up to date |
| `db_catalog` | `svc_catalog` | `10` | `2` | **`2`** | `27` | `106` | Up to date |
| `db_booking` | `svc_booking` | `10` | `1` | **`1`** | `32` | `108` | Up to date |
| `db_payment` | `svc_payment` | `6` | `2` | **`2`** | `25` | `89` | Up to date |
| `db_media` | `svc_media` | `4` | `1` | **`1`** | `14` | `44` | Up to date |
| `db_notification` | `svc_notification` | **`7`** *(+1)* | `2` | **`3` (`+20261218000000_notification_preferences`)** | `22` | `72` | Up to date |
| `db_compliance` | `svc_compliance` | `7` | `2` | **`2`** | `23` | `78` | Up to date |
| **TOTAL** | **`8 svc_*`** | **`64`** | `13` | **`14 / 14`** | **`210`** | **`734`** | **`100% parity w/ staging`** |

- **`notification_preferences` Verification (`db_notification`):** Confirmed table created cleanly by `20261218000000_notification_preferences`, owned by `svc_notification`, with columns `id` (`uuid`, PK), `user_id` (`uuid`, UNIQUE), `email_enabled`, `sms_enabled`, `push_enabled` (`boolean NOT NULL DEFAULT true`), `created_at`, `updated_at`.
- **Cross-DB Isolation Tests:**
  - `svc_identity` → `db_identity` (`SELECT count(*) FROM users`): **`own_identity_ok=0`** (PASS)
  - `svc_notification` → `db_notification` (`SELECT count(*) FROM notification_preferences`): **`own_notification_prefs_ok=0`** (PASS)
  - `svc_identity` → `db_booking`: **`FATAL: permission denied for database "db_booking"`** (`rc=2`, PASS)
  - `svc_notification` → `db_identity`: **`FATAL: permission denied for database "db_identity"`** (`rc=2`, PASS)

---

## 4. Full 14-Container Startup, Health & HTTPS Route Verification

All `14` runtime containers started cleanly inside `vitlojas-rehearsal-820` (`rabbitmq-init` exited `0`) before clean teardown (`down -v --remove-orphans`):
- **Internal `/health` Checks:** `identity` (`4001`), `directory` (`4002`), `catalog-pricing` (`4003`), `booking-dispatch` (`4004`), `payment-ledger` (`4005`), `notification-realtime` (`4007`), `compliance-support` (`4008`), and `api-gateway` (`5000/api/v1/health`) all returned `ok` / `up` with DB + Redis connected; `media-document-service` (`4006`) returned `db: connected`, `storageRegion: ap-south-1` within 2s.
- **Rebuilt Optional Integration & RabbitMQ Checks:** `notification-realtime-service` logs confirmed graceful `SES_ENABLED != true` & `FCM_ENABLED != true` startup gating; RabbitMQ showed `5/5` domain queues with active `consumers=1` (including `q.audit.events=1`) and `18/18` queues at `0` messages.
- **HTTPS Edge & Rebuilt Route Probes (`9/9 PASS`):** `http://127.0.0.1:28080/nginx-health` (`200`), HTTP→HTTPS `301`, Frontend `https://127.0.0.1:28443/` (`200`), `/api/v1/health` (`200`), `/api/v1/services/categories` (`200`), `PATCH /api/v1/notifications/preferences` (`401`), `GET /api/v1/admin/users/CUS001/bookings` (`401`), `POST /api/v1/settlements/webhook` (`400` invalid HMAC signature — public route active in rebuilt Gateway & Payment images), Admin `:28444` (`200`).

---

## 5. Continuity, Safety & Remaining Non-T1 Items

- **Preserved Staging State:** All `5/5` `healthcare_vitlojas_*` volumes (`minio_data`, `pg_data`, `rabbitmq_data`, `redis_data`, `rustfs_logs`), `4/4` staging infra containers (`vitlojas-postgres`, `rabbitmq`, `rustfs`, `redis`), `reconcile` (**`33/33 [MATCH]`, `₹0.00` variance**), Legacy Backend (`http://127.0.0.1:5000/api/health` → `200`), and Expo Go LAN (`http://127.0.0.1:8081/status` → `200 packager-status:running`, `5 PASS / 8 PENDING`) remain untouched and operational. Zero rehearsal containers or temporary rehearsal volumes remain.
- **Remaining Technical Items Outside Phase 8.20 (T1 Scope):** Phase 8.19 **T2** (`bookingDispatchService.test.ts:200` intermittent sequential `500` investigation) and **T3** (`263` uncommitted repo files baseline commit & minor runbook doc/queue hygiene) remain untouched as instructed (`Stop after completing T1 and generating the report`).

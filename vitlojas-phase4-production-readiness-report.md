# VITLOJAS – PHASE 4: PRODUCTION CUTOVER READINESS AUDIT REPORT (READ-ONLY)

**Date:** 2026-12-18  
**Audit Mode:** Strictly **READ-ONLY** (Zero writes to MongoDB or PostgreSQL, zero code/config edits, zero Docker volume changes, zero traffic cutover)  
**Verified Baseline Archive:** `D:\Healthcare\backups\postgres\post-phase-e2-verified\20261217-225202` (`8/8` SHA-256 verified)  
**Live Reconciliation Gate:** `npm --prefix d:\Healthcare\infra\migrations run reconcile` -> **`[RECONCILIATION PASSED]`** (`₹0.00` variance)  
**Final Cutover Recommendation:** **CONDITIONAL GO (HOLD LIVE TRAFFIC SWITCH UNTIL 5 PRE-CUTOVER PREREQUISITES ARE COMPLETED)**

---

## 1. Executive Verdict & Audit Tally

The migrated VITLOJAS PostgreSQL data layer, 8 domain microservices, API Gateway, RabbitMQ/Redis/S3 infrastructure, and all 5 client targets (Customer Web, Provider Web, Admin Portal, Mobile Android, Mobile iOS) are **architecturally and functionally READY**, with **exact 33-collection & ₹0.00 financial parity** verified live.

However, **5 operational/production-configuration blockers** (`docker-compose.prod.yml` missing `JWT_SECRET` for `media-document-service`, unprovisioned root `.env` / third-party API secrets, AWS S3 Mumbai sync of the 43 documents, TLS/Admin port hardening + `q.audit.events` TTL/purge, and final freeze-window delta ETL) remain intentionally outside staging scope. Therefore, immediate production cutover is **CONDITIONAL GO** pending execution of those 5 prerequisites.

| Audit Domain | Checks Audited | PASS | FAIL | BLOCKED / PRE-CUTOVER ACTION | Summary |
|---|---:|---:|---:|---:|---|
| **1. Database Readiness** | `8` | **`8`** | `0` | `0` | `63` tables, `216` indexes, `106` constraints, `svc_*` ownership, `6/6` counters, `[RECONCILIATION PASSED]` (`₹0.00`) |
| **2. Microservices Production Readiness** | `10` | **`9`** | `0` | **`1`** | `8/8` services + Gateway + Outbox/60s sweeper ready; **Blocker:** `media-document-service` lacks `JWT_SECRET` in `prod.yml` |
| **3. Cross-Platform Readiness** | `5` | **`5`** | `0` | `0` *(2 build notes)* | Web, Admin, Android, iOS verified; prod builds must pass `VITE_API_BASE_URL` / `EXPO_PUBLIC_API_URL` |
| **4. Security Audit** | `10` | **`8`** | `0` | **`2`** | PG least-privilege (`8/8`), Redis auth, RabbitMQ DLQ, RustFS `403`, zero log secret leaks; **Blocked:** prod `.env`/TLS + AWS S3 Mumbai upload |
| **5. Performance & Reliability** | `8` | **`7`** | `0` | **`1`** | PG `1.6–7.0ms`, Redis `1.34ms`, Gateway `16.8–32.5ms`, `SIGTERM`/`503`, `24/24` dumps verified; **Note:** external alerting hooks pending |
| **6. Shadow Difference Review** | `1` | **`1`** | `0` | `0` | Legacy `GET /settlements/my-earnings` `.save()` confirmed unnecessary monolithic side-effect |
| **7. Cutover & Rollback Plan** | `7` | **`7`** | `0` | `0` | Sequence, freeze, delta ETL, routing, triggers, `~5–10m` downtime, `<2m` rollback ready |
| **TOTAL** | **`49`** | **`45`** | **`0`** | **`4`** | **0 Code FAILs; 4 Pre-Cutover Config/Ops Gates** |

---

## 2. Database Readiness (`8/8` PASS)

1. **Full 33-Collection & Financial Reconciliation (`npm run reconcile`, `task-13237`):** **`[RECONCILIATION PASSED]`**
   - `0` count mismatches across `32` SQL tables + ephemeral Redis `authotps`.
   - Exact INR `NUMERIC(12,2)` parity (`₹0.00` variance): `bookingsTotalAmount = 2085.00`, `bookingsPlatformCommission = 415.00`, `bookingsProviderAmount = 1670.00`, `settlementsGrossAmount = 800.00`, `settlementsNetEarning = 320.00`, `payments/refunds/platformPayable/openCashDue = 0.00`, `Orphan refunds = 0`.
2. **All 8 Logical Databases & Service Ownership (`phase4_db_audit.sql`):**

| Database | Owner & Exact `datacl` | Tables *(excl. `_prisma_migrations`)* | Indexes | Constraints | Schema Owner Uniformity |
|---|---|---:|---:|---:|---|
| `db_identity` | `svc_identity` (`svc_identity=CTc/svc_identity`) | `5` | `21` | `12` | `svc_identity` |
| `db_directory` | `svc_directory` (`svc_directory=CTc/svc_directory`) | `15` | `48` | `24` | `svc_directory` |
| `db_catalog` | `svc_catalog` (`svc_catalog=CTc/svc_catalog`) | `10` | `28` | `16` | `svc_catalog` |
| `db_booking` | `svc_booking` (`svc_booking=CTc/svc_booking`) | `10` | `33` | `19` | `svc_booking` |
| `db_payment` | `svc_payment` (`svc_payment=CTc/svc_payment`) | `6` | `26` | `9` | `svc_payment` |
| `db_media` | `svc_media` (`svc_media=CTc/svc_media`) | `4` | `15` | `7` | `svc_media` |
| `db_notification` | `svc_notification` (`svc_notification=CTc/svc_notification`) | `6` | `21` | `9` | `svc_notification` |
| `db_compliance` | `svc_compliance` (`svc_compliance=CTc/svc_compliance`) | `7` | `24` | `10` | `svc_compliance` |
| **Total** | **`8` isolated roles** | **`63`** | **`216`** | **`106`** | **`0` `PUBLIC` grants** |

3. **Identity Counters (`6/6` verified in `db_identity.id_counters`):**
   - `carepulse_id_ADMIN = 2`, `carepulse_id_CUSTOMER = 8`, `carepulse_id_LAB = 2`, `carepulse_id_LAB_EMPLOYEE = 1`, `carepulse_id_PROVIDER = 12`, `vitlojas_lab_employee_id = 1`.
4. **Orphans, Duplicates & FK Integrity:** `0` duplicates, `0` unintended FK violations; `12` orphaned `policyacceptances` quarantined cleanly (`52/52` valid FKs); `10` historical orphan-ref `notifications` preserved (`34/34`); `2` settlements with missing payment docs safely preserved (`payment_id = NULL`, nullable).

---

## 3. Microservices Production Readiness (`9/10` PASS, `1` BLOCKED)

- **All 8 Services + API Gateway Compiled & Verified:** `identity`, `directory`, `catalog-pricing`, `booking-dispatch`, `payment-ledger`, `notification-realtime`, `media-document`, `compliance-support`, plus `api-gateway` and `shared-messaging` (`14/14` suites + `21/22` exact shadow parity).
- **Health, Shutdown & Background Jobs:** All `8` service `app.ts` files expose `/health` returning `503` on database/storage outage; all `9` entrypoints (`8` services + Gateway) wire `SIGTERM` graceful shutdown handlers; `payment-ledger-service/src/server.ts:30-34` runs `sweepOverdueCashSettlements` every `60_000ms`; Outbox relays and Redis idempotency prevent duplicate processing.
- **BLOCKED #1 — Production Compose Secret Injection Gap (`docker-compose.yml` & `docker-compose.prod.yml`):**
  - `services/media-document-service/src/config.ts:13,32-35` **throws on boot in `NODE_ENV=production` if `JWT_SECRET` is missing**, yet neither `docker-compose.yml:349-363` nor `docker-compose.prod.yml:45-64` passes `JWT_SECRET` into `media-document-service`!
  - Additionally, `directory`, `catalog`, `payment`, `notification`, and `compliance` in `docker-compose.prod.yml` rely on `docker-compose.yml`'s `:-dev_jwt_secret_change_in_prod` fallback syntax instead of explicit `:?` fail-fast declarations, and `docker-compose.prod.yml` should also enforce `BLACKSMS_API_KEY`, `AWS_SES_*`, `EXPO_ACCESS_TOKEN`, `FIREBASE_*`, and `CORS_ORIGIN`.

---

## 4. Cross-Platform Readiness (`5/5` PASS + Build-Env Notes)

| Platform | Verified Scope & Status | Production Cutover Configuration Note |
|---|---|---|
| **Customer Website** | **PASS** (`14/14` Gateway endpoints, `tsc -b && vite build`) | Must pass production `VITE_API_BASE_URL` (e.g. `/api/v1`) at Docker/Vite build time so `client.ts:8` does not default to `:5000`. |
| **Provider & Lab Website** | **PASS** (`13/13` Gateway endpoints, availability, fleet, `24h` settlement) | Shares `frontend` build-time `VITE_API_BASE_URL`. |
| **Admin Dashboard** | **PASS** (`9/9` Gateway endpoints, `tsc -b && vite build`) | Must pass production `VITE_API_BASE_URL` at build time (`admin/.env` currently absent); restrict `:8080` in `nginx.prod.conf` behind VPN/IP allowlist. |
| **Mobile App — Android** | **PASS** (`17/17` endpoints, Socket.IO, `₹350` helper, `tsc --noEmit`, Metro `1133 modules`) | `mobile/.env.local` points to LAN dev IP; release APK/AAB build must set production `EXPO_PUBLIC_API_URL=https://<domain>/api/v1`. |
| **Mobile App — iOS** | **PASS** (`17/17` endpoints, Socket.IO, `₹350` helper, `tsc --noEmit`, Metro `1136 modules`) | Set production `EXPO_PUBLIC_API_URL` and APNs/FCM credentials in EAS build profile. |

---

## 5. Security Audit (`8/10` PASS, `2` BLOCKED Pre-Cutover)

- **PostgreSQL Least-Privilege (`8/8` Verified Live):** Every `svc_*` role succeeded on its own `db_*` and failed with `permission denied for database` on cross-DB connection probes (`phase4_infra_sec_audit.js`).
- **Redis Password & Eviction Policy:** Unauthenticated client rejected with `NOAUTH Authentication required.`; authenticated `PING` succeeded (`1.34ms`) with `maxmemory-policy = noeviction`.
- **RabbitMQ Exchanges, DLQs & Unconsumed Queue Finding:** `vitlojas.events` (`topic`), `vitlojas.retry` (`direct`), `vitlojas.dlx` (`topic`) durable; `18` queues present (`6` DLQs at `0` messages). **Operational Observation:** `q.audit.events` holds `101` ready messages with `0` consumers; configure TTL/max-length or attach an audit consumer and purge test queues before cutover.
- **RustFS Private Storage (`dev`):** `vitlojas-documents` (`43` objects) & `vitlojas-reports` (`0` objects) block anonymous HTTP GET (`403`).
- **Log Sanitization Scan (`gateway/src`, `shared-messaging/src`, `services/*/src`):** Zero `console.*` calls expose raw passwords, secrets, OTPs, JWTs, or `DATABASE_URL`.
- **JWT, RBAC, IDOR, CORS, Rate Limiting & Internal Endpoint Isolation:** All verified (`401`, `403` RBAC, `/internal/*` `403`, CORS deny, `logout-all` `tokenVersion` revocation, Redis `429` + fallback).
- **BLOCKED #2 — Production Environment File & Provider Credentials:** Root `d:\Healthcare\.env` does not exist yet (`MISSING`); `backend/.env` lacks `BLACKSMS_API_KEY`, `AWS_SES_*`, `FIREBASE_*`, and production AWS S3 Mumbai (`ap-south-1`) credentials (`AWS_S3_ACCESS_KEY_ID` / `AWS_S3_SECRET_ACCESS_KEY`).
- **BLOCKED #3 — TLS / HTTPS & AWS S3 Mumbai Sync:** `infra/nginx/nginx.prod.conf` currently listens on HTTP `80` & `8080` only (must sit behind TLS/ALB/HTTPS or add SSL server blocks + `/health` alias), and the `43` documents in local RustFS must be synced to private AWS S3 Mumbai (`ap-south-1`) buckets before cutover.

---

## 6. Performance & Reliability (`7/8` PASS, `1` Operational Note)

| Check | Measured Staging Evidence | Status |
|---|---|---|
| **DB Pool Latency (`8` `svc_*` pools)** | `SELECT 1`: `1.60ms–4.35ms`; `_prisma_migrations`: `3.90ms–6.96ms` | **PASS** |
| **Redis Ping Latency** | `1.34ms` authenticated `PONG` | **PASS** |
| **API Gateway End-to-End Latency** | Client averages: `AdminPortal 16.8ms`, `Mobile-iOS 17.7ms`, `Mobile-Android 19.3ms`, `ProviderWeb 23.8ms`, `CustomerWeb 32.5ms` (vs Legacy Mongo `27.5ms–463.6ms`) | **PASS** |
| **Service & Infra Health** | `4/4` Docker infra containers `Up 30 hours (healthy)`; `8/8` service `/health` return `503` on failure | **PASS** |
| **Graceful Shutdown & Failure Recovery** | `SIGTERM` handlers on all `9` Node servers; Redis outage auth fallback + RabbitMQ exponential backoff & DLQ verified | **PASS** |
| **Backup & Restore Integrity** | All `24/24` `.dump` files across `pre-etl\20261217-181908`, `pre-phase-e2\20261217-223803`, & `post-phase-e2-verified\20261217-225202` matched SHA-256 (`match=True`); `restore-all.ps1` `svc_*` restore verified | **PASS** |
| **Database Connection Pool Sizing** | Prisma default pooling healthy under concurrency E2E; set explicit `?connection_limit=10` in prod `DATABASE_URL` strings if scaling replicas | **PASS** |
| **Monitoring & Alerting Readiness** | Structured `x-request-id` JSON logs & `/health` endpoints exist; **external Prometheus/Grafana/CloudWatch alerting & DLQ monitors not yet wired** | **PRE-CUTOVER NOTE** |

---

## 7. Shadow Difference Review: `GET /api/v1/settlements/my-earnings`

Direct inspection of `backend/src/controllers/settlementController.ts:164` & `backend/src/services/cashSettlementService.ts:62-110` vs. `services/payment-ledger-service/src/services/cashSettlementService.ts:13-96` & `server.ts:30-34`:

1. **Why Legacy Failed Under Read-Only Guard (`500`):** Legacy `getMyEarnings` invokes `calculateProviderSettlementStatus(entityUserId)`, which unconditionally executes `await providerProfile.save()` on **every GET request** (even when `overdueCount === 0` and no restriction flags changed) and mutates `DUE -> OVERDUE` during GETs.
2. **Why Microservice Behavior (`200`) Is Superior:** `payment-ledger-service` computes live `isRestricted`, `overdueCount`, `overdueAmount`, `remainingSeconds`, and `paymentStatus` purely **read-only** via `paymentDeadline <= now` during `GET`, while its background `sweepOverdueCashSettlements` timer (`60s`) performs authoritative `DUE -> OVERDUE` writes, writes `PaymentAuditLog`, and publishes `settlement.cash.status_changed` Outbox events to `directory-service`.
3. **Business-Impact Classification:** **Unnecessary monolithic side effect.** All response payload fields and real-time restriction enforcement remain 100% compatible without lock contention on reads.

---

## 8. Cutover Plan, Downtime, Triggers & Rollback Procedure

### 8.1 Recommended Cutover Sequence (`~5–10 Minutes` Planned Maintenance Window)

1. **T-24h / Pre-Cutover Fixes (Outside Maintenance Window):**
   - Fix `JWT_SECRET` passthrough on `media-document-service` (and remaining services) in `docker-compose.yml` / `docker-compose.prod.yml`; add `CORS_ORIGIN`, `BLACKSMS_*`, `AWS_SES_*`, `FIREBASE_*` guards.
   - Provision AWS S3 Mumbai (`ap-south-1`) private buckets (`vitlojas-documents`, `vitlojas-reports`), upload existing `43` DB-linked documents via `migrate:files`, verify SHA-256 checksums + `BlockPublicAccess`.
   - Create production `.env` (with `>=64`-char `JWT_SECRET`, distinct strong DB/Redis/RabbitMQ passwords, live Razorpay/BlackSMS/SES/Firebase keys); configure `nginx.prod.conf` TLS (`443 ssl` / ALB), `/health` route, Admin VPN restriction, and `q.audit.events` TTL/purge.
   - Build & stage production `frontend`/`admin` images with production `VITE_API_BASE_URL` and prepare Mobile EAS OTA/store release targeting prod API domain.
   - Attach monitoring alerts (`/health` `!= 200`, `5xx > 1%`, `dlq.* > 0`, PG/Redis latency).
2. **T-0 Maintenance Window Start (Data Freeze):**
   - Put Legacy backend into maintenance (`503 Maintenance` or Nginx maintenance page) to freeze all MongoDB writes cleanly.
   - Take fresh MongoDB Atlas backup + PostgreSQL pre-cutover snapshot (`backup-all.ps1`).
3. **T+2m Final Delta ETL & Counter Sync:**
   - Purge test messages from RabbitMQ `q.audit.events`.
   - Run `npm --prefix infra/migrations run migrate:etl -- --all --reset-checkpoint` (plus `--migrate:files` for any newly uploaded documents since Wave 2) against MongoDB Atlas (read-only).
   - Run transactional **Phase E2** `GREATEST` sync (`carepulse_id_LAB_EMPLOYEE`) -> verify `id_counters` parity.
   - Run `npm --prefix infra/migrations run reconcile` -> **MUST EXIT `0` (`[RECONCILIATION PASSED]`, `₹0.00` variance)**.
4. **T+5m Production Stack Boot & Read/Auth Smoke Verification:**
   - Boot full Compose production stack: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`.
   - Verify `healthy` across Postgres, Redis, RabbitMQ, all `8` microservices, `api-gateway`, and `nginx` + run read-only smoke test (`/api/v1/health`, `/services/categories`, `/pricing/preview` ₹350 vs ₹351, `/providers`, `/labs`).
5. **T+8m Traffic Cutover & Hypercare Monitoring:**
   - Point DNS / load balancer to Nginx + API Gateway; keep MongoDB Atlas & Legacy Monolith warm in read-only standby for `48–72 hours`.

### 8.2 Automated Rollback Triggers & `< 2 Minute` Rollback Procedure

- **Immediate Rollback Triggers (Any ONE within 30 minutes of cutover):**
  - Any `5xx` error rate `> 2%` across `api-gateway` or payment/booking services
  - Any Razorpay payment verification / webhook failure or cash settlement calculation mismatch
  - S3 signed URL `403/500` regression blocking KYC or diagnostic reports
  - RabbitMQ Outbox backlog or `dlq.*` depth `> 0` with unrecoverable errors
- **Rollback Steps (`< 2 minutes` to restore service):**
  1. Switch Load Balancer / DNS / Nginx upstream immediately back to the standby Legacy Backend + MongoDB Atlas (zero data corruption in MongoDB; any new Postgres transactions during canary can be exported/reconciled afterward).
  2. Stop `api-gateway` & domain services to halt writes while preserving PostgreSQL diagnostics & `post-phase-e2-verified` / pre-cutover dumps.
  3. Re-enable Legacy traffic & confirm `/api/v1/health` `200` on Legacy.

### 8.3 Pre-Cutover Go / No-Go Checklist

- [x] `33/33` MongoDB collections & `NUMERIC(12,2)` financials reconciled (`₹0.00` variance)
- [x] `6/6` `id_counters` aligned (incl. `carepulse_id_LAB_EMPLOYEE = 1`)
- [x] All `8` services, Gateway, Web, Admin, Android & iOS verified (`14/14` suites, `70/70` endpoints, `21/22` shadow exact)
- [x] `8/8` DB least-privilege isolation, Redis auth, RabbitMQ DLQ, RustFS private access, `24/24` backup SHA-256 checksums verified
- [ ] **Action 1:** Add `JWT_SECRET` (and prod `:?` secret assertions) to `media-document-service` & sibling services in `docker-compose.yml` / `docker-compose.prod.yml`
- [ ] **Action 2:** Provision root production `.env` + external SMS/SES/Firebase/Razorpay/AWS S3 Mumbai credentials
- [ ] **Action 3:** Sync `43` documents to AWS S3 Mumbai (`ap-south-1`) private buckets & verify checksums + signed URLs
- [ ] **Action 4:** Configure TLS (`443 ssl`), Admin IP/VPN allowlist, `VITE_API_BASE_URL`/`EXPO_PUBLIC_API_URL` prod URLs, `q.audit.events` TTL/purge, and monitoring/DLQ alerts
- [ ] **Action 5:** Execute freeze-window delta ETL -> Phase E2 -> `npm run reconcile` before routing traffic

---

**STOPPING FOR EXPLICIT APPROVAL:** Phase 4 Read-Only Production Cutover Readiness Audit is complete. Awaiting your approval before making any production Compose/environment changes or scheduling cutover.

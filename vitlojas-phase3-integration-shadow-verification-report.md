# VITLOJAS – PHASE 3: MICROSERVICES INTEGRATION & SHADOW VERIFICATION REPORT

**Date:** 2026-12-17  
**Environment:** Local Docker Infra (`vitlojas-postgres`, `vitlojas-redis`, `vitlojas-rabbitmq`, `vitlojas-rustfs`), Compiled API Gateway + 8 Domain Microservices, Legacy MongoDB Express Read-Only Harness, Web (`frontend`), Admin (`admin`), Mobile (`mobile` — Android & iOS)  
**Verified Clean Snapshot:** `D:\Healthcare\backups\postgres\post-phase-e2-verified\20261217-225202`  
**Post-Verification Reconciliation:** `npm --prefix d:\Healthcare\infra\migrations run reconcile` -> **`[RECONCILIATION PASSED]`** (`₹0.00` variance, `id_counters = 6`)  
**Overall Phase 3 Verdict:** **PASS — INTEGRATION, SECURITY, CROSS-PLATFORM & SHADOW PARITY VERIFIED (STOPPED AWAITING SEPARATE APPROVAL FOR CUTOVER)**

---

## 1. Executive Summary & PASS / FAIL / BLOCKED Tally

Phase 3 end-to-end integration, security, cross-platform compatibility (Web, Admin, Android, iOS), and read-only shadow verification against MongoDB production data completed cleanly with **zero remaining failures**, **zero MongoDB mutations**, **zero PostgreSQL drift after final reconciliation (`₹0.00` variance)**, and **3 confirmed integration defects fixed and regression-tested**.

| Category | Executed Checks / Suites | PASS | FAIL | BLOCKED / HELD | Notes |
|---|---:|---:|---:|---:|---|
| **Application & Service Builds (`tsc` / Vite / Prisma / Metro)** | `15` | **`15`** | `0` | `0` | `frontend`, `admin`, `backend`, `mobile tsc`, `mobile android.bundle`, `mobile ios.bundle`, `shared-messaging`, `gateway`, all `8` services (`14` + Compose `config`) + rebuilt 2 patched Docker images (`task-13194`) |
| **Unit, Integration & Cross-Service E2E Suites** | `14` | **`14`** | `0` | `0` | `gateway`, `shared-messaging`, all `8` service suites, `e2eMilestone3`, `e2eMilestone4`, `e2eRemainingServices`, `mobile/labThresholdPricing` |
| **Read-Only Shadow Parity Operations** | `22` | **`21`** (`EXACT`) | `0` | `1` *(Legacy side-effect)* | `21/22` exact parity; `GET /api/v1/settlements/my-earnings` returned PG `200` cleanly while Legacy `500` tripped our intentional Read-Only Mongoose write blocker (`save()` inside Legacy `GET`) |
| **Cross-Platform Client Endpoint Matrix** | `70` | **`70`** | `0` | `0` | `CustomerWeb (14/14)`, `ProviderWeb (13/13)`, `AdminPortal (9/9)`, `Mobile-Android (17/17)`, `Mobile-iOS (17/17)` + Mobile Android/iOS Socket.IO & ₹350 boundary checks |
| **Security & Infrastructure Controls** | `11` | **`11`** | `0` | `0` | `401`, RBAC `403`, external internal-route block `403`, webhook block `403`, CORS deny, RustFS private `403`, PG cross-DB least privilege, RabbitMQ DLQ (`18` queues), Socket.IO WS upgrade |
| **Production Traffic Switch / Full Compose Cutover** | `1` | `0` | `0` | **`1` *(Gated)* | Intentionally held per Phase 3 rules pending separate cutover approval |

---

## 2. Services, Builds & Integration Suites Verified (`14/14` Test Suites + `15/15` Builds)

### 2.1 Application, Bundler & Docker Image Builds

| Component | Command / Target | Outcome | Evidence |
|---|---|---|---|
| **Customer & Provider Web** | `npm --prefix d:\Healthcare\frontend run build` | **PASS** | `tsc -b && vite build` (`1678 modules`, `11.91s`) |
| **Admin Dashboard** | `npm --prefix d:\Healthcare\admin run build` | **PASS** | `tsc -b && vite build` (`1591 modules`, `7.97s`) |
| **Legacy Backend** | `npm --prefix d:\Healthcare\backend run build` | **PASS** | `tsc` clean (`exit 0`) |
| **Mobile TypeScript** | `mobile\node_modules\.bin\tsc.cmd -p mobile\tsconfig.json --noEmit` | **PASS** | Clean exit `0` across Android/iOS React Native codebase |
| **Mobile Android Bundle** | `npx expo export:embed --platform android --entry-file index.ts --dev false` | **PASS** | `Android Bundled 33517ms index.ts (1133 modules)` |
| **Mobile iOS Bundle** | `npx expo export:embed --platform ios --entry-file index.ts --dev false` | **PASS** | `iOS Bundled 31231ms index.ts (1136 modules)` |
| **Shared Messaging & API Gateway** | `shared-messaging` + `gateway` `npm run build` | **PASS** | `tsc` clean (`exit 0`) |
| **All 8 Microservices** | `prisma generate && tsc` across all 8 `services/*` | **PASS (`8/8`)** | Clean compilation (`task-13036`) |
| **Docker Config & Rebuilt Images** | `docker compose config -q` + `docker compose build catalog-pricing-service compliance-support-service` | **PASS** | Patched images rebuilt cleanly (`30s`, `task-13194`) |

### 2.2 Domain Service, Messaging & Gateway E2E Suites

| Suite | Outcome | Key Business & Integration Behaviors Verified |
|---|---|---|
| `packages/shared-messaging` (`test`) | **PASS** | Transactional PostgreSQL Outbox (`FOR UPDATE SKIP LOCKED`), live RabbitMQ exponential backoff retries (`500->1000->2000->15000ms`), Redis idempotency suppression, `vitlojas.dlx` DLQ routing |
| `services/identity-service` (`test`) | **PASS** | Bcrypt (`>=12`), Customer/Provider/Lab OTP registration + atomic IDs + Outbox, refresh rotation, replay rejection, `logout-all` `tokenVersion` revocation, Admin 5-failure lockout, Redis outage degradation, `/deactivate-account`, `410` password retirement |
| `services/directory-service` (`test`) | **PASS** | Haversine provider/lab discovery, availability toggle, slot generation, identity Outbox ingestion, team photo rules, `LAB_EMPLOYEE` immutability (`403`), Admin block enforcement |
| `services/catalog-pricing-service` (`test`) | **PASS** | 5 Admin commission options, exact `₹350` charged vs `₹351` FREE boundary, dynamic `GlobalPricingRule`, `PricingAuditLog`, Outbox, coupon per-customer limits, 24-hex MongoId + Physiotherapy `₹450/₹50/₹400` parity |
| `services/booking-dispatch-service` (`test`) | **PASS** | Diagnostic Cart `₹350` threshold + `409` single-lab guard, concurrent accept `409` lock, contact visibility (`ACCEPTED` only), live tracking, 4-digit Start OTP + single-OTP completion, arrival-locked cancellation, `CLINIC` manual booking RBAC |
| `services/payment-ledger-service` (`test`) | **PASS** | Post-service payment gate, Razorpay HMAC + webhook idempotency, refund & duplicate block, `payment.paidAt + 24h` cash deadline, `/cash-payment`, overdue sweeper restrictions, `GET /refunds`, `POST /refunds/:id/retry` |
| `services/media-document-service` (`test`) | **PASS** | Magic-byte / polyglot rejection, RustFS health, `403` anonymous bucket block, presigned URL GET/stream, IDOR `403`, report replacement (`SUPERSEDED` revision), `MediaAccessAuditLog`, `/admin/verify-document/:docId` |
| `services/notification-realtime-service` (`test`) | **PASS** | Device tokens, Socket.IO real-time push, RabbitMQ consumer -> DB + Socket.IO + BullMQ dispatch, unread count & read-all, idempotent Admin broadcasts, live DLQ topology |
| `services/compliance-support-service` (`test`) | **PASS** | Strict Patient/Provider/Lab policy isolation, versioning, read-only `GET /policies` guard on migrated data, deterministic chatbot per-user isolation, booking-verified complaints (incl. Provider vs Patient), Admin resolution |
| `gateway` unit (`test`) | **PASS** | Zod validation errors + `requestId`, CORS, `/api/health`, `/internal/*` `403`, `/webhooks/auth-events` `403`, revoked JWT `401`, Redis rate limit `429` & in-memory fallback |
| `gateway` Milestone 3 (`test:e2e`) | **PASS** | Gateway -> Identity -> Outbox -> RabbitMQ -> Media multipart upload + RustFS presigned GET + IDOR `403` + Redis outage fallback |
| `gateway` Milestone 4 (`test:e2e:m4`) | **PASS** | Gateway -> Catalog (`₹350`) -> Outbox/RabbitMQ -> Directory sync + Lab Owner -> `LAB_EMPLOYEE` OTP login -> Centre pricing override (`>₹350` FREE) |
| `gateway` Full Cross-Service (`test:e2e:remaining`) | **PASS** | Gateway + all 8 services + Socket.IO push + multi-test cart `₹350` + Razorpay HMAC + `payment.paidAt + 24h` restriction + review rating Outbox + compliance + multi-client compatibility endpoints |
| `mobile` (`tests/labThresholdPricing.test.ts`) | **PASS** | Mobile `₹300`, exact `₹350` (`charged`), `₹351` (`FREE`), global `₹30` rule parity |

---

## 3. Read-Only Shadow Verification Results (`Legacy MongoDB` vs `PG Microservices`)

Executed via `shadow_verify.ts` with a **global Mongoose pre-hook blocking any MongoDB write** (`READ_ONLY_SHADOW_WRITE_BLOCKED`), comparing equivalent read-only operations against clean migrated PostgreSQL (`post-phase-e2-verified\20261217-225202`):

| # | Operation | Role | Endpoint | Legacy Status | PG/GW Status | Legacy (ms) | PG/GW (ms) | Parity | Notes |
|---:|---|---|---|---:|---:|---:|---:|---|---|
| 0 | Gateway Health | `PUBLIC` | `GET /api/v1/health` | `200` | `200` | `38.5` | `67.2` | **EXACT** | `legacy=ok, gw=ok, redis=connected` |
| 1 | Service Categories | `PUBLIC` | `GET /api/v1/services/categories` | `200` | `200` | `389.9` | `116.6` | **EXACT** | `4` vs `4` categories |
| 2 | Services Catalog | `PUBLIC` | `GET /api/v1/services` | `200` | `200` | `164.7` | `64.4` | **EXACT** | `165` vs `165` active services |
| 3 | Global Pricing Rule | `ADMIN` | `GET /api/v1/pricing/global` | `200` | `200` | `47.3` | `20.8` | **EXACT** | `threshold: 350 vs 350`, `visit: 30 vs 30` |
| 4 | Pricing Preview (24-hex MongoId) | `PUBLIC` | `POST /api/v1/pricing/preview` | `200` | `200` | `107.8` | `68.3` | **EXACT** | `legacy=200 (450)`, `gw=200 (450)` *(after fix)* |
| 5 | Pricing Preview (UUIDv5) | `PUBLIC` | `POST /api/v1/pricing/preview` | `200` | `200` | `75.5` | `15.6` | **EXACT** | `finalPayable = 450 vs 450`, `visit = 0 vs 0` |
| 6 | Provider Discovery | `PUBLIC` | `GET /api/v1/providers` | `200` | `200` | `70.5` | `129.0` | **EXACT** | `2` vs `2` verified providers |
| 7 | Lab Discovery | `PUBLIC` | `GET /api/v1/labs` | `200` | `200` | `182.7` | `28.4` | **EXACT** | `4` vs `4` verified labs |
| 8 | Patient Policies | `CUSTOMER` | `GET /api/v1/policies/patient` | `200` | `200` | `62.8` | `41.4` | **EXACT** | `13` vs `13` *(after read-only seed fix)* |
| 9 | Provider Policies | `PROVIDER` | `GET /api/v1/policies/provider` | `200` | `200` | `68.3` | `14.5` | **EXACT** | `17` vs `17` *(after read-only seed fix)* |
| 10 | Lab Policies | `LAB` | `GET /api/v1/policies/lab` | `200` | `200` | `103.2` | `21.6` | **EXACT** | `17` vs `17` *(after read-only seed fix)* |
| 11 | Identity `/auth/me` | `CUSTOMER` | `GET /api/v1/auth/me` | `200` | `200` | `100.1` | `89.0` | **EXACT** | `carePulseId = CP-CUS-000001` parity |
| 12 | Customer Bookings | `CUSTOMER` | `GET /api/v1/bookings` | `200` | `200` | `89.9` | `86.6` | **EXACT** | `1` vs `1` booking |
| 13 | Provider Pending Count | `PROVIDER` | `GET /api/v1/provider/pending-count` | `200` | `200` | `71.8` | `32.3` | **EXACT** | `count = 0 vs 0` |
| 14 | Provider Earnings & Settlements | `PROVIDER` | `GET /api/v1/settlements/my-earnings` | `500` *(RO block)* | `200` | `101.7` | `105.9` | **DIFF** | Legacy `GET` triggers `calculateProviderSettlementStatus` -> `.save()` on Mongo (blocked cleanly by RO guard); PG service succeeded `200` read-only (`count=0`) |
| 15 | Lab Owner Profile & Employees | `LAB` | `GET /api/v1/owner/employees` | `200` | `200` | `100.5` | `22.6` | **EXACT** | `count=1 vs 1`, `employeeId=VIT-LAB-0001` parity |
| 16 | Lab Employee Profile | `LAB_EMPLOYEE` | `GET /api/v1/employee/profile` | `200` | `200` | `87.8` | `16.9` | **EXACT** | `employeeId=VIT-LAB-0001` parity |
| 17 | Notifications List & Unread | `CUSTOMER` | `GET /api/v1/notifications` | `200` | `200` | `84.1` | `99.2` | **EXACT** | `count=0 vs 0`, `unread=0 vs 0` |
| 18 | Support Chat Sessions | `CUSTOMER` | `GET /api/v1/support/chat/sessions` | `200` | `200` | `40.2` | `16.7` | **EXACT** | `sessions=0 vs 0` |
| 19 | Customer Complaints | `CUSTOMER` | `GET /api/v1/support/complaints` | `200` | `200` | `57.2` | `26.9` | **EXACT** | `complaints=0 vs 0` |
| 20 | Admin Refunds History | `ADMIN` | `GET /api/v1/refunds` | `200` | `200` | `53.8` | `23.2` | **EXACT** | `refunds=0 vs 0` |
| 21 | Admin Complaints Queue | `ADMIN` | `GET /api/v1/support/admin/complaints` | `200` | `200` | `75.2` | `22.0` | **EXACT** | `adminComplaints = 6 vs 6` |

- **Post-Shadow Data & Financial Parity (`npm --prefix d:\Healthcare\infra\migrations run reconcile`):** **`[RECONCILIATION PASSED]`** (`0` count mismatches across all 32 SQL tables + `authotps`, `id_counters = 6` aligned, `policies = 48/48`, `₹0.00` financial variance, `Orphan refunds = 0`).

---

## 4. Cross-Platform Compatibility Results (`Web`, `Admin`, `Android`, `iOS`)

Executed via `cross_platform_verify.ts` + platform builds against live Gateway + all 8 microservices:

| Platform / Client | Live Endpoints Tested | Build / Bundle Verification | Latency (Avg / Max) | Result |
|---|---:|---|---:|---|
| **Customer Website (`frontend`)** | `14 / 14` (`Origin: http://localhost:5173`) | `tsc -b && vite build` (`1678 modules`) | `32.5 ms` / `56.6 ms` | **PASS** |
| **Provider & Lab Website (`frontend`)** | `13 / 13` (`Origin: http://localhost:5173`) | `tsc -b && vite build` (`1678 modules`) | `23.8 ms` / `77.7 ms` | **PASS** |
| **Admin Dashboard (`admin`)** | `9 / 9` (`Origin: http://localhost:5174`) | `tsc -b && vite build` (`1591 modules`) | `16.8 ms` / `24.1 ms` | **PASS** |
| **Mobile App — Android** | `17 / 17` (`VitlojasMobile/1.0 (Android)`) + Socket.IO `polling/websocket` + `calculateMobileLabPricing` (`₹350/₹351`) | `tsc --noEmit` + Metro Android bundle (`1133 modules`) | `19.3 ms` / `34.0 ms` | **PASS** |
| **Mobile App — iOS** | `17 / 17` (`VitlojasMobile/1.0 (iOS)`) + Socket.IO `polling/websocket` + `calculateMobileLabPricing` (`₹350/₹351`) | `tsc --noEmit` + Metro iOS bundle (`1136 modules`) | `17.7 ms` / `27.2 ms` | **PASS** |

*Total live Gateway client contract assertions: **`70 / 70` PASSED**.*

---

## 5. Security & Infrastructure Controls Verified (`11/11` Live Gateway Probes + Service Checks)

| Security / Reliability Check | Observed Result |
|---|---|
| Unauthenticated protected endpoint (`/api/v1/bookings`) | **PASS (`401 UNAUTHORIZED`)** |
| Cross-role RBAC (`CUSTOMER` on `/api/v1/pricing/global` & `/api/v1/owner/employees`) | **PASS (`403 FORBIDDEN`)** |
| Internal service-to-service endpoints blocked externally (`/api/v1/auth/internal/introspect`, `/webhooks/auth-events`) | **PASS (`403 FORBIDDEN`)** |
| Disallowed CORS origin (`https://malicious-site.example`) | **PASS (`403`, no `Access-Control-Allow-Origin`)** |
| RustFS private bucket direct anonymous HTTP GET (`http://127.0.0.1:9000/vitlojas-documents/...`) | **PASS (`403 Forbidden`)** |
| PostgreSQL least-privilege cross-database isolation (`svc_identity` -> `db_booking`) | **PASS (`permission denied for database "db_booking"`)** |
| RabbitMQ topology & DLQ verification (`http://127.0.0.1:15672/api/queues/%2F`) | **PASS (`18` queues active, `dlq.*` bound to `vitlojas.dlx`)** |
| Gateway WebSocket / Socket.IO authenticated upgrade handshake | **PASS (`Connected via Gateway Socket.IO upgrade`)** |
| `4/4` Docker infrastructure containers + `5` named Docker volumes intact | **PASS (`Up 30 hours (healthy)`, all volumes untouched)** |

---

## 6. Integration Defects Discovered & Fixed During Phase 3

| Defect Found | Root Cause | Fix Applied & Verification |
|---|---|---|
| **1. `restore-all.ps1` stripped `svc_*` permissions on DR restore** | `pg_restore --clean --no-owner --no-acl` as `vitlojas_postgres_admin` recreated objects owned by the admin user instead of `svc_*`, causing `permission denied` errors after restore. | Updated [restore-all.ps1](file:///d:/Healthcare/infra/postgres/restore-all.ps1) to restore table, sequence, schema, and enum type ownership/grants back to each `svc_<domain>` role post-restore. Verified cleanly via full 8-DB restore + `[RECONCILIATION PASSED]`. |
| **2. `catalog-pricing-service` 24-hex lookup crash & double-discount parity mismatch (`450 -> 337`)** | `pricingEngine.ts` queried `{ OR: [{ id }, { legacyMongoId }] }` directly against `@db.Uuid`, crashing on 24-hex IDs, and treated schema-default `discountPercent` / `commissionType` as an explicit `SERVICE_OVERRIDE` even when `commissionValue == null`. | Added `UUID_REGEX` guard + explicit financial override check in [pricingEngine.ts](file:///d:/Healthcare/services/catalog-pricing-service/src/services/pricingEngine.ts) and [couponController.ts](file:///d:/Healthcare/services/catalog-pricing-service/src/controllers/couponController.ts). Added regression tests in [catalogPricingService.test.ts](file:///d:/Healthcare/services/catalog-pricing-service/tests/catalogPricingService.test.ts); shadow parity confirmed (`450 === 450`); Docker image rebuilt. |
| **3. `compliance-support-service` auto-seeded 5 stub policies on `GET`** | `ensureDefaultPolicies()` created 5 mismatched default slugs (`customer-cancellation-policy`, etc.) on `GET /api/v1/policies*` even when `48` canonical migrated policies existed (`48 -> 53`). | Added `if ((await prisma.policy.count()) > 0) return;` guard in [policySeedService.ts](file:///d:/Healthcare/services/compliance-support-service/src/services/policySeedService.ts) and regression assertion in [complianceSupportService.test.ts](file:///d:/Healthcare/services/compliance-support-service/tests/complianceSupportService.test.ts). Shadow parity confirmed (`13/13`, `17/17`, `17/17`, total `48 === 48`); Docker image rebuilt. |

---

## 7. Remaining Observations & Blockers Before Cutover

1. **Legacy Monolith `GET /api/v1/settlements/my-earnings` Side-Effect (`DIFF` Row #14):** Legacy `settlementController.ts` triggers a Mongo `.save()` on read (`calculateProviderSettlementStatus`), blocked by our shadow read-only guard. Microservices handle `GET /api/v1/settlements/my-earnings` purely read-only (`200`), and Legacy stays frozen until cutover.
2. **Full Container Stack Boot & Traffic Cutover (`BLOCKED` pending approval):** Nginx + all `8` microservice containers + API Gateway container orchestration (`docker compose up -d`) and production traffic routing / DNS cutover have intentionally **not** been executed. MongoDB Atlas remains the live production source of truth.

**STOPPING FOR EXPLICIT CUTOVER APPROVAL:** Phase 3 Microservices Integration & Shadow Verification is complete and verified.

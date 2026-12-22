# VITLOJAS – Phase 2 Migration Readiness Audit Report (Read-Only)

**Audit Date:** 2026-12-17  
**Repository:** `D:\Healthcare`  
**Mode:** Strictly Read-Only Inspection (No code modified, no ETL executed, MongoDB untouched, Docker volumes untouched, no traffic switch)  
**Target Report Path:** `D:\Healthcare\vitlojas-phase2-migration-readiness-audit.md`

---

## Executive Readiness Summary

| Audit Area | Status | Key Verdict |
|---|---|---|
| 1. Lab Cart ₹350 Threshold (`<= ₹350` charged, `> ₹350` FREE) | **FAIL** | `catalog-pricing-service` & `CartPage.tsx` enforce strict `> 350`, but `BookingWizardPage.tsx`, `LabsPage.tsx`, `compliance-support-service` text, and `bookingDispatchService.test.ts` mock use `>= 350` and omit exact-`₹350` cart/E2E coverage. |
| 2. Cash Settlement 24h Deadline (`payment.paidAt` vs `booking.completed`) | **FAIL** | Legacy derives deadline from `payment.paidAt + 24h`; `payment-ledger-service` derives it from `booking.completed` (`now + 24h`) without reading `payment.paidAt` or exposing `recordCashPayment` (`Payment.paidAt`), and lacks a scheduled 24h expiry notifier/sync worker. |
| 3. All 33 MongoDB Collection Mappings | **PASS (Inventory) / FAIL (ETL Code)** | `schemaMapping.ts` maps all **33/33** Mongoose models across 8 Postgres DBs + Redis, but `runFullMigration.ts` only implements **Wave 1 subset** (4 collections); 29 collections lack ETL code. |
| 4. PostgreSQL Schemas, Isolation & Relationships | **PASS** | All 8 `db_*` databases & `svc_*` roles exist in `vitlojas-postgres`; all 8 Prisma schemas validate (`8/8`); target ETL tables are clean/unpopulated (`users=0`, `bookings=0`, `payments=0`, `documents=0`). |
| 5. Financial Reconciliation | **FAIL / BLOCKED** | `reconcileDatabases.ts` checks **row counts only** between Mongo and Postgres and aggregates financials from **MongoDB only** — it lacks PostgreSQL `SUM()` parity queries across `db_booking` & `db_payment`. |
| 6. RustFS Document Migration Readiness | **PASS (Infra & Scanner) / BLOCKED (Execution)** | `vitlojas-rustfs` private versioned buckets (`vitlojas-documents`, `vitlojas-reports`) ready; `migrateUploadsToS3.ts` audits **57 documents + 8 reports** (`65/65` valid magic bytes + SHA-256) with checksum idempotency; Wave 2/3 metadata ETL not yet written. |
| 7. Backup & Rollback Readiness | **PASS (Scripts) / BLOCKED (Pre-ETL Snapshot)** | `backup-all.ps1` / `restore-all.ps1` / `test-backup-restore.ps1` verified `8/8` DB dumps + SHA-256 manifest + protected-DB overwrite guard; `D:\Healthcare\backups\postgres` currently holds no retained pre-ETL snapshot archive yet. |
| 8. ETL Idempotency & Duplicate Prevention | **PASS (Design & Wave 1) / BLOCKED (Waves 2–3)** | Deterministic UUIDv5, `resolveCanonicalLabIds`, `ON CONFLICT (legacy_mongo_id)`, `GREATEST(seq)`, and SHA-256 S3 checks verified for implemented Wave 1/upload code; Waves 2 & 3 ETL unimplemented. |
| 9. Website, Admin, Android & iOS Compatibility | **FAIL** | All 4 codebases compile (`backend`, `frontend`, `admin`, `mobile`), **but** critical HTTP verb/route path mismatches exist between existing Web/Admin/Mobile clients and the new microservices (`booking`, `cart`, `payment`, `settlement`, `owner`, `policy`, `support`, `/socket.io`, `/api/health`). |

**OVERALL MILESTONE 5 ETL & CUTOVER READINESS:** **BLOCKED** — Do **NOT** start staging ETL or traffic cutover until the **FAIL** items in Sections 1, 2, 5, and 9 and missing Wave 1–3 ETL code in Section 3 are remediated.

---

## 1. Business-Rule Mismatch #1: Lab Cart ₹350 Visiting-Charge Threshold

**Required Rule:** Visiting charge applies when subtotal is **`<= ₹350`**; visiting charge is FREE only when subtotal is **`> ₹350`**.

| Component | Status | Actual Code Evidence |
|---|---|---|
| Legacy Backend (`backend/src/services/pricingEngine.ts`, `backend/src/controllers/bookingController.ts`, `GlobalPricingRule.ts`) | **PASS** | `pricingEngine.ts:249,261` and `bookingController.ts:304,306`: `if (customerPrice > threshold)` -> `visitingCharges = 0`, else charge applies. |
| Microservice Pricing Engine (`services/catalog-pricing-service/src/services/pricingEngine.ts`) | **PASS** | Single-test (`line 255`: `else if (customerPrice > centreVisitingThreshold)`) and multi-test (`line 356`: `if (totalCustomerSubtotal > centreVisitingThreshold \|\| allTestsFree)`) both waive strictly on `> 350` and charge on `<= 350` (`line 393`: `Subtotal <= ₹${centreVisitingThreshold}`). |
| Catalog Service Test (`services/catalog-pricing-service/tests/catalogPricingService.test.ts`) | **PASS** | Lines `154–183` explicitly verify exact **`₹350`** (`200 + 150`) -> `visitingCharges: 30`, `visitingChargeWaived: false`, `finalPayableAmount: 380` vs **`₹351`** (`200 + 151`) -> `visitingCharges: 0`, `visitingChargeWaived: true`. |
| Website Cart (`frontend/src/pages/CartPage.tsx`) | **PASS** | Line `150`: `const isFreeVisit = subtotal > 350;`; lines `205,211`: `"Order > ₹350"`. |
| Website Booking Wizard (`frontend/src/pages/BookingWizardPage.tsx`) | **FAIL** | Line `458`: `const isFree = subtotal >= labThreshold;` and lines `820, 824, 1043, 1484`: `testsSubtotal >= 350` — displays and computes ₹0 visiting charge at exact `₹350`. |
| Website Labs Directory (`frontend/src/pages/LabsPage.tsx`) | **FAIL** | Line `348`: `const isCartFreeVisit = cartSubtotal >= 350;` — treats exact `₹350` cart subtotal as free visit in UI preview. |
| Compliance Policy & Chatbot (`services/compliance-support-service/`) | **FAIL** | `policySeedService.ts:80` (`"Free home collection on orders ₹350 and above; ₹75 below ₹350."`) and `supportController.ts:68,100` (`"₹350 or above"`, `"≥ ₹350"`) contradict strict `> ₹350`. |
| Booking & E2E Tests (`bookingDispatchService.test.ts`, `e2eMilestone4.test.ts`, `e2eRemainingServices.test.ts`) | **FAIL** | `bookingDispatchService.test.ts` internal mock uses `subtotal >= 350 ? 0 : 75`; cart/checkout tests across `bookingDispatchService.test.ts`, `e2eMilestone4.test.ts`, and `e2eRemainingServices.test.ts` tested `₹200` and `₹400` (`₹360` override) but **did not verify exact `subtotal === 350`** end-to-end. |

---

## 2. Business-Rule Mismatch #2: Cash Settlement 24-Hour Deadline (`payment.paidAt` vs `booking.completed`)

**Required Rule:** Cash settlement 24-hour deadline is calculated from **`payment.paidAt`** (`cashRecordedAt = payment.paidAt || now; paymentDeadline = cashRecordedAt + 24h`).

| Component | Status | Actual Code Evidence |
|---|---|---|
| Legacy Payment & Settlement (`backend/src/controllers/paymentController.ts`, `backend/src/controllers/settlementController.ts`) | **PASS** | `paymentController.ts:437,456,476` sets `payment.paidAt = new Date()` & `booking.paidAt = new Date()` when recording cash (`POST /api/v1/payments/cash` / `cash-payment`) and invokes `createEarningLedgerRecord(...)`. `settlementController.ts:53-54` sets `const cashRecordedAt = (payment && payment.paidAt) ? new Date(payment.paidAt) : now;` and `paymentDeadline = isCash ? new Date(cashRecordedAt.getTime() + 24 * 60 * 60 * 1000) : undefined;`. |
| Microservice Settlement Recording (`services/payment-ledger-service/src/services/cashSettlementService.ts` & `paymentEventConsumer.ts`) | **FAIL** | `paymentEventConsumer.ts:60-76` triggers settlement creation solely on **`booking.completed`** (`completeBooking`) and calls `recordCompletedBookingSettlement(...)`. `cashSettlementService.ts:117-139` uses `const now = new Date();` -> `cashRecordedAt: now`, `paymentDeadline: now + 24h`, **ignoring `payment.paidAt`** and never looking up `prisma.payment.paidAt`. |
| Missing `Payment.paidAt` Creation on Cash Flow (`payment-ledger-service` & `booking-dispatch-service`) | **FAIL** | `payment-ledger-service/src/routes/paymentRoutes.ts` lacks a cash payment recording endpoint (`POST /payments/cash` / `POST /payments/cash-payment`), so a `CASH` booking completed via `booking-dispatch-service` does not create a `Payment` row with `paidAt` (`completeBooking` does not set `booking.paidAt` nor emit `paidAt` in `booking.completed`). |
| Automated 24h Expiry Sync (`payment-ledger-service` -> `directory-service`) | **FAIL** | Legacy `backend/src/services/cashSettlementService.ts:310-395` ran periodic sweeps (`CASH_SETTLEMENT_RESTRICTED` / Socket.IO push). Microservice `payment-ledger-service` computes overdue restriction dynamically inside `calculateProviderSettlementStatus`, emitting `settlement.cash.status_changed` only upon Admin `/verify` — so `ProviderProfile.isCashSettlementOverdue` in `db_directory` stays `false` when the 24h timer expires unless updated by a scheduled sweep (though `booking-dispatch-service` `acceptBooking` blocks live via synchronous `/settlements/internal/restriction/:providerUserId`). |

---

## 3. MongoDB 33-Collection Mapping & ETL Script Audit

| Check | Status | Evidence |
|---|---|---|
| Complete 33-Model Coverage (`backend/src/models/*.ts` vs `infra/migrations/src/lib/schemaMapping.ts`) | **PASS** | `backend/src/models/` contains exactly **33** `.ts` files (`AdminBroadcast`..`User`). `COLLECTION_MIGRATION_INVENTORY` in `schemaMapping.ts` maps all **33/33** collections (`32` -> 8 PostgreSQL DBs + `authotps` -> Redis), verified `33/33` by `infra/migrations/tests/migrationFoundation.test.ts`. |
| ETL Wave Execution Implementation (`infra/migrations/src/runFullMigration.ts`) | **FAIL / BLOCKED** | `runFullMigration.ts` (`lines 136-262`) implements **Wave 1 subset only**: `servicecategories`, `users`, `counters`, and `policies` (plus read-only `buildMongoDryRunAudit`). The remaining **29 collections** (`services`, `globalpricingrules`, `categorypricingconfigs`, `pricingauditlogs`, `coupons`, `cancellationpolicies`, Wave 2 profiles/teams/employees/documents/invites/auditlogs, and Wave 3 bookings/items/history/tracking/carts/payments/refunds/settlements/reviews/complaints/chats/notifications/device_tokens/policy_acceptances) have **no ETL insertion implementation yet**. |

---

## 4. PostgreSQL Schema, Isolation & Database Readiness Audit

| Check | Status | Evidence |
|---|---|---|
| 8 Logical Databases & Service Roles Live (`vitlojas-postgres`) | **PASS** | `psql` confirms `db_booking`, `db_catalog`, `db_compliance`, `db_directory`, `db_identity`, `db_media`, `db_notification`, `db_payment` all exist; healthy container `vitlojas-postgres` (`Up 23 hours (healthy)`). |
| Prisma Schema Validation & Applied Migrations | **PASS** | `validateAllSchemas.ts` passed **8/8** services (`task-11721`); service test runs & `docker compose build` confirm migrations applied cleanly (`identity`, `directory`, `catalog`, `booking`, `payment` incl. `PaymentAuditLog`, `media`, `notification` incl. `OutboxEvent`, `compliance` incl. `ComplianceAuditLog` + `OutboxEvent`). |
| Cross-Service Isolation | **PASS** | Zero cross-database SQL queries or joins in any microservice; internal lookups use secret-signed HTTP (`/internal/*`) and RabbitMQ (`vitlojas.events`). |
| Pre-ETL Target Database Cleanliness | **PASS (with note)** | Read-only `psql` check: `db_identity.users=0`, `db_booking.bookings=0`, `db_payment.payments=0`, `db_media.documents=0`. `db_compliance.policies=5` (default seed records created during `complianceSupportService.test.ts`; ETL uses `ON CONFLICT (legacy_mongo_id)` cleanly). |

---

## 5. Financial Reconciliation Audit

| Check | Status | Evidence |
|---|---|---|
| MongoDB Baseline Financial Aggregations (`infra/migrations/src/reconcileDatabases.ts`) | **PASS (Mongo Side)** | `reconcileDatabases.ts:82-95` aggregates `bookings.pricing.totalAmount`, `payments.amount`, `refunds.amount`, `settlements.netEarning`, `settlements.platformPayableAmount` and `runFullMigration.ts:76-88` checks `bookingsMissingCustomer` & mixed `labId` anomalies. |
| PostgreSQL vs MongoDB Financial Parity (`db_booking` & `db_payment`) | **FAIL / BLOCKED** | `reconcileDatabases.ts:70-75` compares **only `SELECT COUNT(*)`** across Postgres tables and **never executes `SUM()` queries** on `db_booking.bookings` or `db_payment.{payments, refunds, settlements}` (missing parity checks for `total_amount`, `platform_commission`, `provider_amount`, `refund.amount`, `net_earning`, `platform_payable_amount`). Financial reconciliation cannot pass until both Wave 2/3 ETL and PG-vs-Mongo `SUM()` checks are implemented and executed. |

---

## 6. RustFS Document Migration Readiness Audit

| Check | Status | Evidence |
|---|---|---|
| RustFS Container & Private Buckets (`vitlojas-rustfs`) | **PASS** | `vitlojas-rustfs` container healthy; `init-buckets.mjs` initialized `vitlojas-documents` & `vitlojas-reports` with public access blocked, private ACL, and versioning enabled (`403` anonymous HTTP read, `200` presigned GET verified in `vitlojas-phase2-milestone2-implementation-report.md`). |
| Local Upload Binary Audit (`backend/uploads/`) | **PASS** | `migrationFoundation.test.ts` (`task-11721`) scanned **57 documents** (`backend/uploads/documents`) and **8 medical reports** (`backend/uploads/reports`): **65/65** passed binary magic-byte header validation and SHA-256 hashing. |
| Live Upload Migration Execution & Metadata ETL | **BLOCKED** | `migrateUploadsToS3.ts` implements SHA-256 idempotency (`HeadObjectCommand` metadata check), but live upload sync (`--dry-run` omitted) and `db_media.{documents, diagnostic_reports}` Wave 2/3 metadata ETL have not yet been executed (awaiting Milestone 5 approval & Wave 2/3 ETL completion). |

---

## 7. Backup & Rollback Readiness Audit

| Check | Status | Evidence |
|---|---|---|
| PostgreSQL Backup & Restore Automation (`infra/postgres/`) | **PASS** | `backup-all.ps1` / `.sh` dumps all 8 DBs with `pg_dump -Fc` + SHA-256 `manifest.sha256`; `restore-all.ps1` enforces SHA-256 verification and refuses overwriting protected DBs without `-ConfirmFullRestore`; `test-backup-restore.ps1` passed isolated restore verification (`rows=2, sum=770.50`) in Milestone 2. |
| Retained Pre-ETL Snapshot in `D:\Healthcare\backups\postgres` | **BLOCKED** | `D:\Healthcare\backups\postgres` exists but is currently **empty** (temp verify archive deleted after `test-backup-restore.ps1`). Must run `backup-all.ps1` immediately prior to Milestone 5 ETL, plus capture a read-only MongoDB baseline/backup before cutover. |
| Legacy Monolith Rollback Capability | **PASS** | Legacy `backend/`, MongoDB Atlas, `backend/uploads/`, and `docker-compose.legacy.yml` remain 100% untouched. |

---

## 8. ETL Idempotency & Duplicate Prevention Audit

| Check | Status | Evidence |
|---|---|---|
| Deterministic Keys & Constraints | **PASS** | `idMapper.ts` generates deterministic collection-scoped UUIDv5 from Mongo 24-hex ObjectIds; `resolveCanonicalLabIds` prevents mixed `LabProfile._id` vs `User._id` duplicates; `migrateUploadsToS3.ts` skips unchanged SHA-256 objects; Prisma schemas enforce unique constraints (`legacyMongoId`, `settlements.bookingId`, `reviews.bookingId`, `idempotencyKey`, `OutboxEvent`, `RedisIdempotencyStore`). |
| Complete Wave 1–3 Idempotent Loaders | **FAIL / BLOCKED** | Only `servicecategories`, `users`, `counters`, and `policies` have `ON CONFLICT` loaders in `runFullMigration.ts`; remaining 29 collections must implement idempotent `ON CONFLICT` + dependency ordering (`parentBookingId` before child bookings, two-pass self-refs) before Milestone 5 ETL. |

---

## 9. Website, Admin, Android & iOS Client Compatibility Audit

| Layer | Status | Evidence & Exact Incompatibilities |
|---|---|---|
| Application Builds (`backend`, `frontend`, `admin`, `mobile`) | **PASS** | `backend` (`tsc`), `frontend` (`tsc -b && vite build`), `admin` (`tsc -b && vite build`), and `mobile` (`tsc -p tsconfig.json --noEmit`) compile cleanly. |
| Nginx Reverse Proxy (`infra/nginx/nginx.conf`) | **PASS** | Proxies `/api/` -> `api-gateway:5000` and `/socket.io/` WebSocket upgrades -> `api-gateway:5000`. |
| **API Gateway WS & Mobile Health (`gateway/src/app.ts`)** | **FAIL** | 1) `mobile/src/api/client.ts:146` probes `${rootUrl}/api/health`, while Gateway only serves `/api/v1/health` (and Nginx serves `/health`).<br>2) `gateway/src/app.ts` has no `/socket.io/` WebSocket proxy route to `notification-realtime-service` (Nginx forwards `/socket.io/` to `api-gateway`, which would return `404 NOT_FOUND`).<br>3) `gateway/src/app.ts:150` limits `/api/v1/cart` to `CUSTOMER`, blocking `PROVIDER`/`LAB` self-service diagnostic checkout. |
| **Booking HTTP Verbs & Cart Routes (`booking-dispatch-service`)** | **FAIL** | 1) Website (`BookingDetailsPage`, `ProviderDashboard`, `ProviderBookingsPage`, `ClinicBookingsPage`, `LabBookingsPage`, `MyBookingsPage`) & Mobile (`ProviderDashboardScreen`, `ProviderPendingBookingsScreen`, `BookingDetailScreen`, `useLiveLocationTracking`) send **`PATCH /bookings/:id/(accept\|reject\|arrived\|start\|complete\|cancel\|reschedule)`** and **`POST /bookings/:id/location`**, whereas `booking-dispatch-service/src/routes/bookingRoutes.ts` only mounts **`POST`** for lifecycle transitions and **`PATCH`** for `/:id/location`.<br>2) Website (`CartPage`, `LabsPage`) & Mobile (`CartScreen`) call `POST /cart/items`, `DELETE /cart/items/:serviceId`, `DELETE /cart` vs microservice paths `/cart/add`, `/cart/item/:serviceId`, `/cart/clear`. |
| **Payment & Settlement Routes (`payment-ledger-service`, `directory-service`)** | **FAIL** | 1) Mobile `BookingDetailScreen:158,207` calls `POST /payments/create-order` & `POST /payments/cash-payment`; Admin `AdminPaymentLedgerPage:13,30` calls `GET /payments` & `PATCH /payments/manual/:bookingId` (microservice uses `/payments/initiate`, no `/cash-payment`, no `/payments` list, no `/payments/manual/:id`).<br>2) Website (`ProviderDashboard`, `ProviderEarningsPage`) & Mobile call `/settlements/cash-payables`, `/settlements/my-earnings`, `/settlements/pay-platform-fee` (and `/provider/earnings/monthly`); Admin (`AdminDashboard`, `AdminSettlementManagementPage`) calls `/settlements/admin-ledger`, `/settlements/admin-cash-payables`, `/settlements/process/:id`, `/settlements/admin-verify-cash/:id` (microservice uses `/settlements`, `/settlements/summary`, `/settlements/pay-platform`, `/settlements/admin/all`, `/settlements/admin/cash-overview`, `PATCH /settlements/:id/verify`).<br>3) Website `LabDashboard` & `LabOwnerProfilePage` call `GET /owner/financials`, `POST /owner/tests/:id/pricing`, `PATCH /owner/employees/:id` (Directory mounts `PUT /owner/catalogue/pricing`, `PATCH /owner/employees/:id/status`, no `/owner/financials`). |
| **Policies & Support Routes (`compliance-support-service`)** | **FAIL** | Website (`PoliciesPage`, `BookingDetailsPage`, `HelpSupportPage`, `ProviderHelpSupportPage`, `SafetyPage`) & Mobile (`PoliciesScreen`, `HelpCenterScreen`, `ReportIssueScreen`, `SupportChatScreen`) call `GET /policies/(patient\|provider\|lab\|my)`, `POST /policies/:id/accept`, `POST /policies/accept-all`, `GET /policies/booking/:id/cancellation-preview`, `GET /policies/admin`, `GET /policies/admin/acceptance-report`, `PATCH /policies/admin/:id/status`, `GET /support/config`, `POST /support/chat/sessions` — whereas `compliance-support-service` exposes `/policies`, `/policies/accept`, `/policies/admin/all`, `PATCH /policies/admin/:id/toggle`, and lacks `/support/config` & `POST /support/chat/sessions`. |

---

## Mandatory Pre-Milestone-5 Remediation Checklist

1. **Fix Business-Rule Mismatch #1 (`> ₹350` vs `<= ₹350`):**
   - Update `BookingWizardPage.tsx` and `LabsPage.tsx` (`>` instead of `>=`), update `compliance-support-service` policy/chatbot copy, fix the `bookingDispatchService.test.ts` pricing mock, and add exact-`₹350` (charged) vs `₹351` (free) assertions across Booking & E2E tests.
2. **Fix Business-Rule Mismatch #2 (`payment.paidAt` 24h deadline):**
   - Add `POST /api/v1/payments/cash` & `/payments/cash-payment` in `payment-ledger-service` creating/updating `Payment` (`status: PAID`, `paymentMethod: CASH`, `paidAt`) and linking `settlement.cashRecordedAt` / `paymentDeadline = payment.paidAt + 24h` cleanly; pass `paidAt` on `booking.completed` when cash was recorded; add scheduled 24h overdue sweep emitting `settlement.cash.status_changed`.
3. **Complete Client & Gateway Backward-Compatibility Alias Routes:**
   - Mount `PATCH` alongside `POST` (and `POST / PATCH` on `location`), `/cart/items` aliases, Gateway `/api/health`, Gateway `/socket.io/` upgrade proxy (or direct Nginx routing to `notification-realtime-service:4007`), `/payments/create-order` + `/payments` + `/payments/cash*`, `/settlements/*` legacy aliases, `/owner/financials`, and `/policies/*` + `/support/config` + `POST /support/chat/sessions` aliases so Website, Admin, Android, and iOS work with zero breaking changes.
4. **Complete Full 33-Collection ETL & Financial `SUM()` Reconciliation:**
   - Expand `runFullMigration.ts` for remaining Wave 1, Wave 2, and Wave 3 collections; upgrade `reconcileDatabases.ts` to assert exact MongoDB vs PostgreSQL `SUM()` financial parity; run `backup-all.ps1` before executing Milestone 5 staging ETL.

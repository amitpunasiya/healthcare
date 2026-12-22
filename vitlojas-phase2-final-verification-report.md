# VITLOJAS – Phase 2 Final Read-Only Verification Report

**Audit Date:** 2026-12-17  
**Repository:** `d:\Healthcare`  
**Inputs Reviewed:**  
- [vitlojas-phase2-remediation-report.md](file:///d:/Healthcare/vitlojas-phase2-remediation-report.md)  
- [vitlojas-phase2-migration-readiness-audit.md](file:///d:/Healthcare/vitlojas-phase2-migration-readiness-audit.md)  

**Execution Constraints Respected:** Read-only code & documentation inspection only. No ETL (`--dry-run` or live) executed, no MongoDB/PostgreSQL data modified, no traffic switched, no Docker volumes deleted or recreated, no application code modified, and legacy `backend/` preserved.

---

## Executive Summary

| Verification Area | Status | Verdict |
|---|---|---|
| 1. Lab Visiting Charge Rule (`<= ₹350` CHARGED / `> ₹350` FREE) | **FAIL (Remaining Mobile & Web Copy Gap)** | Core pricing engine (`catalog-pricing-service`), Web Cart (`CartPage.tsx`, `BookingWizardPage.tsx`, `LabsPage.tsx`), `Mobile CartScreen.tsx`, `Admin SmartPricingPage.tsx`, Compliance seed/chatbot, and Booking/E2E tests enforce strict `> ₹350`. **However, `mobile/src/screens/customer/BookServiceScreen.tsx:381` still uses `subtotal >= threshold` (treating exact ₹350 as FREE in Mobile wizard preview)** plus leftover `₹350+` UI strings (`BookServiceScreen.tsx:665,768,1299` and `BookingWizardPage.tsx:1795`). |
| 2. Cash Settlement 24h Deadline (`payment.paidAt + 24 hours`) | **PASS** | `bookingController.ts:1162-1198`, `paymentEventConsumer.ts:71-85`, `cashSettlementService.ts:116-150`, and `wave3Transactions.ts:318-323` consistently anchor `cashRecordedAt` & `paymentDeadline` to `payment.paidAt + 24h`. |
| 3. Cash Payment APIs & Overdue Settlement Processing | **PASS** | `POST /payments/cash`, `POST /payments/cash-payment`, `PATCH /payments/manual/:bookingId`, `sweepOverdueCashSettlements` (60s interval in `server.ts:30-34`), Outbox `settlement.cash.status_changed`, `directory-service` restriction sync, and Socket.IO alerts are implemented and tested. |
| 4. Website, Admin, Android & iOS API Compatibility + Auth/RBAC | **FAIL (5 Remaining Unmapped Endpoints)** | Gateway routing (`/api/health`, multi-role `/cart`, `/socket.io` HTTP+WS upgrade), booking/cart verb aliases, `/settlements/*`, `/owner/financials`, `/providers/earnings/monthly`, `/policies/*`, `/support/*`, and `/invites/*` are aligned. **Five client endpoints remain unmounted in target microservices:** Lab Reports (`GET /reports/my-reports`, `GET /reports/booking/:bookingId`, `PUT\|POST /reports/:id/replace`), Admin Refunds (`GET /refunds`, `POST /refunds/:refundId/retry`), Mobile Provider Pending Count (`GET /provider/pending-count`), Admin Document Verify (`POST /admin/verify-document/:docId`), Clinic role on `POST /bookings/manual`, plus legacy optional `/auth/deactivate-account`. |
| 5. All 33 MongoDB Collections ETL Loaders (Order, Resumability, Idempotency) | **PASS (Code) / BLOCKED (Live Run)** | All **33/33** Mongoose models mapped across Wave 1 (`11`), Wave 2 (`9`), Wave 3 (`13`) loaders with strict dependency order, collection-level resumable checkpointing (`.etl-checkpoint.json`), and `ON CONFLICT` idempotency (`79/79` checks in `infra/migrations test`). Live execution awaits Milestone 5 approval. |
| 6. Exact Financial Reconciliation (`payments`, `refunds`, `commissions`, `settlements`) | **PASS (Code) / BLOCKED (Live Run)** | `reconcileDatabases.ts:104-257` implements full 32-table count checks (`+ authotps`) and exact `NUMERIC(12,2)` `SUM()` parity checks across 10 metrics + orphan refund check (`compareFinancialTotals`). Live parity cannot run before Milestone 5 ETL. |
| 7. Backup & Rollback Procedures | **PASS (Scripts & Runbook) / BLOCKED (Pre-ETL Snapshot)** | `backup-all.ps1`, `restore-all.ps1` (`-ConfirmFullRestore` + SHA-256 guard), `pre-etl-backup.ps1`, `test-backup-restore.ps1` (verified), and `docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md` are complete. Pre-ETL archive (`backups/postgres/pre-etl`) must be captured right before running ETL. |

**Recommendation:** Remediate the 2 remaining client findings (**Finding 1A**: `BookServiceScreen.tsx:381` `>= threshold` + UI copy; **Finding 4A–4E**: missing `media-document-service` report routes, `payment-ledger-service` refund list/retry routes, `directory-service` pending-count & verify-document routes, and `CLINIC` role on `POST /bookings/manual`) before production cutover via API Gateway.

---

## Detailed Verification Findings

### 1. Lab Visiting-Charge Threshold (`subtotal <= ₹350` Charged / `subtotal > ₹350` FREE)
- **Verified PASS:**
  - `services/catalog-pricing-service/src/services/pricingEngine.ts:255,356` (`else if (customerPrice > centreVisitingThreshold)` and `if (totalCustomerSubtotal > centreVisitingThreshold || allTestsFree)`).
  - `services/catalog-pricing-service/tests/catalogPricingService.test.ts:154-183` (verifies `₹350 -> ₹30` vs `₹351 -> ₹0`).
  - `services/booking-dispatch-service/tests/bookingDispatchService.test.ts:69,175,189` and `gateway/tests/e2eRemainingServices.test.ts` (verify `200 + 150 = ₹350` -> `75` vs `₹400` -> `0`).
  - `frontend/src/pages/CartPage.tsx:150`, `frontend/src/pages/BookingWizardPage.tsx:458,820-824,1043,1484`, `frontend/src/pages/LabsPage.tsx:348`, `mobile/src/screens/customer/CartScreen.tsx:200`, `admin/src/pages/SmartPricingPage.tsx:419,602`.
  - `services/compliance-support-service/src/services/policySeedService.ts:80` & `supportController.ts:68,100,107`.
- **Remaining FAIL Findings:**
  1. **`d:\Healthcare\mobile\src\screens\customer\BookServiceScreen.tsx:381`:** Uses `const isFreeVisit = subtotal >= threshold;` instead of `subtotal > threshold`, displaying `₹0` visiting charge when exact `subtotal === 350` in the Android/iOS booking wizard preview. Accompanying strings also state `₹350+` instead of `> ₹350` at lines `665`, `768`, and `1299`.
  2. **`d:\Healthcare\frontend\src\pages\BookingWizardPage.tsx:1795`:** Displays static copy `(FREE for orders ₹350 and above across Indore)` even though pricing calculation on line `458` uses strict `subtotal > labThreshold`.

---

### 2. Cash Settlement 24-Hour Deadline (`payment.paidAt + 24 hours`)
- **Verified PASS:**
  - `services/booking-dispatch-service/src/controllers/bookingController.ts:1162-1198`: `completeBooking` resolves `resolvedPaidAt = cashCollected ? booking.paidAt || now : booking.paidAt`, writes `paymentStatus: 'PAID'` & `paidAt`, and emits `paidAt` on `booking.completed`.
  - `services/payment-ledger-service/src/services/paymentEventConsumer.ts:71-85`: Passes `paidAt: p.paidAt || p.serviceCompletedAt || null` and `customerId` into `recordCompletedBookingSettlement`.
  - `services/payment-ledger-service/src/services/cashSettlementService.ts:116-156`: Looks up `existingPayment?.paidAt || input.paidAt || now` as `cashRecordedAt` and sets `paymentDeadline = cashRecordedAt + 24h` (and refreshes an existing settlement row if `cashRecordedAt` drifted by `> 1s`). Creates `Payment` (`PaymentMethod.CASH`, `paidAt: cashRecordedAt`) if absent.
  - `services/payment-ledger-service/src/controllers/paymentController.ts:490-585`: `recordCashPayment` honors `existing.paidAt || paidAt` and delegates to `recordCompletedBookingSettlement` with `paidAt`.
  - `infra/migrations/src/waves/wave3Transactions.ts:318-323`: ETL preserves `cashRecordedAt` and derives `paymentDeadline = payment.paidAt + 24h` whenever `st.paymentDeadline` is absent on historical Mongo `CASH` settlements.

---

### 3. Cash Payment APIs & Overdue Settlement Processing
- **Verified PASS:**
  - `services/payment-ledger-service/src/routes/paymentRoutes.ts:26-30` mounts `POST /payments/cash`, `POST /payments/cash-payment`, `PATCH /payments/manual/:bookingId` (`ADMIN`), `POST /payments/create-order`, and `GET /payments/`.
  - `services/payment-ledger-service/src/services/cashSettlementService.ts:233-298` implements `sweepOverdueCashSettlements(prisma)` transitioning `DUE` rows with `paymentDeadline <= now` to `OVERDUE`, logging `PaymentAuditLog` (`CASH_SETTLEMENT_OVERDUE_AUTO`), and writing `settlement.cash.status_changed` Outbox events.
  - `services/payment-ledger-service/src/server.ts:30-34,42` runs `sweepOverdueCashSettlements` on a `60_000ms` interval cleared cleanly on shutdown.
  - `services/payment-ledger-service/tests/paymentLedgerService.test.ts` Step 7 verified `POST /payments/cash-payment` (`paymentDeadline === paidAt + 24h`) and `sweepOverdueCashSettlements` (`platformSettlementStatus === 'OVERDUE'`).

---

### 4. Website, Admin, Android & iOS API Compatibility (Auth & RBAC)
- **Verified PASS (Aligned & Tested):**
  - Gateway: `GET /api/health` (`gateway/src/app.ts:51`), multi-role `/api/v1/cart` (`CUSTOMER, PROVIDER, LAB, ADMIN`, `gateway/src/app.ts:150`), `/api/v1/providers/earnings` (`gateway/src/app.ts:134`), `/socket.io` HTTP polling (`gateway/src/app.ts:166`), and raw WebSocket `upgrade` tunnel (`gateway/src/proxy/httpProxy.ts:91-147` + `gateway/src/server.ts:13`).
  - Microservices: Booking lifecycle `PATCH`/`POST` & `/location` `POST`/`PATCH` & `/cart/items` (`bookingRoutes.ts:12-86`), Settlement legacy/admin/mobile aliases (`paymentRoutes.ts:55-80`), Compliance policy/support/chatbot aliases (`complianceRoutes.ts:10-59`), Directory `/owner/financials` + `/tests/:serviceId/pricing` + `PATCH /owner/employees/:id` + `/providers/earnings/monthly` (`directoryRoutes.ts:45,89-99`), Catalog `/services/category-pricing` + `/services/audit-logs` + `/services/bulk-visit-charges` (`catalogRoutes.ts:24-31`), and Identity `/api/v1/invites` (`inviteRoutes.ts`).
  - Auth & RBAC: Gateway JWT + Redis `tokenVersion` revocation check, `X-User-*` header sanitization, `/internal/*` external `403` block, and strict cross-role isolation across Customer/Provider/Lab/Employee/Admin.
- **Remaining FAIL Findings (Exact Files & Line Numbers):**
  1. **Diagnostic Reports Retrieval & Replacement (`services/media-document-service/src/routes/mediaRoutes.ts:36-45`):**
     - `frontend/src/pages/MyLabReportsPage.tsx:28` and `mobile/src/screens/customer/MyLabReportsScreen.tsx:28` call `GET /reports/my-reports`.
     - `mobile/src/screens/customer/BookingDetailScreen.tsx:92` calls `GET /reports/booking/${bookingId}`.
     - Legacy `backend/src/routes/reportRoutes.ts:18-50` mounted `/my-reports`, `/booking/:bookingId`, `PUT|POST /:id/replace`, and `/:id/download`.
     - Gateway (`gateway/src/app.ts:121-123`) proxies `/api/v1/reports/*` to `toMedia`, **but `mediaRoutes.ts:36-45` only mounts `POST /reports/upload` and `GET /reports/:id/signed-url`**, returning `404` for `/reports/my-reports`, `/reports/booking/:bookingId`, and `/reports/:id/replace`.
  2. **Admin Refund Listing & Retry (`services/payment-ledger-service/src/routes/paymentRoutes.ts:39-53`):**
     - `admin/src/pages/AdminRefundManagementPage.tsx:15,58` calls `GET /refunds` and `POST /refunds/${refundId}/retry`.
     - Legacy `backend/src/routes/refundRoutes.ts:15,18` mounted `GET /` and `POST /:refundId/retry`.
     - **`buildRefundRoutes` mounts `GET /history` instead of `GET /` and lacks `POST /:refundId/retry`**, returning `404` in Admin Refund Management.
  3. **Mobile Provider Pending Count Badge (`mobile/src/components/provider/ProviderHeader.tsx:58` & `ProviderHamburgerDrawer.tsx:80`):**
     - Both poll `GET /provider/pending-count` every 12s, **which is absent in `services/directory-service/src/routes/directoryRoutes.ts:23-54` and `bookingRoutes.ts:59-63`** (silently caught with `.catch(() => null)` so drawer/header pending count badge remains `0`).
  4. **Admin Document Verification Endpoint (`admin/src/pages/VerificationQueuePage.tsx:75` & `LabManagementPage.tsx:197`):**
     - Both call `POST /admin/verify-document/${docId}` (routed in `gateway/src/app.ts:132` -> `toDirectory`), **which is absent in `services/directory-service/src/routes/directoryRoutes.ts:116-160`** (returns `404`).
  5. **Clinic Manual Booking RBAC (`services/booking-dispatch-service/src/routes/bookingRoutes.ts:55` & `frontend/src/pages/ClinicDashboard.tsx:54`):**
     - `ClinicDashboard.tsx:54` submits walk-in bookings via `POST /bookings/manual`, **but `bookingRoutes.ts:55` restricts `/manual` to `authorizeBookingRoles('ADMIN')`** (`403 Forbidden` for `CLINIC`).
  6. **Unmounted Secondary Identity Routes (`services/identity-service/src/routes/authRoutes.ts` vs Frontend):**
     - `POST /auth/deactivate-account` (`frontend/src/pages/CustomerSettingsPage.tsx:215`) is unmounted in `identity-service`.
     - `POST /auth/register/send-email-otp` / `verify-email-otp` (`frontend/src/context/AuthContext.tsx:145,150`), `POST /auth/verify-self` (`frontend/src/pages/ProviderDashboard.tsx:212`), and legacy password endpoints (`frontend/src/pages/AuthPages.tsx:491,1684`) are not mounted in `identity-service` (Phone+OTP is the active auth path).

---

### 5. All 33 MongoDB Collections ETL Loaders
- **Verified PASS (Implementation & Static/Unit Validation):**
  - `COLLECTION_MIGRATION_INVENTORY` (`infra/migrations/src/lib/schemaMapping.ts`) matches all **33/33** Mongoose models in `backend/src/models/`.
  - All 33 collections are implemented across `infra/migrations/src/waves/wave1CatalogAuth.ts` (11), `wave2ProfilesMedia.ts` (9), and `wave3Transactions.ts` (13) with `--wave=1|2|3|all` & `--resume` orchestration in `runFullMigration.ts`.
  - Dependency order verified: Wave 1 catalogs/rules/`users` (two-pass self-FKs) -> Wave 2 `directory_user_refs`/profiles/teams/employees/documents/invites/auditlogs -> Wave 3 `diagnostic_carts`/`bookings` (parents before recurring children, canonical `labId` resolver, 5 normalized child tables)/`diagnostic_reports`/`payments`/`refunds`/`settlements`/`reviews`/`complaints`/`support_chat_sessions`/`admin_broadcasts`/`notifications`/`device_tokens`/`policy_acceptances`.
  - Duplicate protection verified via deterministic UUIDv5 (`mongoIdToUuid`), `ON CONFLICT (legacy_mongo_id)` / `(customer_id)` / `(token)` / `(lab_profile_id, service_id)`, and `GREATEST(seq)` counters.
  - **Resumability Caveat:** `EtlCheckpointStore` (`infra/migrations/src/lib/etlCheckpoint.ts:56,120-128`) tracks completion at **collection granularity** (`runWithCheckpoint`). Interrupting mid-collection restarts that collection safely from offset 0 via `ON CONFLICT` idempotency rather than skipping previously processed rows inside the partial collection.
- **Status:** **BLOCKED on explicit Milestone 5 ETL approval** (`0` rows migrated; ETL not executed).

---

### 6. Financial Reconciliation (`payments`, `refunds`, `commissions`, `settlements`)
- **Verified PASS (Implementation):**
  - `infra/migrations/src/reconcileDatabases.ts:19-102,167-257` compares `COUNT(*)` across all 32 PostgreSQL tables (+ ephemeral `authotps`) and runs PostgreSQL `SUM(...)::numeric(12,2)` queries across `db_booking.bookings` and `db_payment.{payments, refunds, settlements}`.
  - `compareFinancialTotals` validates **10 exact metrics** (`bookingsTotalAmount`, `bookingsPlatformCommission`, `bookingsProviderAmount`, `paymentsTotalAmount`, `paymentsPaidAmount`, `refundsTotalAmount`, `settlementsGrossAmount`, `settlementsNetEarning`, `settlementsPlatformPayable`, `settlementsOpenCashDue`) plus orphan `refunds -> payments` FK integrity, returning structured JSON deltas on any `>= ₹0.01` mismatch.
- **Status:** **BLOCKED on Milestone 5 ETL execution** (PostgreSQL target tables currently hold `0` migrated rows).

---

### 7. Backup & Rollback Procedures
- **Verified PASS:**
  - Scripts: `infra/postgres/backup-all.ps1` (8-DB `pg_dump -Fc` + `manifest.sha256`), `infra/postgres/restore-all.ps1` (SHA-256 verification + protected DB `-ConfirmFullRestore` guard), `infra/postgres/pre-etl-backup.ps1` (8-DB archive + optional Mongo baseline capture), and `infra/postgres/test-backup-restore.ps1` (passed non-destructive temporary DB round-trip verification).
  - Runbook: `docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md` documents MongoDB read-only guarantee, volume preservation, pre-ETL backup sequence, wave execution order, post-ETL reconciliation gate, and pre/post-cutover rollback commands.
- **Operational Pre-Condition:** **BLOCKED until `pre-etl-backup.ps1` runs immediately before Milestone 5 ETL** (`d:\Healthcare\backups\postgres` currently holds no retained pre-ETL snapshot archive).

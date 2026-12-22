# VITLOJAS – Phase 2 Migration Remediation Implementation Report

**Repository:** `d:\Healthcare`  
**Plan Reference:** `vitlojas-phase2-remediation-plan.md`  
**Audit Reference:** `vitlojas-phase2-migration-readiness-audit.md`  
**Status:** Phases A, B, C, and D Completed & Verified (Stopped Safely Before Live Milestone 5 ETL)

---

## 1. Executive Summary

All FAIL and BLOCKED findings identified in the Phase 2 migration readiness audit have been remediated across the Frontend, Compliance Support Service, Booking Dispatch Service, Payment Ledger Service, Directory Service, Identity Service, Notification Realtime Service, API Gateway, Migration Foundation (`infra/migrations`), and Backup/Rollback Runbook (`infra/postgres` + `docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md`).

Safety boundaries were preserved throughout:
- Live MongoDB Atlas data was **not** modified or written to.
- Legacy `backend/` monolith code remains operational (TypeScript build passing).
- All 4 infrastructure Docker containers (`vitlojas-postgres`, `vitlojas-redis`, `vitlojas-rabbitmq`, `vitlojas-rustfs`) and their persistent volumes remain intact, with `0` production rows loaded into the target service databases prior to explicit ETL approval.

---

## 2. Phase-by-Phase Remediation Summary

### Phase A – Priority 1: Business Rule Enforcement
1. **Strict `> ₹350` Lab Visiting-Charge Threshold (`<= ₹350` Charged / `> ₹350` FREE):**
   - `frontend/src/pages/BookingWizardPage.tsx` & `frontend/src/pages/LabsPage.tsx`: Updated all cart/checkout conditions (`subtotal > labThreshold`, `testsSubtotal > 350`, `isCartFreeVisit = cartSubtotal > 350`), helper prompts (`Add ₹${351 - testsSubtotal} more for FREE`), and summary badge copy.
   - `services/compliance-support-service/src/services/policySeedService.ts` & `src/controllers/supportController.ts`: Updated `lab-sample-collection-policy` copy and deterministic chatbot replies to state strictly `> ₹350` free / `<= ₹350` visiting charge applies.
   - `services/booking-dispatch-service/tests/bookingDispatchService.test.ts` & `gateway/tests/e2eRemainingServices.test.ts`: Added exact `₹350` (`200 + 150`) assertions proving visiting charge applies (`75`) at `₹350`, while `₹400` (`> 350`) yields `0`.
2. **`payment.paidAt + 24h` Cash Settlement Deadline & Overdue Sweeper:**
   - `services/booking-dispatch-service/src/controllers/bookingController.ts`: `completeBooking` records `paymentStatus: 'PAID'`, `paidAt: resolvedPaidAt`, and emits `paidAt` on `booking.completed` Outbox events.
   - `services/payment-ledger-service/src/services/cashSettlementService.ts`, `src/services/paymentEventConsumer.ts`, and `src/server.ts`: Anchors `cashRecordedAt` & `paymentDeadline = cashRecordedAt + 24h` strictly to `payment.paidAt`; added `sweepOverdueCashSettlements(prisma)` (60s scheduled interval in `server.ts`) transitioning expired `DUE` rows to `OVERDUE`, writing `PaymentAuditLog`, and publishing `settlement.cash.status_changed` Outbox events.
   - `services/payment-ledger-service/src/controllers/paymentController.ts` & `src/routes/paymentRoutes.ts`: Added `recordCashPayment` (`POST /payments/cash`, `POST /payments/cash-payment`), `updateManualPaymentStatus` (`PATCH /payments/manual/:bookingId`), `POST /payments/create-order`, and `GET /payments/`.
   - `services/notification-realtime-service/src/services/notificationEventConsumer.ts`: Handles `settlement.cash.status_changed` events to push `CASH_SETTLEMENT_RESTRICTED` notifications and Socket.IO `cash_settlement:status_update` events.

### Phase B – Priority 2: Website, Admin & Mobile API Compatibility
- **`services/booking-dispatch-service/src/routes/bookingRoutes.ts`:** Added HTTP method/path compatibility aliases (`POST /cart/items`, `DELETE /cart/items/:serviceId`, `DELETE /cart/`, `PATCH` alongside `POST` for booking lifecycle transitions, `POST` alongside `PATCH` for `/bookings/:id/location`, and `PUT` alongside `PATCH` for `/employee/bookings/:id/status`).
- **`services/payment-ledger-service/src/controllers/settlementController.ts` & `routes/paymentRoutes.ts`:** Added `getMonthlyEarnings` (`/settlements/provider/monthly`), `createPlatformFeeOrder` (`POST /settlements/create-order`), `processSettlementPayout` (`POST /settlements/process/:settlementId`), `getInternalOwnerFinancials` (`GET /settlements/internal/owner-financials/:userId`), plus `/my-earnings`, `/cash-payables`, `/pay-platform-fee`, `/admin-ledger`, `/admin-cash-payables`, `/admin-verify-cash/:id`.
- **`services/compliance-support-service/src/config.ts`, `controllers/policyController.ts`, `controllers/supportController.ts`, `routes/complianceRoutes.ts`:** Added role-isolated aliases (`getMyPolicies`, `getPatientPolicies`, `getProviderPolicies`, `getLabPolicies`), `acceptSinglePolicy`, `acceptAllPolicies`, `getBookingPolicyRules`, `getBookingCancellationPreview` (calling `paymentServiceUrl`), `adminGetAcceptanceReport`, `getSupportConfig` (`/support/config`), `createChatSession` (`POST /support/chat/sessions`), and `getComplaintById` (`GET /support/complaints/:id`).
- **`services/directory-service/src/config.ts`, `controllers/diagnosticPortalController.ts`, `controllers/providerDirectoryController.ts`, `routes/directoryRoutes.ts`:** Added `getOwnerFinancials` (`GET /owner/earnings`, `GET /owner/financials`), `:serviceId` path param support in `updateOwnerTestPricing`, `PATCH /owner/employees/:id`, and `getMonthlyProviderEarnings` (`GET /providers/earnings/monthly` forwarding internal secret + identity context to `payment-ledger-service`).
- **`services/identity-service/src/controllers/inviteController.ts`, `src/routes/inviteRoutes.ts`, `src/app.ts`:** Implemented `validateReferralCode` (`GET /api/v1/invites/validate/:code`), `getMyInviteInfo` (`GET /api/v1/invites/my-info`), and `trackShareAction` (`POST /api/v1/invites/track-share`).
- **`gateway/src/app.ts`, `gateway/src/proxy/httpProxy.ts`, `gateway/src/server.ts`:** Added `/api/v1/providers/earnings` & `/api/v1/provider/earnings` auth mounts, widened `/api/v1/cart` roles to `CUSTOMER, PROVIDER, LAB, ADMIN`, added `/socket.io` HTTP polling route, and implemented raw WebSocket `upgrade` proxying (`attachSocketUpgradeProxy`) to `notification-realtime-service`.

### Phase C – Priority 3 & 4: Full 33-Collection Resumable ETL & Exact Financial Reconciliation
- **Resumable Checkpoint & Domain Pools (`infra/migrations/src/lib/`):**
  - `lib/etlCheckpoint.ts`: Created `EtlCheckpointStore` & `runWithCheckpoint` persisting per-collection progress (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `FAILED`) in `.etl-checkpoint.json` for `--resume`.
  - `lib/pgPools.ts`: Shared 8-DB connection pool manager and safe enum/UUID array casting helpers.
- **Complete 33-Collection Wave Loaders (`infra/migrations/src/waves/` & `src/runFullMigration.ts`):**
  - `waves/wave1CatalogAuth.ts` (11 collections): `servicecategories`, `services` (+ `service_plan_pricing`), `globalpricingrules`, `categorypricingconfigs` (+ `category_pricing_plan_defaults`), `pricingauditlogs`, `coupons`, `cancellationpolicies`, `users` (two-pass self-FK resolution), `counters`, `policies`, `authotps` (ephemeral Redis audit).
  - `waves/wave2ProfilesMedia.ts` (9 collections): `documents`, `customerprofiles` (+ `customer_addresses`), `providerprofiles` (+ `provider_working_hours`, `provider_workplace_experiences`), `labprofiles` (+ `lab_opening_hours`, `lab_custom_pricing`), `clinicprofiles` (+ `clinic_opening_hours`), `providerteammembers`, `diagnosticemployees` (+ `directory_user_refs` sync), `invites`, `auditlogs`.
  - `waves/wave3Transactions.ts` (13 collections): `diagnosticcarts` (+ `diagnostic_cart_items`), `bookings` (parent-before-child + canonical `labId` resolution + `booking_items`, `booking_provider_responses`, `booking_status_history`, `booking_assignment_history`, `booking_live_tracking`), `diagnosticreports` (+ `report_correction_history`), `payments`, `refunds`, `settlements` (preserving `cashRecordedAt` & `payment.paidAt + 24h`), `reviews`, `complaints`, `supportchatsessions` (+ `support_chat_messages`), `adminbroadcasts` (+ `admin_broadcast_recipients`), `notifications`, `devicetokens`, `policyacceptances`.
  - `runFullMigration.ts`: Supports `--dry-run`, `--wave=1|2|3|all`, `--resume` / `--no-resume`, and `--reset-checkpoint`.
- **Exact `NUMERIC(12,2)` Financial Reconciliation (`infra/migrations/src/reconcileDatabases.ts`):**
  - Added full count checks across all persisted collections plus `compareFinancialTotals` comparing MongoDB aggregations against PostgreSQL `SUM(...)` across 10 ledger metrics (`bookingsTotalAmount`, `bookingsPlatformCommission`, `bookingsProviderAmount`, `paymentsTotalAmount`, `paymentsPaidAmount`, `refundsTotalAmount`, `settlementsGrossAmount`, `settlementsNetEarning`, `settlementsPlatformPayable`, `settlementsOpenCashDue`) and orphan refund integrity checks.

### Phase D – Priority 5: Backup, Recovery & Verification
- Created `d:\Healthcare\infra\postgres\pre-etl-backup.ps1` and `d:\Healthcare\docs\PHASE2_BACKUP_ROLLBACK_RUNBOOK.md`.
- Updated `d:\Healthcare\infra\postgres\test-backup-restore.ps1` with pure ASCII pass markers so Windows PowerShell 5.1 executes cleanly without UTF-8 BOM parser issues.

---

## 3. Verification Results (Run After Final Edits)

| Component / Check | Command | Result | Key Evidence |
| :--- | :--- | :--- | :--- |
| **Booking Service Tests** | `npm --prefix d:\Healthcare\services\booking-dispatch-service test` | **PASS** | 7 test stages including strict `<= ₹350` charged (`75`) vs `> ₹350` FREE (`0`) |
| **Payment Service Tests** | `npm --prefix d:\Healthcare\services\payment-ledger-service test` | **PASS** | 7 test stages including `/payments/cash-payment`, `payment.paidAt + 24h`, and `sweepOverdueCashSettlements` (`OVERDUE`) |
| **Compliance Service Tests** | `npm --prefix d:\Healthcare\services\compliance-support-service test` | **PASS** | Role isolation, chatbot isolation, `/policies/my\|patient`, `/accept-all`, `/support/config`, `/support/chat/sessions` |
| **Identity Service Tests** | `npm --prefix d:\Healthcare\services\identity-service test` | **PASS** | Auth, OTP, RBAC, Outbox, Redis degradation checks |
| **Directory Service Tests** | `npm --prefix d:\Healthcare\services\directory-service test` | **PASS** | Haversine, team photo guard, employee immutability, RBAC |
| **Notification Service Tests** | `npm --prefix d:\Healthcare\services\notification-realtime-service test` | **PASS** | 6 test stages including Socket.IO push & live RabbitMQ retry/DLQ |
| **Gateway Unit Tests** | `npm --prefix d:\Healthcare\gateway test` | **PASS** | Auth, RBAC, Redis rate limit (`429` + fallback), `/api/health`, `/webhooks` guard |
| **Gateway E2E (Milestone 3)** | `npm --prefix d:\Healthcare\gateway run test:e2e` | **PASS** | Gateway + Identity + Outbox/RabbitMQ + Media/RustFS IDOR |
| **Gateway E2E (Milestone 4)** | `npm --prefix d:\Healthcare\gateway run test:e2e:m4` | **PASS** | Gateway + Catalog (`₹350`) + Directory + Lab Employee login |
| **Gateway E2E (Remaining 7 Services)** | `npm --prefix d:\Healthcare\gateway run test:e2e:remaining` | **PASS** | Gateway WebSocket upgrade proxy, exact `₹350` vs `₹400` cart, `/api/health`, Provider cart, `/owner/financials`, `/providers/earnings/monthly`, `/invites/my-info` |
| **Migration Foundation & ETL Suite** | `npm --prefix d:\Healthcare\infra\migrations test` | **PASS (79/79)** | All 33 collections covered across Waves 1–3, checkpoint resume skip, `₹0.01` delta detection, all 8 Prisma schemas validated, `tsc --noEmit` clean |
| **Frontend Web Build** | `npm --prefix d:\Healthcare\frontend run build` | **PASS** | `tsc -b && vite build` (`dist/` generated) |
| **Admin Portal Build** | `npm --prefix d:\Healthcare\admin run build` | **PASS** | `tsc -b && vite build` (`dist/` generated) |
| **Legacy Backend Build** | `npm --prefix d:\Healthcare\backend run build` | **PASS** | `tsc` clean |
| **Mobile App TypeCheck** | `d:\Healthcare\mobile\node_modules\.bin\tsc -p d:\Healthcare\mobile\tsconfig.json --noEmit` | **PASS** | Zero TypeScript errors |
| **Non-Destructive Backup/Restore** | `powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\test-backup-restore.ps1` | **PASS** | 8 `.dump` archives + `manifest.sha256`, overwrite protection verified, temp DB restore `rows=2, sum=770.50` verified |
| **Docker Compose & Image Builds** | `docker compose config -q && docker compose build ...` | **PASS** | All 7 updated images rebuilt (`api-gateway`, `identity-service`, `directory-service`, `booking-dispatch-service`, `payment-ledger-service`, `notification-realtime-service`, `compliance-support-service`) |

---

## 4. Next Step (Awaiting Explicit Approval)

All Phase 2 remediation items are implemented and verified. Staging ETL (`npm --prefix infra/migrations run migrate:etl` and `migrate:files`) has **not** been executed against live MongoDB Atlas yet, in accordance with project safety constraints.

Once approved, proceed with:
1. `powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\pre-etl-backup.ps1`
2. `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --dry-run`
3. Staged Waves (`--wave=1`, `--wave=2`, `--wave=3`), `migrate:files`, and `reconcile`.

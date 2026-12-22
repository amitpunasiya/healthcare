# VITLOJAS – Phase 2 Final Read-Only Staging Readiness Audit Report

**Audit Date:** 2026-12-17  
**Repository:** `d:\Healthcare`  
**Documents Audited:**  
- [vitlojas-phase2-final-remediation-report.md](file:///d:/Healthcare/vitlojas-phase2-final-remediation-report.md)  
- [vitlojas-phase2-final-verification-report.md](file:///d:/Healthcare/vitlojas-phase2-final-verification-report.md)  
- [vitlojas-phase2-migration-readiness-audit.md](file:///d:/Healthcare/vitlojas-phase2-migration-readiness-audit.md)  

**Read-Only Safety Compliance:** Zero ETL/dry-run executions, zero database writes, zero pre-ETL backup creation, zero traffic switch, zero Docker volume modifications, zero application code edits, and legacy `backend/` preserved.

---

## Executive Readiness Summary

| Audit Pillar | Status | Summary Verdict |
|---|---|---|
| 1. All Previous FAIL Findings Resolved | **PASS** | All prior business-rule (`BookServiceScreen.tsx:381` strict `>`, `₹350+` labels, `BookingWizardPage.tsx:1795` copy) and missing client API findings (`/reports/my-reports`, `/reports/booking/:bookingId`, `/reports/:id/replace`, `/admin/verify-document/:docId`, `/refunds`, `/refunds/:refundId/retry`, `/provider/pending-count`, `CLINIC` manual booking RBAC, and `/auth/*` compatibility) are verified resolved in code, tests, builds, Gateway E2E, and Docker image rebuilds. |
| 2. 33 MongoDB Collection Migration Loaders | **PASS (Code) / BLOCKED (Approval)** | All **33/33** collections mapped across `wave1CatalogAuth.ts` (`11`), `wave2ProfilesMedia.ts` (`9`), and `wave3Transactions.ts` (`13`) with FK-safe ordering, collection-level resumability (`EtlCheckpointStore`), and `ON CONFLICT` idempotency (`79/79` checks passed previously in `infra/migrations test`). Execution held pending Milestone 5 approval. |
| 3. Financial Reconciliation Coverage | **PASS (Code) / BLOCKED (Approval)** | `reconcileDatabases.ts` verifies row counts across 32 persisted PostgreSQL tables (`+ authotps`) and compares exact `NUMERIC(12,2)` `SUM()` parity (`compareFinancialTotals`) across **payments, refunds, commissions, gross/net settlements, open cash dues**, plus orphan refund integrity. |
| 4. All 8 PostgreSQL Databases & Schemas | **PASS (Schemas) / BLOCKED (Test-Seed Row Hygiene)** | All 8 `db_*` databases and `svc_*` least-privilege roles are healthy (`db_identity`: 5 tbl/21 idx, `db_directory`: 15/48, `db_catalog`: 10/28, `db_booking`: 10/33, `db_payment`: 6/26, `db_media`: 4/15, `db_notification`: 6/21, `db_compliance`: 7/24). User/booking/payment/media/notification tables hold `0` rows; however, **pre-ETL hygiene is needed** to clear leftover `legacy_mongo_id IS NULL` test/seed rows in `db_catalog` (`service_categories=1`, `services=1`, `global_pricing_rules=2`, `pricing_audit_logs=1`) and `db_compliance.policies` (`5`) before `reconcileDatabases.ts` runs full `COUNT(*)` parity. |
| 5. Website, Admin, Android & iOS Compatibility | **PASS** | `frontend`, `admin`, `backend` builds, `mobile` TypeScript check, `mobile/tests/labThresholdPricing.test.ts` (`₹350` charged / `₹351` FREE), Gateway WebSocket upgrade proxy, and Gateway E2E across all 8 services all passed cleanly after final edits. |
| 6. Authentication, RBAC, Ownership & Security | **PASS** | Gateway JWT + Redis `tokenVersion` revocation, `/auth/deactivate-account` token invalidation, `/auth/verify-self` non-dev `403` guard, retired password endpoints (`410`), IDOR checks across Media/Bookings/Complaints/Chats, and strict `CLINIC` own-clinic scoping on `POST /bookings/manual` verified. |
| 7. Backup & Restore Scripts | **PASS (Scripts & Docs) / BLOCKED (Execution Timing)** | `backup-all.ps1/.sh`, `restore-all.ps1/.sh` (SHA-256 verification + `-ConfirmFullRestore`), `pre-etl-backup.ps1`, `test-backup-restore.ps1` (verified round-trip), and `docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md` are ready; `d:\Healthcare\backups\postgres` intentionally has no pre-ETL dump yet until approved. |
| 8. MongoDB, Legacy Backend & Docker Volumes Untouched | **PASS** | Live Docker infra containers (`vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis`) are healthy (`Up 25 hours`), all 5 volumes (`healthcare_vitlojas_*`) are intact, legacy `backend/` builds cleanly and remains unswitched, and live MongoDB Atlas was never written to. |

**OVERALL STAGING READINESS VERDICT:** **PASS ON CODE/INFRASTRUCTURE; READY FOR MILESTONE 5 STAGING ETL UPON EXPLICIT APPROVAL** *(after clearing the pre-ETL test-seed rows listed in Section 4).*

---

## Detailed Read-Only Audit Findings

### 1. Verification That All Previous FAIL Findings Are Resolved
- **Lab `<= ₹350` vs `> ₹350` Rule (`PASS`):**
  - Read-only repository scan across `frontend/src`, `admin/src`, `mobile/src`, `gateway/src`, and `services/*/src` for `(>=\s*(350|threshold|labThreshold)|₹350\+|350 and above)` returned zero remaining threshold bugs (only unrelated `SlideToComplete.tsx:106` gesture swipe logic and `policySeedService.ts:102` legacy seed-upgrade detector).
  - [BookServiceScreen.tsx](file:///d:/Healthcare/mobile/src/screens/customer/BookServiceScreen.tsx) delegates to [calculateMobileLabPricing](file:///d:/Healthcare/mobile/src/utils/labPricing.ts) (`subtotal > threshold`), and [BookingWizardPage.tsx:1795](file:///d:/Healthcare/frontend/src/pages/BookingWizardPage.tsx#L1794-L1796) states `(FREE for orders strictly above ₹350 across Indore)`.
- **Cash Settlement `payment.paidAt + 24h`, Cash APIs & Overdue Sweeper (`PASS`):**
  - `POST /payments/cash`, `POST /payments/cash-payment`, `PATCH /payments/manual/:bookingId`, `sweepOverdueCashSettlements` (`60_000ms` interval), and `settlement.cash.status_changed` consumers verified.
- **Previously Missing Client Endpoints (`PASS`):**
  - Mounted & Gateway-routed: `GET /reports/my-reports`, `GET /reports/booking/:bookingId`, `PUT|POST /reports/:id/replace`, `POST /admin/verify-document/:docId`, `GET /refunds`, `POST /refunds/:refundId/retry`, `GET /provider/pending-count`, `POST /bookings/manual` (`ADMIN, CLINIC`), `/auth/deactivate-account`, `/auth/verify-self`, `/auth/register/(send|verify)-email-otp` (`400`), `/auth/(forgot|reset|change)-password` (`410`).

---

### 2. All 33 MongoDB Collections Have Complete Migration Loaders
- **Status:** **PASS (Implementation) / BLOCKED (Approval to Run ETL)**
- Verified loaders across:
  - **Wave 1** (`infra/migrations/src/waves/wave1CatalogAuth.ts` — 11 collections): `servicecategories`, `services` (+ `service_plan_pricing`), `globalpricingrules`, `categorypricingconfigs` (+ `category_pricing_plan_defaults`), `pricingauditlogs`, `coupons`, `cancellationpolicies`, `users` (two-pass self-FKs), `counters` (`GREATEST`), `policies`, `authotps` (Redis TTL audit).
  - **Wave 2** (`infra/migrations/src/waves/wave2ProfilesMedia.ts` — 9 collections): `documents`, `customerprofiles` (+ `customer_addresses`), `providerprofiles` (+ `provider_working_hours`, `provider_workplace_experiences`), `labprofiles` (+ `lab_opening_hours`, `lab_custom_pricing`), `clinicprofiles` (+ `clinic_opening_hours`), `providerteammembers`, `diagnosticemployees` (+ `directory_user_refs`), `invites`, `auditlogs`.
  - **Wave 3** (`infra/migrations/src/waves/wave3Transactions.ts` — 13 collections): `diagnosticcarts` (+ items), `bookings` (parent-before-child + canonical `labId` + 5 child tables), `diagnosticreports` (+ revision history), `payments`, `refunds`, `settlements` (`payment.paidAt + 24h` preserved), `reviews`, `complaints`, `supportchatsessions` (+ messages), `adminbroadcasts` (+ recipients), `notifications`, `devicetokens`, `policyacceptances`.
- Orchestrated with `--wave=1|2|3|all` and `--resume` via `EtlCheckpointStore`.

---

### 3. Financial Reconciliation Coverage
- **Status:** **PASS (Implementation) / BLOCKED (Approval to Run ETL & Reconcile)**
- `infra/migrations/src/reconcileDatabases.ts` checks:
  - Row counts for all 32 PostgreSQL primary tables (+ `authotps` Redis audit).
  - Exact `NUMERIC(12,2)` `SUM()` parity via `compareFinancialTotals` for:
    - `bookingsTotalAmount`, `bookingsPlatformCommission`, `bookingsProviderAmount`
    - `paymentsTotalAmount`, `paymentsPaidAmount`
    - `refundsTotalAmount`
    - `settlementsGrossAmount`, `settlementsNetEarning`, `settlementsPlatformPayable`, `settlementsOpenCashDue` (`DUE`/`OVERDUE`)
  - Referential orphan check on `refunds` missing `payment_id`.

---

### 4. All 8 PostgreSQL Databases & Schemas Readiness
- **Status:** **PASS (Schemas & Constraints) / BLOCKED (Pre-ETL Test-Seed Row Cleanup)**
- Live read-only inspection of `vitlojas-postgres` confirmed all 8 databases and indexes exist and user/transactional tables are at `0` rows:
  - `db_identity`: 5 tables, 21 indexes (`users=0`, `invites=0`, `audit_logs=0`, **`id_counters=4`**)
  - `db_directory`: 15 tables, 48 indexes (all 6 primary tables `= 0`)
  - `db_catalog`: 10 tables, 28 indexes (`category_pricing_configs=0`, `coupons=0`, **`service_categories=1` (`lab-test-498352`), `services=1` (`Broken Split Service`), `global_pricing_rules=2`, `pricing_audit_logs=1`** — all `legacy_mongo_id IS NULL`)
  - `db_booking`: 10 tables, 33 indexes (`diagnostic_carts=0`, `bookings=0`, `reviews=0`)
  - `db_payment`: 6 tables, 26 indexes (`payments=0`, `refunds=0`, `settlements=0`, `cancellation_policies=0`)
  - `db_media`: 4 tables, 15 indexes (`documents=0`, `diagnostic_reports=0`)
  - `db_notification`: 6 tables, 21 indexes (`notifications=0`, `device_tokens=0`, `admin_broadcasts=0`)
  - `db_compliance`: 7 tables, 24 indexes (`policy_acceptances=0`, `complaints=0`, `support_chat_sessions=0`, **`policies=5`** auto-seeded with `legacy_mongo_id IS NULL`)
- **Action Required Before Live Reconciliation:** Clean the `legacy_mongo_id IS NULL` test/auto-seed rows in `db_catalog` (`service_categories`, `services`, `global_pricing_rules`, `pricing_audit_logs`) and `db_compliance.policies` immediately before running ETL Wave 1 so `reconcileDatabases.ts` `COUNT(*)` checks compare MongoDB rows 1:1 with PostgreSQL without false `+1..+5` mismatches.

---

### 5. Website, Admin, Android & iOS Compatibility
- **Status:** **PASS**
- Verified after final edits: `frontend` build, `admin` build, `mobile` TypeScript check (`--noEmit`), mobile exact `₹350`/`₹351` boundary tests, Gateway unit tests, and all 3 Gateway E2E suites (with all 8 microservices + WebSocket upgrade proxy) passed.

---

### 6. Authentication, RBAC, Ownership & Security
- **Status:** **PASS**
- Verified: Gateway JWT + Redis `tokenVersion` revocation, `/internal/*` external `403` isolation, `/auth/deactivate-account` session revocation (`401`), `/auth/verify-self` `403` guard outside dev, retired password endpoints (`410`), IDOR protections on `Media` / `Bookings` / `Compliance` / `Support`, and `CLINIC` own-clinic scoping on `POST /bookings/manual`.

---

### 7. Backup & Restore Scripts
- **Status:** **PASS (Scripts Ready) / BLOCKED (Pre-ETL Dump Deferred Pending Approval)**
- Present & verified: `infra/postgres/backup-all.ps1` (`1832` B), `pre-etl-backup.ps1` (`1634` B), `restore-all.ps1` (`3931` B), `test-backup-restore.ps1` (`3820` B), `backup-all.sh`, `restore-all.sh`, `01-init-databases.sh`, and `docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md` (`3832` B).
- `d:\Healthcare\backups\postgres` currently holds no snapshot archive, complying with the rule not to create a pre-ETL backup yet.

---

### 8. Existing MongoDB, Legacy Backend & Docker Volumes Untouched
- **Status:** **PASS**
- Running containers verified untouched: `vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis` (`Up 25 hours (healthy)`).
- Persistent Docker volumes verified intact: `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_rustfs_logs`.
- Legacy `backend/` TypeScript build passes and remains intact on MongoDB Atlas with no traffic cutover performed.

---

**STOPPING HERE FOR EXPLICIT USER APPROVAL.**  
Once approved, the Milestone 5 sequence is:
1. Run pre-ETL cleanup of `legacy_mongo_id IS NULL` test-seed rows in `db_catalog` & `db_compliance`.
2. Execute `powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\pre-etl-backup.ps1`.
3. Execute `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --dry-run`.
4. Execute Waves 1–3 (`--wave=1`, `--wave=2`, `--wave=3`), `migrate:files`, and `reconcile`.

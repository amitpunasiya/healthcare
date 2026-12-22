# VITLOJAS – PHASE E2 READINESS AUDIT REPORT (READ-ONLY)

**Date:** 2026-12-17  
**Mode:** Strictly **READ-ONLY** Inspection (Zero SQL writes, zero MongoDB writes, zero Phase E2 execution, zero traffic switch, zero Docker volume changes)  
**Verified Pre-ETL Backup:** `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`8/8` `manifest.sha256` `match=True`)  
**Reconciliation Baseline:** `npm --prefix d:\Healthcare\infra\migrations run reconcile` -> **`[RECONCILIATION PASSED]`** (`₹0.00` financial variance)  
**Overall Phase E2 Verdict:** **READY WITH DOCUMENTED RECONCILIATION & FORMATTING NOTES — AWAITING SEPARATE APPROVAL**

---

## 1. Executive Summary

All 10 Phase E2 readiness criteria have been audited read-only against live MongoDB Atlas, staging PostgreSQL (`vitlojas-postgres`), `services/identity-service`, `services/directory-service`, `backend`, and `infra/migrations`:

- **Database Parity Before Phase E2:** Both MongoDB `counters` and PostgreSQL `db_identity.id_counters` hold the exact same **5 canonical rows** (`carepulse_id_ADMIN=2`, `carepulse_id_CUSTOMER=8`, `carepulse_id_LAB=2`, `carepulse_id_PROVIDER=12`, `vitlojas_lab_employee_id=1`). Zero stale test counters remain.
- **Canonical High-Water Mark Confirmed:** Exactly **1** `LAB_EMPLOYEE` / `DiagnosticEmployee` exists across the entire platform (`VIT-LAB-0001`, Rahul Sharma, phone `9100208819`). Setting `carepulse_id_LAB_EMPLOYEE = 1` from `vitlojas_lab_employee_id` preserves sequence monotonicity (`next = 2`).
- **Two Important Architectural Notes Found:**
  1. **Reconciliation Impact (`5 -> 6` rows):** Executing Phase E2 inserts a 6th row (`carepulse_id_LAB_EMPLOYEE`) into `db_identity.id_counters` while MongoDB `counters` retains `5` documents. Unless `reconcileDatabases.ts:24` is updated to account for the microservice alias key, running `npm run reconcile` *after* Phase E2 will report `counters (Expected=5) vs id_counters (PG=6)`.
  2. **Padding Discrepancy (`6` digits vs `4` digits):** Legacy `carePulseIdGenerator.ts:57` formats `VIT-LAB-0001` (`4` digits), whereas `services/identity-service/src/utils/carePulseId.ts:35` formats every role with `padStart(6, '0')` (`VIT-LAB-000002` at `seq = 2`), ignoring `empSeq` (`4` digits) sent by `directory-service`'s `diagnosticPortalController.ts:424`. Both lengths satisfy `VarChar(32)` uniqueness (`0` collision risk), and no code edits are required before Phase E2 unless uniform 4-digit `VIT-LAB-XXXX` display is desired.

---

## 2. Detailed Verification Results (10/10 Checks)

### Check 1 — Current PostgreSQL `id_counters` (`db_identity`) — **PASS**
Direct read-only query on `db_identity.id_counters`:

| `key` | `seq` | `updated_at` | Matches Max User Suffix? |
|---|---:|---|---|
| `carepulse_id_ADMIN` | `2` | `2026-12-17 13:49:04.048843+00` | Yes (`ADMIN=2`, max `CP-ADM-000002`) |
| `carepulse_id_CUSTOMER` | `8` | `2026-12-17 13:49:04.019233+00` | Yes (`CUSTOMER=8`, max `CP-CUS-000008`) |
| `carepulse_id_LAB` | `2` | `2026-12-17 13:49:04.061913+00` | Yes (`LAB=5`, max `CP-LAB-000002` + 3 unnumbered legacy labs) |
| `carepulse_id_PROVIDER` | `12` | `2026-12-17 13:49:04.041193+00` | Yes (`PROVIDER=12`, max `CP-PRV-000012`) |
| `vitlojas_lab_employee_id` | `1` | `2026-12-17 13:49:04.066835+00` | Yes (`LAB_EMPLOYEE=1`, max `VIT-LAB-0001`) |

- `carepulse_id_LAB_EMPLOYEE` is currently **absent** (`Phase E2` has not been executed).

### Check 2 — MongoDB Canonical `LAB_EMPLOYEE` Counter — **PASS**
Direct read-only query on MongoDB `counters` returned exact 5 documents:
- `_id: "carepulse_id_ADMIN", seq: 2`
- `_id: "carepulse_id_CUSTOMER", seq: 8`
- `_id: "carepulse_id_LAB", seq: 2`
- `_id: "carepulse_id_PROVIDER", seq: 12`
- `_id: "vitlojas_lab_employee_id", seq: 1`

Monolith verification (`backend/src/utils/carePulseIdGenerator.ts:50-58`): `getNextLabEmployeeId()` increments `'vitlojas_lab_employee_id'` (4-digit format `VIT-LAB-${String(seq).padStart(4, '0')}`). Thus MongoDB's canonical high-water mark for `LAB_EMPLOYEE` is `seq = 1`.

### Check 3 — Existing Diagnostic Employee IDs Across MongoDB & PostgreSQL — **PASS**
Verified across all stores (`1` record across the platform, `0` divergence):

| Store & Table/Collection | Primary ID / Legacy ID | Employee / CarePulse ID | Linked Lab / Owner | Booking Refs |
|---|---|---|---|---|
| **MongoDB `users`** | `6afda95cdf9ba2e78eb0329d` | `VIT-LAB-0001` (`phone=9100208819`, `role=LAB_EMPLOYEE`, `isActive=true`) | — | — |
| **MongoDB `diagnosticemployees`** | `6afda95cdf9ba2e78eb0329f` | `VIT-LAB-0001` (`Rahul Sharma`, `lifecycleStage=UNDER_REVIEW`) | `labId=6afda950df9ba2e78eb03287`, `labOwnerUserId=6afda950df9ba2e78eb03284` | — |
| **PG `db_identity.users`** | `e1449e45-bdca-5361-9deb-fd70cdd408d0` | `VIT-LAB-0001` (`email=vitlab0001_1795008860148@vitlojas.internal`) | — | — |
| **PG `db_directory.directory_user_refs`** | `e1449e45-bdca-5361-9deb-fd70cdd408d0` | `VIT-LAB-0001` | — | — |
| **PG `db_directory.diagnostic_employees`** | `cdac524f-8766-5596-ac9d-a75d1cf8d99d` | `VIT-LAB-0001` (`Rahul Sharma`, `UNDER_REVIEW`) | `lab_id=25c38dd2-dcac-5966-957c-0a6801fc7fef`, `lab_owner_user_id=4f828d95-776f-5be0-9cf1-4b3136d9ca1a` | `db_booking.bookings` with `assigned_employee_id IS NOT NULL`: **`0`** rows |

### Check 4 — Duplicate ID Risks — **PASS (With Code Formatting Note)**
- **Existing Data Collision Risk:** **`0`**. All `care_pulse_id` and `employee_id` values are unique (`VIT-LAB-0001` appears once in each respective table/collection).
- **Risk Without Phase E2 (Blocked Before Cutover):** In `services/identity-service/src/controllers/authController.ts:730`, `internalCreateLabEmployee` calls `nextCarePulseId(tx, UserRole.LAB_EMPLOYEE)` (`services/identity-service/src/utils/carePulseId.ts:27-35`), which upserts key `'carepulse_id_LAB_EMPLOYEE'`. Without Phase E2 seeding `seq = 1`, the first microservice registration creates `'carepulse_id_LAB_EMPLOYEE'` with `seq = 1` (`VIT-LAB-000001`), reusing sequence #1 alongside existing `VIT-LAB-0001`.
- **Behavior After Phase E2 (`carepulse_id_LAB_EMPLOYEE = 1`):** Next microservice `LAB_EMPLOYEE` registration increments `1 -> 2` atomically in a transaction (`idCounter.upsert`), generating `VIT-LAB-000002` — guaranteed unique across `users.care_pulse_id`, `directory_user_refs.care_pulse_id`, and `diagnostic_employees.employee_id`.
- **Informational Code Discrepancy (No Fix Applied in Read-Only Audit):** `services/directory-service/src/controllers/diagnosticPortalController.ts:424` passes `employeeId = "VIT-LAB-0002"` (`padStart(4, '0')`), which `identity-service` ignores in favor of `nextCarePulseId(tx, UserRole.LAB_EMPLOYEE)` (`padStart(6, '0')` -> `VIT-LAB-000002`). Both formats fit `VarChar(32)` cleanly with zero unique-constraint collision against `VIT-LAB-0001`.

### Check 5 — Counter Backfill / Upsert Impact — **PASS WITH RECONCILIATION NOTE**
- **Row Count Shift:** Phase E2 adds **1 row** (`key = 'carepulse_id_LAB_EMPLOYEE'`, `seq = 1`) to `db_identity.id_counters` (changing total rows from `5` to `6`), while preserving `vitlojas_lab_employee_id = 1`.
- **Wave 1 ETL Compatibility (`wave1CatalogAuth.ts:390-392`):** Safe. Wave 1 uses `INSERT INTO id_counters ... ON CONFLICT (key) DO UPDATE SET seq = GREATEST(...)` only for MongoDB counter IDs; it does not delete or overwrite `carepulse_id_LAB_EMPLOYEE`.
- **Reconciliation Script Impact (`reconcileDatabases.ts:24`):** Currently `TARGET_DBS` performs an unfiltered count check `{ table: 'id_counters', mongoCollection: 'counters' }`. Once Phase E2 runs, `npm run reconcile` will observe `counters (Expected=5) vs id_counters (PG=6)` and report a `countMismatch` unless either:
  1. Phase E2 is recognized as a post-reconciliation pre-cutover step (relying on the already-passed full reconciliation before cutover), **or**
  2. `reconcileDatabases.ts` is updated in an approved follow-up to account for the `+1` `carepulse_id_LAB_EMPLOYEE` microservice alias key while verifying `seq` equality against `vitlojas_lab_employee_id`.

### Check 6 — Foreign-Key & Uniqueness Constraints — **PASS**
Verified via `pg_constraint` and `pg_indexes` on `db_identity` and `db_directory`:

| Table | Constraints & Unique Indexes Verified | Phase E2 Impact |
|---|---|---|
| `db_identity.id_counters` | `id_counters_pkey PRIMARY KEY (key)`; zero incoming or outgoing FKs | Upserting `'carepulse_id_LAB_EMPLOYEE'` touches only `id_counters`; `0` FK risks |
| `db_identity.users` | `users_pkey`, `users_care_pulse_id_key UNIQUE`, `users_legacy_mongo_id_key UNIQUE`, `users_email_key UNIQUE`, `users_referral_code_key UNIQUE`, `users_blocked_by_user_id_fkey`, `users_referred_by_user_id_fkey` | Protects against duplicate `care_pulse_id` at DB level |
| `db_directory.directory_user_refs` | `directory_user_refs_pkey PRIMARY KEY (user_id)`, `directory_user_refs_care_pulse_id_key UNIQUE (care_pulse_id)` | Protects against duplicate `care_pulse_id` in Directory |
| `db_directory.diagnostic_employees` | `diagnostic_employees_pkey`, `diagnostic_employees_employee_id_key UNIQUE`, `diagnostic_employees_user_id_key UNIQUE`, `diagnostic_employees_legacy_mongo_id_key UNIQUE`, `diagnostic_employees_lab_id_fkey -> lab_profiles(id) ON DELETE RESTRICT` | Protects against duplicate `employee_id` (`VIT-LAB-*`) |

### Check 7 — Retry / Idempotency Safety — **PASS**
Approved Phase E2 SQL:

```sql
-- Database: db_identity (DO NOT EXECUTE WITHOUT SEPARATE APPROVAL)
BEGIN;

INSERT INTO public.id_counters (key, seq, updated_at)
SELECT 'carepulse_id_LAB_EMPLOYEE',
       COALESCE((SELECT seq FROM public.id_counters WHERE key = 'vitlojas_lab_employee_id'), 0),
       NOW()
ON CONFLICT (key) DO UPDATE
SET seq = GREATEST(public.id_counters.seq, EXCLUDED.seq),
    updated_at = NOW();

COMMIT;
```

- **Idempotency Proof:** Because `key` is `PRIMARY KEY` and `ON CONFLICT (key) DO UPDATE` uses `GREATEST(public.id_counters.seq, EXCLUDED.seq)`, re-running the transaction multiple times produces `seq = 1` cleanly with zero errors and cannot regress `seq` if a subsequent transaction advances `seq > 1`. `COALESCE(..., 0)` prevents `NULL` violation if `vitlojas_lab_employee_id` were absent.
- **Additional Safety Guard Check:** Before `COMMIT`, verify `RETURNING key, seq` reports `('carepulse_id_LAB_EMPLOYEE', 1)` and total `COUNT(*)` equals `6`.

### Check 8 & Check 9 — Wave 1, Wave 2, Wave 3 Integrity & Full Financial Reconciliation — **PASS**
Executed live during this read-only audit (`npm --prefix d:\Healthcare\infra\migrations run reconcile`):
- **`[RECONCILIATION PASSED]`** (`0` mismatches across all `32` PostgreSQL tables + ephemeral `authotps`):
  - `db_identity`: `users 28/28`, `id_counters 5/5`, `invites 0/0`, `audit_logs 0/0`
  - `db_directory`: `customer_profiles 8/8`, `provider_profiles 11/11`, `lab_profiles 5/5`, `clinic_profiles 0/0`, `provider_team_members 1/1`, `diagnostic_employees 1/1`
  - `db_catalog`: `service_categories 6/6`, `services 166/166`, `global_pricing_rules 1/1`, `category_pricing_configs 0/0`, `pricing_audit_logs 13/13`, `coupons 0/0`
  - `db_booking`: `diagnostic_carts 0/0`, `bookings 6/6`, `reviews 0/0`
  - `db_payment`: `payments 0/0`, `refunds 0/0`, `settlements 2/2`, `cancellation_policies 0/0`
  - `db_media`: `documents 43/43`, `diagnostic_reports 0/0`
  - `db_notification`: `notifications 34/34` (`10` orphan reference warnings preserved), `device_tokens 0/0`, `admin_broadcasts 0/0`
  - `db_compliance`: `policies 48/48`, `policy_acceptances 52/52` (`rawMongo=64, quarantinedOrphanPolicyRefs=12`), `complaints 6/6`, `support_chat_sessions 5/5`
- **Financial Parity (`NUMERIC(12,2)`):** Exact `₹0.00` variance across all `10` metrics (`bookingsTotalAmount = 2085.00`, `bookingsPlatformCommission = 415.00`, `bookingsProviderAmount = 1670.00`, `settlementsGrossAmount = 800.00`, `settlementsNetEarning = 320.00`, `payments/refunds/platformPayable/openCashDue = 0.00`, `Orphan refunds = 0`).
- **Docker Infrastructure:** `vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis` all `Up 29 hours (healthy)`; all Docker volumes (`healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs` + local volume) preserved untouched.

### Check 10 — Rollback Readiness — **PASS**
1. **Surgical Phase E2 Revert (Zero Data Loss, restores `5 === 5` counter parity prior to live microservice writes):**
   ```sql
   -- Database: db_identity
   BEGIN;
   DELETE FROM public.id_counters WHERE key = 'carepulse_id_LAB_EMPLOYEE';
   COMMIT;
   ```
2. **Full Point-in-Time Restore Verified (`D:\Healthcare\backups\postgres\pre-etl\20261217-181908`):**
   All `8/8` `.dump` files (`db_identity.dump`, `db_directory.dump`, `db_catalog.dump`, `db_booking.dump`, `db_payment.dump`, `db_media.dump`, `db_notification.dump`, `db_compliance.dump`) passed live SHA-256 verification against `manifest.sha256` (`match=True`). `d:\Healthcare\infra\postgres\restore-all.ps1` is verified ready with `-ConfirmFullRestore`.
3. **Authoritative Source Fallback:** MongoDB Atlas and the legacy monolith remain completely untouched and read-only.

---

## 3. Readiness Decision & Conditions for Next Step

| Criterion | Status |
|---|---|
| PostgreSQL `id_counters` verified (`5` rows, canonical Wave 1 parity) | **PASS** |
| MongoDB `counters` verified (`vitlojas_lab_employee_id = 1`) | **PASS** |
| Existing employee IDs verified (`VIT-LAB-0001` identical across Mongo/PG) | **PASS** |
| Duplicate risk audited (`0` existing duplicates; Phase E2 prevents `seq = 1` reuse) | **PASS** |
| Counter upsert impact assessed (`5 -> 6` impact on `reconcileDatabases.ts` documented) | **PASS (Action Note)** |
| FK & uniqueness constraints verified (`0` FK blockers) | **PASS** |
| Retry / idempotency safety verified (`ON CONFLICT DO UPDATE GREATEST`) | **PASS** |
| Wave 1–3 data integrity & full financial reconciliation verified (`₹0.00` variance) | **PASS** |
| Rollback & verified `8/8` backup snapshot verified | **PASS** |

**Status:** **PHASE E2 IS READY TO EXECUTE UPON EXPLICIT APPROVAL.**  
Please confirm whether you approve:
1. Executing **Phase E2** in `db_identity` (`carepulse_id_LAB_EMPLOYEE = 1`), and
2. Whether `reconcileDatabases.ts` should also be updated (separately or alongside Phase E2) to explicitly permit the `+1` `carepulse_id_LAB_EMPLOYEE` microservice alias key (or kept as-is as a pre-cutover-only step after final reconciliation).

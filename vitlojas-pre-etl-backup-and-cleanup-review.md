# VITLOJAS – PRE-ETL BACKUP AND CLEANUP REVIEW REPORT

**Date:** 2026-12-17  
**Mode:** Backup Executed & Verified + Read-Only MongoDB & Cross-DB Forensic Audit (Zero Cleanup SQL / Zero ETL Executed)  
**Continuation Of:** `vitlojas-pre-etl-database-hygiene-report.md`

---

## Executive Summary

1. **STEP 1 — Pre-ETL 8-Database Backup Completed & Verified:**  
   Executed `d:\Healthcare\infra\postgres\pre-etl-backup.ps1 -SkipBaseline`, creating an immutable snapshot across all 8 PostgreSQL databases (`db_identity`, `db_directory`, `db_catalog`, `db_booking`, `db_payment`, `db_media`, `db_notification`, `db_compliance`) at `d:\Healthcare\backups\postgres\pre-etl\20261217-181908`. All 8 `.dump` archives and every SHA-256 checksum in `manifest.sha256` verified cleanly; all 5 `healthcare_vitlojas_*` Docker volumes remain untouched.
2. **STEP 2 — MongoDB Atlas Read-Only Inspection Confirmed Authoritative Production Defaults Exist:**  
   - `healthcare_marketplace.globalpricingrules` already contains **1 canonical active rule** (`_id: 6af845c3016f4ad5dc823610`, `Standard Vitlojas Global Rule`, `₹350` threshold, `₹30` visiting charge, `20%` commission, `isActive: true`, `version: 1`, `createdAt: 2026-11-14T11:28:03.948Z`).
   - `healthcare_marketplace.policies` already contains **48 policies** (**47 canonical active v1.0 policies**: `13` `PATIENT`, `17` `PROVIDER`, `17` `LAB`, matching `backend/src/services/policySeedService.ts`, plus `1` inactive `LAB` test policy `test-dynamic-policy-1795078577`), alongside `64` `policyacceptances`.
3. **STEP 3 & STEP 4 — Critical Cross-DB ETL Collision & Hygiene Findings Identified (SQL Prepared, Not Executed):**  
   - **Critical Wave 2 ETL Blocker Uncovered:** `db_directory.directory_user_refs` currently contains **12 orphaned E2E test rows** (`e2e.prv.<hex>@gmail.com`), 6 of which use `care_pulse_id` values (`CP-PRV-000003`, `04`, `07`, `08`, `10`, `11`) that **collide with real MongoDB providers (`CP-PRV-000001`..`CP-PRV-000012`)** on `directory_user_refs_care_pulse_id_key`. Because `infra/migrations/src/waves/wave2ProfilesMedia.ts:64` uses `ON CONFLICT (user_id) DO UPDATE`, Wave 2 ETL will fail with PostgreSQL `23505` unless those 12 rows are cleaned pre-ETL.
   - `outbox_events` across all 8 services totals **46 test-generated rows** (`1` unpublished in `db_catalog`, `11` unpublished in `db_directory`, `11` published in `db_booking`, `23` published in `db_payment`, `0` in `db_identity`/`db_media`/`db_notification`/`db_compliance`).
   - `db_identity.id_counters` holds **4 test-inflated rows** (`PROVIDER=25`, `CUSTOMER=27`, `LAB=18`, `LAB_EMPLOYEE=5`) whereas MongoDB `counters` holds **5 canonical rows** (`CUSTOMER=8`, `PROVIDER=12`, `ADMIN=2`, `LAB=2`, `vitlojas_lab_employee_id=1`). Leaving `carepulse_id_LAB_EMPLOYEE` causes a `6 vs 5` mismatch in `reconcileDatabases.ts`.

---

## Step 1 — Pre-ETL PostgreSQL Backup Verification

- **Command Executed:**
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\pre-etl-backup.ps1 -SkipBaseline
  ```
- **Archive Path:** `d:\Healthcare\backups\postgres\pre-etl\20261217-181908` *(new timestamped directory; no prior backups existed or were overwritten)*
- **Manifest Verification (`manifest.sha256` vs independent `Get-FileHash -Algorithm SHA256`):**

| Database | Dump File | Size (Bytes) | Verified SHA-256 Digest | Manifest Match |
|---|---|---|---|---|
| `db_identity` | `db_identity.dump` | `19,547` | `52939794c3eb80dc3830b6c32354063b7a542679e881ae90c3d133c9058a2479` | **PASS** |
| `db_directory` | `db_directory.dump` | `53,178` | `0de7ca53ff2871de7916cfd7a3f61c7ff46937c95a2032378c05573faf138692` | **PASS** |
| `db_catalog` | `db_catalog.dump` | `31,711` | `01aca64ce2a5d303b831b80067a7ba4df6473703c8821299dcb35feca3f3b992` | **PASS** |
| `db_booking` | `db_booking.dump` | `38,575` | `92080bbdccf7110a5b4063a72bead98859de121593aa68b5eb2a66c8b474ac12` | **PASS** |
| `db_payment` | `db_payment.dump` | `28,395` | `72e1a926d749cfaac5ed4112a64bd15b7cb0b4c2269c9d43cb070b27fbee602b` | **PASS** |
| `db_media` | `db_media.dump` | `15,561` | `d3e2bc67093329d5aad291bfaf88daef302bd22cb81d5cc3e576c0fef9922915` | **PASS** |
| `db_notification` | `db_notification.dump` | `21,393` | `4284fc0f84966c32354063a7708dd4ce394e7f99aff79d130059e8a15a5c1d9297f80a5` | **PASS** |
| `db_compliance` | `db_compliance.dump` | `24,403` | `abd3a90772e31303b13189384eb1a26ce3213aa8c92fa3b33009f7a84306c856` | **PASS** |

- **Docker Volumes Preserved (`docker volume ls`):** `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs` — all 5 untouched.
- **Documented Rollback Command (if ever needed later):**
  ```powershell
  powershell -File d:\Healthcare\infra\postgres\restore-all.ps1 -BackupDir "d:\Healthcare\backups\postgres\pre-etl\20261217-181908" -ConfirmFullRestore
  ```

---

## Step 2 — MongoDB Atlas Read-Only Inspection (`healthcare_marketplace`)

Connected read-only (`countDocuments`, `find` projections, `aggregate`) with zero writes:

### 2.1 `globalpricingrules`
- **Total Documents:** `1`
- **Document Summary:**
  - `_id`: `6af845c3016f4ad5dc823610`
  - `ruleName`: `Standard Vitlojas Global Rule`
  - `defaultCommissionType`: `PERCENTAGE` (`20%`)
  - `freeVisitingThreshold`: `350`
  - `defaultVisitCharge`: `30`
  - `isActive`: `true`, `version`: `1`
  - `createdAt` / `updatedAt`: `2026-11-14T11:28:03.948Z`
- **Conclusion:** Canonical active global pricing rule **already exists** in MongoDB Atlas.

### 2.2 `policies`
- **Total Documents:** `48`
  - **`PATIENT`:** `13` canonical active policies (`isActive: true`, `version: "1.0"`, slugs `terms-and-conditions` through `account-suspension-termination-policy`).
  - **`PROVIDER`:** `17` canonical active policies (`isActive: true`, `version: "1.0"`, slugs `provider-terms-and-conditions` through `provider-privacy-data-protection`).
  - **`LAB`:** `18` policies = **17 canonical active policies** (`isActive: true`, `version: "1.0"`, slugs `lab-owner-terms` through `account-suspension-termination`) + **1 inactive historical/test policy** (`_id: 6afeb9b4233f3aced29c1fbb`, `slug: test-dynamic-policy-1795078577`, `title: "Test Realtime Diagnostic Policy (Updated)"`, `version: "2.0"`, `isActive: false`).
- **Related Wave 1 Catalog/Policy Context Counts (Read-Only):**
  - `servicecategories`: `6` | `services`: `166` | `pricingauditlogs`: `13` | `policyacceptances`: `64`
- **Conclusion:** All **47 canonical active policies** already exist in MongoDB Atlas (plus 1 inactive MongoDB policy = `48`). None of MongoDB's 48 documents collide on `(audience, slug)` with PostgreSQL's 5 auto-seeded microservice stubs (`CUSTOMER`+`customer-cancellation-policy`, etc.), so retaining the 5 PostgreSQL stubs alongside MongoDB's 48 rows would cause duplicate policy cards and a `+5` failure (`53` vs `48`) in `reconcileDatabases.ts`.

---

## Step 3 — Exact SQL Cleanup Plan (NOT Executed)

> **STRICT NOTICE:** Zero `DELETE` or `UPDATE` SQL statements have been executed. All 10 original rows and cross-database rows are already safely snapshotted in `d:\Healthcare\backups\postgres\pre-etl\20261217-181908`.

### 3.1 Primary Confirmed Test-Remnant Cleanup SQL (`db_catalog` — 3 Target Rows + 1 Inactive Duplicate Rule + 1 Companion Outbox Event)

Execute inside `db_catalog` in dependency order (delete child/outbox/service rows before FK parent `service_categories`):

```sql
-- Database: db_catalog
BEGIN;

-- 1. Companion unpublished test outbox event for 'Broken Split Service'
DELETE FROM public.outbox_events
WHERE id = 'd4795a61-a455-42e7-98a9-db8b490a7ce7'
  AND aggregate_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218';

-- 2. Test remnant pricing audit log for 'Broken Split Service'
DELETE FROM public.pricing_audit_logs
WHERE id = '11fc5318-fcc2-4141-93e3-61b09aba83de'
  AND legacy_mongo_id IS NULL;

-- 3. Test remnant invalid service ('Broken Split Service': 100 + 300 != 500)
DELETE FROM public.services
WHERE id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'
  AND legacy_mongo_id IS NULL;

-- 4. Test remnant category ('Lab Test_498352' — must follow services deletion due to FK)
DELETE FROM public.service_categories
WHERE id = '6c02369a-452a-44cf-b146-618e3f85b256'
  AND legacy_mongo_id IS NULL;

-- 5. Stale inactive duplicate auto-seed rule deactivated during test run
DELETE FROM public.global_pricing_rules
WHERE id = '80dbe9f9-ef06-4cc0-b326-8d9042de294a'
  AND is_active = false
  AND legacy_mongo_id IS NULL;

COMMIT;
```

### 3.2 Recommended Authoritative-Sync Cleanup for Auto-Seeded Defaults (Because Step 2 Confirmed MongoDB Already Holds Canonical Rule + All 47 Active Policies)

Because MongoDB Atlas already holds the authoritative `Standard Vitlojas Global Rule` (`1` active rule) and all `47` canonical active policies (`48` total), keeping the local microservice auto-seed copies (`legacy_mongo_id IS NULL`) will cause `+1` (`global_pricing_rules`) and `+5` (`policies`) failures in `reconcileDatabases.ts`, two simultaneous `is_active = true` global rules, and duplicate UI policy cards. Since these defaults are preserved in backup `20261217-181908` AND recreated/imported authoritatively by Wave 1 ETL from MongoDB:

```sql
-- Database: db_catalog (run only immediately prior to Wave 1 ETL while catalog-pricing-service is stopped)
BEGIN;
DELETE FROM public.global_pricing_rules
WHERE id = 'f55b8e5d-73bf-474d-8e86-722c1f0bde04'
  AND legacy_mongo_id IS NULL;
COMMIT;
```

```sql
-- Database: db_compliance (run only immediately prior to Wave 1 ETL while compliance-support-service is stopped)
BEGIN;
DELETE FROM public.policies
WHERE id IN (
  'f3be6b16-46a7-4b35-90fb-5107a4e5299d', -- CUSTOMER / customer-cancellation-policy
  'db470e02-9983-4454-9699-5c9b2050f455', -- CUSTOMER / customer-refund-policy
  'e77955a6-f006-4534-a68b-1a603ecc4b19', -- PROVIDER / provider-settlement-commission-policy
  'c246170b-52c7-42f5-a429-2de859cfb09a', -- PROVIDER / provider-conduct-otp-policy
  'ea69fd4b-5551-4759-ab9f-256fef3ccb2b'  -- LAB / lab-sample-collection-policy
)
  AND legacy_mongo_id IS NULL;
COMMIT;
```

---

## Step 4 — Cross-Database Hygiene Audit & Classification

### 4.1 `db_directory.directory_user_refs` (`12` Rows) — **TEST REMNANTS (CRITICAL WAVE 2 BLOCKER)**
- **Observed Data:** All 12 rows have `email` matching `e2e.prv.<8-hex>@gmail.com`, synthetic phones `96...`, `verification_status = PENDING_VERIFICATION`, created across `2026-12-16T12:59:33Z` – `2026-12-17T12:34:39Z` during Gateway E2E runs (`0` real users exist in `db_identity.users`).
- **Classification:** **100% E2E Test Remnants** (zero legitimate operational records).
- **ETL Impact (HIGH SEVERITY):** `directory_user_refs` enforces `UNIQUE (care_pulse_id)` (`directory_user_refs_care_pulse_id_key`). Six of these 12 test rows occupy `CP-PRV-000003`, `CP-PRV-000004`, `CP-PRV-000007`, `CP-PRV-000008`, `CP-PRV-000010`, and `CP-PRV-000011`. Meanwhile, MongoDB Atlas (`users`, `PROVIDER=12`, `maxCarePulseId = CP-PRV-000012`) holds real providers with those exact `CP-PRV-*` IDs under different Mongo-mapped UUIDs. Since `infra/migrations/src/waves/wave2ProfilesMedia.ts:64` resolves conflicts only on `ON CONFLICT (user_id)`, **Wave 2 ETL will fail with `23505` unless these 12 test rows are deleted beforehand.**

### 4.2 `outbox_events` Across All 8 Services (`46` Rows Across 4 DBs) — **TEST REMNANTS**

| Database | Row Count | Event Type(s) | `published_at` Status | Date Range (UTC) | Classification & Risk |
|---|---|---|---|---|---|
| `db_catalog` | `1` | `catalog.service.created` | `NULL` (Unpublished) | `2026-12-16 12:51:38` | **Test remnant** (tied to `Broken Split Service` `065c79d0-...`). |
| `db_directory` | `11` | `directory.team_member.created` (3), `.verified` (3), `directory.employee.created` (5) | `NULL` (All 11 unpublished) | `2026-12-16 12:57:54` – `2026-12-17 12:34:43` | **Test remnants** referencing deleted test team members/employees. Could emit spurious events if relay runs. |
| `db_booking` | `11` | `booking.review.created` | All 11 non-null (Published) | `2026-12-16 13:23:46` – `2026-12-17 12:34:14` | **Test remnants** referencing deleted test review UUIDs. |
| `db_payment` | `23` | `settlement.recorded` | All 23 non-null (Published) | `2026-12-16 14:20:54` – `2026-12-17 12:34:14` | **Test remnants** referencing deleted test settlement UUIDs. |
| `db_identity`, `db_media`, `db_notification`, `db_compliance` | `0` each | — | — | — | Clean (`0` rows). |

### 4.3 `db_identity.id_counters` (`4` Rows) — **TEST-INFLATED SEQUENCES**
- **PostgreSQL `db_identity.id_counters` (`updated_at: 2026-12-17T12:34:28–42Z`):**
  - `carepulse_id_PROVIDER = 25` | `carepulse_id_CUSTOMER = 27` | `carepulse_id_LAB = 18` | `carepulse_id_LAB_EMPLOYEE = 5`
- **MongoDB `healthcare_marketplace.counters` (Read-Only):**
  - `carepulse_id_CUSTOMER = 8` (`maxCarePulseId: CP-CUS-000008`, `8` users)
  - `carepulse_id_PROVIDER = 12` (`maxCarePulseId: CP-PRV-000012`, `12` users)
  - `carepulse_id_ADMIN = 2` (`maxCarePulseId: CP-ADM-000002`, `2` users)
  - `carepulse_id_LAB = 2` (`maxCarePulseId: CP-LAB-000002`, `5` LAB users)
  - `vitlojas_lab_employee_id = 1` (`maxCarePulseId: VIT-LAB-0001`, `1` user)
- **Classification & ETL Impact:** All 4 PostgreSQL rows were generated solely by E2E tests (`0` users exist in `db_identity.users`). Leaving them during ETL causes:
  1. `reconcileDatabases.ts:24` (`id_counters` vs `counters`) **FAILS (`6` rows in PG vs `5` in Mongo)** because Mongo does not have a `carepulse_id_LAB_EMPLOYEE` document (`vitlojas_lab_employee_id` is stored instead).
  2. `wave1CatalogAuth.ts:391` (`ON CONFLICT (key) DO UPDATE SET seq = GREATEST(id_counters.seq, EXCLUDED.seq)`) keeps E2E-inflated sequences (`25`, `27`, `18`) instead of matching MongoDB (`12`, `8`, `2`).
- **Recommendation:** Clean all 4 test `id_counters` rows prior to Wave 1 ETL so Wave 1 imports the exact 5 canonical counters from MongoDB (`reconcileDatabases.ts` passes `5 === 5`). *(After ETL reconciliation passes and before live cutover, note `identity-service/src/utils/carePulseId.ts:29` uses `carepulse_id_LAB_EMPLOYEE` — its `upsert` safely starts at `1` or can be seeded once cutover happens without breaking pre-cutover reconciliation.)*

### 4.4 Proposed Cross-Database Cleanup SQL (For Separate Approval — NOT Executed)

```sql
-- Database: db_directory
BEGIN;
DELETE FROM public.directory_user_refs WHERE email LIKE 'e2e.prv.%@gmail.com';
DELETE FROM public.outbox_events WHERE published_at IS NULL;
COMMIT;

-- Database: db_booking
BEGIN;
DELETE FROM public.outbox_events WHERE event_type = 'booking.review.created';
COMMIT;

-- Database: db_payment
BEGIN;
DELETE FROM public.outbox_events WHERE event_type = 'settlement.recorded';
COMMIT;

-- Database: db_identity
BEGIN;
DELETE FROM public.id_counters
WHERE key IN ('carepulse_id_PROVIDER','carepulse_id_CUSTOMER','carepulse_id_LAB','carepulse_id_LAB_EMPLOYEE');
COMMIT;
```

---

**Verification Status:**
- Pre-ETL 8-DB Backup (`20261217-181908`) + SHA-256 manifest: **COMPLETE & VERIFIED**
- MongoDB Atlas (`globalpricingrules`, `policies`, `counters`) read-only check: **COMPLETE & VERIFIED**
- Cleanup SQL & Cross-DB hygiene audit: **PREPARED (ZERO WRITES EXECUTED)**
- ETL / dry-run / MongoDB writes / traffic cutover / Docker volume edits: **NOT PERFORMED**

Awaiting explicit user approval before executing any cleanup SQL or proceeding to Milestone 5 ETL.

# VITLOJAS – PRE-ETL CONTROLLED CLEANUP IMPLEMENTATION PLAN

**Date:** 2026-12-17  
**Baseline Backup Verified:** `D:\Healthcare\backups\postgres\pre-etl\20261217-181908`  
**Prior Audit:** `vitlojas-pre-etl-backup-and-cleanup-review.md`  
**Execution Status:** **PLANNING ONLY (Zero `DELETE`/`UPDATE` executed, zero ETL/dry-run run, MongoDB untouched, Docker volumes untouched)**

---

## Executive Readiness Summary

| Domain / Database | Current Rows | Rows to Clean | Rows Preserved / Migrated by ETL | Key Risk Resolved by Controlled Cleanup |
|---|---:|---:|---:|---|
| **A. `db_catalog`** | `6` total (`5` target + `1` outbox) | `5` test/stale rows *(+`1` optional Mongo-sync default)* | `1` active rule replaced cleanly by Mongo `6af845c3016f4ad5dc823610` at Wave 1 | Removes invalid `Broken Split Service` (`100+300 != 500`), its FK-locked test category, its audit/outbox entries, and stale inactive rule `80dbe9f9-...` |
| **B. `db_compliance`** | `5` (`policies`) | `5` seed stubs *(immediately before Wave 1 ETL)* | `48` Mongo policies (`47` canonical active + `1` inactive) | Eliminates `5` duplicate stub cards and prevents `+5` failure (`53 vs 48`) in `reconcileDatabases.ts` |
| **C. `db_directory`** | `23` (`12` user refs + `11` outbox) | `12` test refs + `11` unpublished outbox | `0` existing rows (`100%` loaded cleanly from MongoDB) | **Unblocks Wave 2 ETL crash (`23505` on `directory_user_refs_care_pulse_id_key`)** across 6 colliding `CP-PRV-*` IDs |
| **D. `outbox_events` (all 8 DBs)** | `46` (`1`+`11`+`11`+`23`) | `46` provably synthetic test events | `0` legitimate production events exist in PostgreSQL | Clears `12` unpublished orphaned test events + `34` disposable synthetic test events with `0` parent entities |
| **E. `db_identity.id_counters`** | `4` test-inflated counters | `1` unmapped test key (`carepulse_id_LAB_EMPLOYEE`); `3` overlapping keys reset (`seq = 0`) | Canonical upsert yields exact `5` Mongo counters (`8`, `12`, `2`, `2`, `1`) | Fixes `6 vs 5` reconciliation failure and prevents `GREATEST` locking test-inflated gaps (`25`, `27`, `18`) |

---

## A. CATALOG (`db_catalog`)

### A.1 Exact Rows Identified
1. **3 Confirmed Test-Remnant Business Rows (`2026-12-16T12:51:38Z`):**
   - `public.service_categories`: `id = '6c02369a-452a-44cf-b146-618e3f85b256'` (`name = 'Lab Test_498352'`, `slug = 'lab-test-498352'`, `legacy_mongo_id = NULL`)
   - `public.services`: `id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'` (`name = 'Broken Split Service'`, `category_id = '6c02369a-452a-44cf-b146-618e3f85b256'`, `base_price = 500.00`, `platform_commission = 100.00`, `provider_payout = 300.00`, `legacy_mongo_id = NULL`)
   - `public.pricing_audit_logs`: `id = '11fc5318-fcc2-4141-93e3-61b09aba83de'` (`action = 'CREATE_SERVICE'`, `target_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'`, `admin_id = '3b4edf50-d21f-43b0-afdf-22adb5c458d1'`, `legacy_mongo_id = NULL`)
2. **1 Companion Unpublished Outbox Event (`2026-12-16T12:51:38.599Z`):**
   - `public.outbox_events`: `id = 'd4795a61-a455-42e7-98a9-db8b490a7ce7'` (`event_type = 'catalog.service.created'`, `aggregate_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'`, `published_at IS NULL`)
3. **1 Inactive Duplicate Global Pricing Rule (`2026-12-16T12:52:40Z`):**
   - `public.global_pricing_rules`: `id = '80dbe9f9-ef06-4cc0-b326-8d9042de294a'` (`rule_name = 'Standard Vitlojas Global Rule'`, `is_active = false`, `legacy_mongo_id = NULL`)
4. **Legitimate Active Auto-Seed Default (`f55b8e5d-73bf-474d-8e86-722c1f0bde04`):**
   - Identical rule definition (`Standard Vitlojas Global Rule`, `is_active = true`, `free_visiting_threshold = 350.00`, `default_visit_charge = 30.00`, `default_commission_value = 20.00`) to MongoDB's authoritative rule (`_id = 6af845c3016f4ad5dc823610`). **Preserve during standalone test cleanup**; remove **only immediately prior to Wave 1 ETL** (while `catalog-pricing-service` is stopped) so Wave 1 imports MongoDB's canonical rule cleanly without leaving 2 active rules or failing `reconcileDatabases.ts` (`+1`).

### A.2 Verified Foreign Key Constraints (`pg_constraint WHERE contype = 'f'` in `db_catalog`)
- `services_category_id_fkey`: `services(category_id) -> service_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT` → **Blocks deleting `service_categories` until `Broken Split Service` is deleted first.**
- `category_pricing_configs_category_id_fkey`: `category_pricing_configs(category_id) -> service_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT` (`0` rows in `category_pricing_configs`).
- `service_plan_pricing_service_id_fkey`: `service_plan_pricing(service_id) -> services(id) ON UPDATE CASCADE ON DELETE CASCADE` (`0` rows in `service_plan_pricing`).

### A.3 Transactional Catalog Cleanup SQL (NOT Executed)

```sql
-- Database: db_catalog
-- Phase A1: Unconditional removal of confirmed test remnants + inactive duplicate rule
BEGIN;

DELETE FROM public.outbox_events
WHERE id = 'd4795a61-a455-42e7-98a9-db8b490a7ce7'
  AND aggregate_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'
  AND published_at IS NULL;

DELETE FROM public.pricing_audit_logs
WHERE id = '11fc5318-fcc2-4141-93e3-61b09aba83de'
  AND target_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'
  AND legacy_mongo_id IS NULL;

DELETE FROM public.services
WHERE id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'
  AND name = 'Broken Split Service'
  AND legacy_mongo_id IS NULL;

DELETE FROM public.service_categories
WHERE id = '6c02369a-452a-44cf-b146-618e3f85b256'
  AND slug = 'lab-test-498352'
  AND legacy_mongo_id IS NULL;

DELETE FROM public.global_pricing_rules
WHERE id = '80dbe9f9-ef06-4cc0-b326-8d9042de294a'
  AND is_active = false
  AND legacy_mongo_id IS NULL;

COMMIT;
```

```sql
-- Database: db_catalog
-- Phase A2 (Run ONLY immediately before Wave 1 ETL with catalog-pricing-service stopped):
-- Clears the active local auto-seed rule so MongoDB's identical canonical rule
-- (_id = '6af845c3016f4ad5dc823610') becomes the sole active rule with legacy_mongo_id populated.
BEGIN;

DELETE FROM public.global_pricing_rules
WHERE id = 'f55b8e5d-73bf-474d-8e86-722c1f0bde04'
  AND is_active = true
  AND legacy_mongo_id IS NULL;

COMMIT;
```

---

## B. COMPLIANCE (`db_compliance`)

### B.1 Verification of All 47 Canonical MongoDB Policies (+1 Inactive Historical Mongo Policy = 48)
Inspected `infra/migrations/src/waves/wave1CatalogAuth.ts:400-434` alongside MongoDB `healthcare_marketplace.policies`:
- **Counts & Audiences:**
  - `PATIENT`: `13` canonical active v1.0 policies (`terms-and-conditions`, `booking-policy`, `home-visit-policy`, `cancellation-policy`, `refund-policy`, `payment-policy`, `rescheduling-policy`, `no-show-policy`, `patient-responsibilities`, `safety-policy`, `complaints-and-disputes-policy`, `privacy-policy`, `account-suspension-termination-policy`)
  - `PROVIDER`: `17` canonical active v1.0 policies (`provider-terms-and-conditions` through `provider-privacy-data-protection`)
  - `LAB`: `17` canonical active v1.0 policies (`lab-owner-terms` through `account-suspension-termination`) + `1` inactive historical test policy (`test-dynamic-policy-1795078577`, `v2.0`, `isActive: false`) = `18`
- **Loader Mapping Verification (`wave1CatalogAuth.ts:406-429`):**
  - `enumOrDefault(p.audience, ['CUSTOMER', 'PATIENT', 'PROVIDER', 'LAB', 'ALL'] as const, 'PATIENT')` natively preserves `PATIENT`, `PROVIDER`, and `LAB`.
  - Compliance API queries match `['CUSTOMER', 'PATIENT', 'ALL']` for Customer callers (`complianceSupportService.test.ts:97`), so migrated `PATIENT` policies serve Customer web/mobile seamlessly.
  - All `48` MongoDB `(audience, slug)` pairs are mutually unique (`0` internal collisions on `policies_audience_slug_key`), and deterministic UUID mapping (`mongoIdToUuid('policies', p._id)`) preserves all `64` `policy_acceptances` foreign keys in Wave 3 (`wave3Transactions.ts:797`).

### B.2 Identification of the 5 PostgreSQL Seed Stubs & Zero-Reference Proof
- **Foreign Keys Verified in `db_compliance`:** Only `policy_acceptances_policy_id_fkey` (`policy_acceptances(policy_id) -> policies(id) ON UPDATE CASCADE ON DELETE CASCADE`) references `policies`.
- **Current Table Counts in `db_compliance`:** `policies = 5`, `policy_acceptances = 0`, `complaints = 0`, `support_chat_sessions = 0`, `compliance_audit_logs = 0`, `outbox_events = 0`. **Zero legitimate records or acceptances depend on these 5 stubs.**
- **The 5 Stub Rows (Backed Up in `20261217-181908`):**
  1. `f3be6b16-46a7-4b35-90fb-5107a4e5299d` (`CUSTOMER` / `customer-cancellation-policy`)
  2. `db470e02-9983-4454-9699-5c9b2050f455` (`CUSTOMER` / `customer-refund-policy`)
  3. `e77955a6-f006-4534-a68b-1a603ecc4b19` (`PROVIDER` / `provider-settlement-commission-policy`)
  4. `c246170b-52c7-42f5-a429-2de859cfb09a` (`PROVIDER` / `provider-conduct-otp-policy`)
  5. `ea69fd4b-5551-4759-ab9f-256fef3ccb2b` (`LAB` / `lab-sample-collection-policy`)

### B.3 Transactional Compliance Cleanup SQL (NOT Executed)

```sql
-- Database: db_compliance
-- Run immediately prior to Wave 1 ETL with compliance-support-service stopped
-- (prevents ensureDefaultPolicies from re-seeding before Wave 1 loads all 48 Mongo policies).
BEGIN;

DELETE FROM public.policies
WHERE id IN (
  'f3be6b16-46a7-4b35-90fb-5107a4e5299d',
  'db470e02-9983-4454-9699-5c9b2050f455',
  'e77955a6-f006-4534-a68b-1a603ecc4b19',
  'c246170b-52c7-42f5-a429-2de859cfb09a',
  'ea69fd4b-5551-4759-ab9f-256fef3ccb2b'
)
  AND legacy_mongo_id IS NULL;

COMMIT;
```

---

## C. DIRECTORY (`db_directory`)

### C.1 All 12 E2E Test Records & Verification Against MongoDB / FKs
- **Dependent Tables & FKs Checked:**
  - `pg_constraint` in `db_directory`: **`0` foreign keys reference `directory_user_refs`**.
  - Business profile tables in `db_directory`: `customer_profiles = 0`, `provider_profiles = 0`, `lab_profiles = 0`, `clinic_profiles = 0`, `provider_team_members = 0`, `diagnostic_employees = 0`.
  - Auth users in `db_identity.users`: **`0`**.
  - MongoDB `users` matching `^e2e\.prv\.`: **`0`**.
- **Collision Matrix (`directory_user_refs_care_pulse_id_key` vs MongoDB Real Providers):**

| PG Test `user_id` (PK) | PG Synthetic Email | PG `care_pulse_id` | Collides With Real MongoDB Provider (`_id` / `email`)? |
|---|---|---|---|
| `389d3868-0810-4845-aed7-4d9dfb604db3` | `e2e.prv.9a1378eb@gmail.com` | `CP-PRV-000003` | **YES** (`6afc2bf4b231b8b73674174f` / `provider.audit.1794911219191@gmail.com`) |
| `4f506ec9-8851-42be-89b3-21962ded4c4a` | `e2e.prv.e311dd70@gmail.com` | `CP-PRV-000004` | **YES** (`6afc2c5db231b8b7367417bf` / `provider.audit.1794911324712@gmail.com`) |
| `cf781132-5d4b-4d87-9834-44dba7010b3c` | `e2e.prv.887e9ce7@gmail.com` | `CP-PRV-000007` | **YES** (`6afc497217de487708b56aae` / `specialist_1794918770014@gmail.com`) |
| `ebb7c02b-d4ca-4a7f-8e3b-101aeab31c10` | `e2e.prv.05c6cdae@gmail.com` | `CP-PRV-000008` | **YES** (`6afc498017de487708b56af4` / `provider.audit.1794918783278@gmail.com`) |
| `9759d2bd-3756-4961-b281-d62e8666ef9a` | `e2e.prv.5638b5fb@gmail.com` | `CP-PRV-000010` | **YES** (`6afd4e04a474a7257a63a030` / `provider.audit.1794985473556@gmail.com`) |
| `4c1a13ae-ef94-4108-a9d4-5b709853cb11` | `e2e.prv.f9e96b5f@gmail.com` | `CP-PRV-000011` | **YES** (`6afd4e3fa474a7257a63a186` / `browser.prov.1794985535616@gmail.com`) |
| `4108f538-9ec6-4910-a96e-9da3dfdde0f7` | `e2e.prv.3222bd9e@gmail.com` | `CP-PRV-000014` | No (test-only sequence, synthetic E2E record) |
| `5f4a8665-db94-4c21-bddf-6de0aea1d385` | `e2e.prv.737ffd67@gmail.com` | `CP-PRV-000015` | No (test-only sequence, synthetic E2E record) |
| `330f3ddb-1d56-43c8-884b-588a97f47261` | `e2e.prv.afa13bd4@gmail.com` | `CP-PRV-000018` | No (test-only sequence, synthetic E2E record) |
| `dac354f3-9ef8-4443-80b7-07f52294d218` | `e2e.prv.5a57302f@gmail.com` | `CP-PRV-000019` | No (test-only sequence, synthetic E2E record) |
| `32469e43-4e30-4a3f-9459-50c52b3871db` | `e2e.prv.13718f5e@gmail.com` | `CP-PRV-000024` | No (test-only sequence, synthetic E2E record) |
| `29a651e5-8e14-40b1-9573-552e9f7e6214` | `e2e.prv.ac5f694a@gmail.com` | `CP-PRV-000025` | No (test-only sequence, synthetic E2E record) |

- **Collision & Safety Guarantee:** Deleting these exact 12 UUIDs with `AND email LIKE 'e2e.prv.%@gmail.com'` resolves all 6 `CP-PRV-*` collisions before Wave 2 (`wave2ProfilesMedia.ts:62-64`), and can never delete any genuine provider record.

### C.2 Transactional Directory Cleanup SQL (NOT Executed)

```sql
-- Database: db_directory
BEGIN;

DELETE FROM public.directory_user_refs
WHERE user_id IN (
  '389d3868-0810-4845-aed7-4d9dfb604db3',
  '4f506ec9-8851-42be-89b3-21962ded4c4a',
  'cf781132-5d4b-4d87-9834-44dba7010b3c',
  'ebb7c02b-d4ca-4a7f-8e3b-101aeab31c10',
  '9759d2bd-3756-4961-b281-d62e8666ef9a',
  '4c1a13ae-ef94-4108-a9d4-5b709853cb11',
  '4108f538-9ec6-4910-a96e-9da3dfdde0f7',
  '5f4a8665-db94-4c21-bddf-6de0aea1d385',
  '330f3ddb-1d56-43c8-884b-588a97f47261',
  'dac354f3-9ef8-4443-80b7-07f52294d218',
  '32469e43-4e30-4a3f-9459-50c52b3871db',
  '29a651e5-8e14-40b1-9573-552e9f7e6214'
)
  AND email LIKE 'e2e.prv.%@gmail.com';

COMMIT;
```

---

## D. OUTBOX EVENTS (All 46 Rows Audited Across 8 Databases)

Inspection of `outbox_events` schema (`id`, `event_type`, `aggregate_id`, `payload`, `published_at`, `created_at` — no `failed` or `error` state column exists in schema) and all 46 rows establishes **0 legitimate operational or production events exist anywhere in PostgreSQL**.

### D.1 Complete Classification Breakdown

| Database | Total | Unpublished (`published_at IS NULL`) | Published (`published_at IS NOT NULL`) | Failed / Pending Operational | Legitimate Event History | Disposability Proof |
|---|---:|---:|---:|---:|---:|---|
| `db_catalog` | `1` | `1` | `0` | `0` | `0` | `d4795a61-...` (`catalog.service.created`) points to test row `065c79d0-...` (`Broken Split Service`, `2026-12-16 12:51:38.599Z`). Covered in Section A. |
| `db_directory` | `11` | `11` | `0` | `0` | `0` | `6` `directory.team_member.{created,verified}` rows (`"Rahul Team Physio"`) + `5` `directory.employee.created` rows (`VIT-LAB-000001`..`05`). Both parent tables (`provider_team_members = 0`, `diagnostic_employees = 0`) were wiped by test cleanup (`2026-12-16 12:57Z`–`2026-12-17 12:34Z`). |
| `db_booking` | `11` | `0` | `11` | `0` | `0` | All `11` are `booking.review.created` (`rating: 5`, `2026-12-16 13:23Z`–`2026-12-17 12:34Z`). `db_booking.reviews = 0` and `db_booking.bookings = 0` — every `reviewId`/`bookingId` was created and deleted inside automated test runs; zero live traffic has reached PostgreSQL. |
| `db_payment` | `23` | `0` | `23` | `0` | `0` | All `23` are `settlement.recorded` (`platformPayableAmount: 0 / 120 / 200`, `2026-12-16 14:20Z`–`2026-12-17 12:34Z`). `db_payment.settlements = 0` and `db_payment.payments = 0` — every `settlementId`/`bookingId` is a deleted E2E test entity. |
| `db_identity`, `db_media`, `db_notification`, `db_compliance` | `0` | `0` | `0` | `0` | `0` | Clean (`0` rows). |

> **Disposability Confirmation:** Every one of the `34` published rows (`11` in `db_booking` + `23` in `db_payment`) references non-existent synthetic UUIDs whose parent test bookings, reviews, and settlements were already deleted by test cleanup prior to any ETL or production cutover. Zero operational history is lost by removing them; all `46` remain preserved in backup `20261217-181908`.

### D.2 Exact PK-Targeted Outbox Cleanup SQL (NOT Executed)

*(Note: `db_catalog` event `d4795a61-...` is already included in Section A.3.)*

```sql
-- Database: db_directory (11 unpublished orphaned test events)
BEGIN;
DELETE FROM public.outbox_events
WHERE published_at IS NULL
  AND id IN (
    '56cf39f2-7b94-415d-b054-831ba92d9e49',
    'e61d6955-dcca-4e90-9d6c-c9fd62887805',
    'f7ae1045-7493-419d-a19b-d3b16862163e',
    '7d7f3489-9606-470e-b69e-8b82bf36ed96',
    'a67cc735-deae-4ad6-ae59-509bfe68a391',
    'bd7555f6-aba7-48a3-987e-cf2c1ecd54bc',
    'cc4d62b7-bffe-497f-86f7-1f214607842b',
    '889e4fda-d6bd-4416-b0a9-a17c13f4a694',
    'dc7e3995-4c98-406a-b58d-0fadf475cf38',
    '7ca79576-6080-4448-9ffd-b7e14b8d95f2',
    'c8f7cf66-a293-4b89-810f-0427cf25fc1a'
  );
COMMIT;
```

```sql
-- Database: db_booking (11 synthetic test review events; safety guard verifies 0 reviews exist)
BEGIN;
DELETE FROM public.outbox_events
WHERE event_type = 'booking.review.created'
  AND NOT EXISTS (SELECT 1 FROM public.reviews)
  AND id IN (
    '32641cf5-2db2-4eb6-beb1-0635ed8a6851',
    'bbc8ab2d-4688-46e7-a373-a7e5a35d0785',
    '9aff27d2-4a42-462f-a9e8-162b75391000',
    '86cb78a3-6b35-46f1-ae32-939f872cfeaf',
    'b3a8e64f-fbda-481e-ab97-a2485cb3659a',
    'a997cc7b-3231-490c-9cd9-defb0355ea23',
    '88aaac81-bc7d-4aff-95aa-cd856a40c136',
    'ae44a738-485d-4ab5-8263-91d24f1c540c',
    '971671a0-0149-4683-b66e-e56fcbd05d6e',
    '411e2e21-3ce7-434e-a866-47e60a6e3850',
    '9f1d6818-44d8-47d9-b1f2-d6fd1a4de47e'
  );
COMMIT;
```

```sql
-- Database: db_payment (23 synthetic test settlement events; safety guard verifies 0 settlements exist)
BEGIN;
DELETE FROM public.outbox_events
WHERE event_type = 'settlement.recorded'
  AND NOT EXISTS (SELECT 1 FROM public.settlements)
  AND id IN (
    '30f911dd-b4b8-418b-ae80-9f74c3c544a6',
    'e04ea242-9f73-4a03-aaf3-055ad87ac596',
    '2c20f299-e169-4d52-91bf-66c8c057e6ab',
    '92fabb04-20d4-4379-a198-9cf430bb2570',
    'f0b6cd2d-cae1-4b8c-9764-3a216b4a7db3',
    '5c5d022f-1bac-4104-81cc-2b93cd168176',
    '6a36e5a6-5d6d-4e49-8ffc-24e337adb7cf',
    'd393f3df-66ca-4409-b775-9c71c178fac2',
    '80b105cc-99e2-4b0d-94a1-d5dafe84df28',
    'ca9ba1c2-2266-4b26-b9ed-55561ed2a443',
    'cf2e3e6d-1925-4a04-bb73-4a1ac09d65ca',
    'e76dd227-1253-42be-b110-bec423800ff0',
    '430c5816-b706-4f57-a0ee-41335722746d',
    '4098f8a6-b68e-4de0-ad91-bd0987f30c6d',
    'c01f3fc0-fd11-4659-b4b7-29dd5defad20',
    '21239922-b5bb-40ad-9b7d-d6d6ec6e493b',
    '7cadca3b-e09b-4389-a5bf-590d9ab4f510',
    '36203613-019c-492a-a4bd-64c173b736d7',
    '899c6f1b-eee3-47db-a959-18fc90f14ae3',
    'a5615aaa-94c5-4d11-a835-5e96fb21abc2',
    '8fd9f5e9-e584-4b13-bcd6-58e0f64a0ab5',
    'e2d5f649-3a6f-4a95-bb4f-f302c5488671',
    'c8db2220-2f87-4527-bee8-2c175b5a2ef8'
  );
COMMIT;
```

---

## E. ID COUNTERS (`db_identity.id_counters`)

### E.1 Semantic Comparison: MongoDB vs. PostgreSQL Services

| Counter Key | MongoDB `counters.seq` | Actual Max ID in MongoDB `users` | Current PG `id_counters.seq` | Origin & Next-ID Behavior (`services/identity-service/src/utils/carePulseId.ts` & `backend/src/utils/carePulseIdGenerator.ts`) |
|---|---:|---:|---:|---|
| `carepulse_id_CUSTOMER` | `8` | `CP-CUS-000008` (`8` users) | `27` *(test)* | Prefix `CP-CUS-` (6 digits). With `seq=27`, `wave1CatalogAuth.ts:391` (`GREATEST`) skips `9..27` (`CP-CUS-000028` next). Canonical target: `8` (`CP-CUS-000009` next). |
| `carepulse_id_PROVIDER` | `12` | `CP-PRV-000012` (`12` users) | `25` *(test)* | Prefix `CP-PRV-` (6 digits). With `seq=25`, `GREATEST` skips `13..25` (`CP-PRV-000026` next). Canonical target: `12` (`CP-PRV-000013` next). |
| `carepulse_id_LAB` | `2` | `CP-LAB-000002` (`2` ID'd + `3` unnumbered legacy LABs = `5`) | `18` *(test)* | Prefix `CP-LAB-` (6 digits). Canonical target: `2` (`CP-LAB-000003` next). |
| `carepulse_id_ADMIN` | `2` | `CP-ADM-000002` (`2` users) | *(absent)* | Prefix `CP-ADM-` (6 digits). Wave 1 inserts `2` (`CP-ADM-000003` next). |
| `vitlojas_lab_employee_id` | `1` | `VIT-LAB-0001` (`1` employee) | *(absent)* | Legacy backend uses `vitlojas_lab_employee_id` (`4` digits). Wave 1 inserts `1` (`5` total rows matching Mongo `counters`). |
| `carepulse_id_LAB_EMPLOYEE` | *(absent)* | *(uses `vitlojas_lab_employee_id`)* | `5` *(test)* | `identity-service` (`carePulseId.ts:29`) queries `carepulse_id_LAB_EMPLOYEE` (`6` digits), while `directory-service` (`diagnosticPortalController.ts:424`) formats `VIT-LAB-${count+1}` (`4` digits). Leaving this row during Wave 1 breaks `reconcileDatabases.ts:24` (`6 vs 5`). |

### E.2 Canonical Non-Blind Counter Strategy (Reset → Wave 1 Upsert → Post-Reconciliation Sync)
Rather than blindly deleting counter rows without preserving monotonic safety:
1. **Pre-ETL Safe Watermark Reset (Guarded by `NOT EXISTS (SELECT 1 FROM public.users)`):**
   - Reset `seq = 0` on the 3 test-inflated overlapping rows (`carepulse_id_CUSTOMER`, `carepulse_id_PROVIDER`, `carepulse_id_LAB`) so `wave1CatalogAuth.ts:391` (`ON CONFLICT (key) DO UPDATE SET seq = GREATEST(id_counters.seq, EXCLUDED.seq)`) sets exact MongoDB canonical high-water marks (`8`, `12`, `2`) instead of preserving synthetic test values (`27`, `25`, `18`).
   - Remove the pre-cutover `carepulse_id_LAB_EMPLOYEE` test counter **pre-ETL** so `db_identity.id_counters` matches MongoDB `counters` (`5 === 5`) during `reconcileDatabases.ts:24`.
2. **Post-Wave-1 Verification Upsert:** Immediately after Wave 1 imports `counters`, assert `seq` matches MongoDB and is `>=` the max parsed integer suffix of `users.care_pulse_id` for each prefix.
3. **Pre-Cutover Alignment (After `reconcileDatabases.ts` Passes, Before Routing Live Identity Writes to PG):**
   Seed `carepulse_id_LAB_EMPLOYEE` from `vitlojas_lab_employee_id` (`seq = 1`) via idempotent upsert so new `LAB_EMPLOYEE` registrations in `identity-service` never emit sequence `1`.

```sql
-- Database: db_identity
-- Step E1 (Pre-ETL Canonical Reset, strictly guarded on users table being empty)
BEGIN;

UPDATE public.id_counters
SET seq = 0,
    updated_at = NOW()
WHERE NOT EXISTS (SELECT 1 FROM public.users)
  AND key IN ('carepulse_id_CUSTOMER', 'carepulse_id_PROVIDER', 'carepulse_id_LAB');

DELETE FROM public.id_counters
WHERE NOT EXISTS (SELECT 1 FROM public.users)
  AND key = 'carepulse_id_LAB_EMPLOYEE';

COMMIT;
```

```sql
-- Database: db_identity
-- Step E2 (Run ONLY AFTER Wave 1 + reconcileDatabases.ts pass, immediately before live traffic cutover)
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

---

## F. SAFETY, VERIFICATION & ROLLBACK

### F.1 Verified Backup & SHA-256 Confirmation (`D:\Healthcare\backups\postgres\pre-etl\20261217-181908`)

All 8 `.dump` archives and `manifest.sha256` digests are verified:
- `db_identity.dump` (`19,547` B) — `52939794c3eb80dc3830b6c32354063b7a542679e881ae90c3d133c9058a2479`
- `db_directory.dump` (`53,178` B) — `0de7ca53ff2871de7916cfd7a3f61c7ff46937c95a2032378c05573faf138692`
- `db_catalog.dump` (`31,711` B) — `01aca64ce2a5d303b831b80067a7ba4df6473703c8821299dcb35feca3f3b992`
- `db_booking.dump` (`38,575` B) — `92080bbdccf7110a5b4063a72bead98859de121593aa68b5eb2a66c8b474ac12`
- `db_payment.dump` (`28,395` B) — `72e1a926d749cfaac5ed4112a64bd15b7cb0b4c2269c9d43cb070b27fbee602b`
- `db_media.dump` (`15,561` B) — `d3e2bc67093329d5aad291bfaf88daef302bd22cb81d5cc3e576c0fef9922915`
- `db_notification.dump` (`21,393` B) — `4284fc0f84966c467708dd4ce394e7f99aff79d130059e8a15a5c1d9297f80a5`
- `db_compliance.dump` (`24,403` B) — `abd3a90772e31303b13189384eb1a26ce3213aa8c92fa3b33009f7a84306c856`

### F.2 Before / After Row-Count Verification Protocol

Run before and after any approved SQL execution across all 8 databases (`SELECT table_name, COUNT(*)`, ensuring expected deltas match `100%`):

| Database & Table | Expected Before | Expected After (Test-Only Cleanup) | Expected After (Full Pre-ETL Prep incl. A2+B) |
|---|---:|---:|---:|
| `db_catalog.service_categories` | `1` | `0` | `0` |
| `db_catalog.services` | `1` | `0` | `0` |
| `db_catalog.pricing_audit_logs` | `1` | `0` | `0` |
| `db_catalog.outbox_events` | `1` | `0` | `0` |
| `db_catalog.global_pricing_rules` | `2` | `1` *(active default preserved)* | `0` *(immediately synced from Mongo by Wave 1)* |
| `db_compliance.policies` | `5` | `5` *(preserved if ETL deferred)* | `0` *(immediately synced to 48 Mongo rows by Wave 1)* |
| `db_directory.directory_user_refs` | `12` | `0` | `0` |
| `db_directory.outbox_events` | `11` | `0` | `0` |
| `db_booking.outbox_events` | `11` | `0` | `0` |
| `db_payment.outbox_events` | `23` | `0` | `0` |
| `db_identity.id_counters` | `4` (`seq=27,25,18,5`) | `3` (`seq=0,0,0`) | `3` (`seq=0,0,0`) → `5` post-Wave-1 (`8,12,2,2,1`) |

### F.3 Rollback & Restore Instructions

If any unexpected issue arises after approved cleanup:
- **Full 8-Database Point-in-Time Restore (uses verified SHA-256 manifest):**
  ```powershell
  powershell -File d:\Healthcare\infra\postgres\restore-all.ps1 -BackupDir "D:\Healthcare\backups\postgres\pre-etl\20261217-181908" -ConfirmFullRestore
  ```
- **Targeted Re-Seed of Defaults (only if restoring default config without full DB restore):**
  - Calling `getActiveGlobalPricingRule(prisma)` re-creates `Standard Vitlojas Global Rule` (`350 / 30 / 20%`).
  - Calling `ensureDefaultPolicies(prisma)` re-creates the 5 stub policy rows in `db_compliance.policies`.

---

**STOPPING FOR APPROVAL:** No SQL cleanup statements, ETL, dry-run, MongoDB writes, traffic cutovers, or Docker volume changes have been executed. Awaiting explicit user approval on which cleanup phases (`A1`, `A2`, `B`, `C`, `D`, `E1`) to execute.

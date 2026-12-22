# VITLOJAS – PRE-ETL POSTGRESQL DATABASE HYGIENE REPORT

**Date:** 2026-12-17  
**Mode:** Strictly READ-ONLY Forensic Investigation  
**Databases Audited:** `db_catalog`, `db_compliance` (plus read-only row-count sanity scan across all 8 `db_*` PostgreSQL databases)  
**Target Rows Investigated:** 10 rows across 5 tables (`service_categories`: 1, `services`: 1, `global_pricing_rules`: 2, `pricing_audit_logs`: 1, `policies`: 5)

---

## Executive Summary

A read-only forensic inspection of all 10 pre-ETL rows currently present in `db_catalog` and `db_compliance` established that **zero production user, booking, or payment records exist in PostgreSQL**. Every row has `legacy_mongo_id = NULL` and originated from Phase 2 Milestone 4 / Remaining-Services test runs against the local Docker PostgreSQL container (`vitlojas-postgres`):

- **3 rows in `db_catalog` (+1 companion `outbox_events` row)** are **orphan test-fixture remnants** from a failed early test run of `services/catalog-pricing-service/tests/catalogPricingService.test.ts` on `2026-12-16T12:51:38Z` (`Lab Test_498352`, invalid service `Broken Split Service`, its `CREATE_SERVICE` audit log, and its unpublished `catalog.service.created` outbox event).
- **2 rows in `db_catalog.global_pricing_rules`** are **auto-seeded default pricing rules** (`Standard Vitlojas Global Rule`) lazily created by `getActiveGlobalPricingRule()` (`services/catalog-pricing-service/src/services/pricingEngine.ts:67-91`):
  - Row `80dbe9f9-ef06-4cc0-b326-8d9042de294a` (`is_active = false`) is a **stale/superseded duplicate** deactivated 50 ms after creation during a test mutation (`12:52:40Z`).
  - Row `f55b8e5d-73bf-474d-8e86-722c1f0bde04` (`is_active = true`) is a **legitimate active default global pricing rule** (`₹350` threshold, `₹30` visiting charge, `20%` commission), auto-seeded 7 minutes later (`12:59:33Z`).
- **5 rows in `db_compliance.policies`** are **auto-seeded default compliance policy stubs** inserted by `ensureDefaultPolicies()` (`services/compliance-support-service/src/services/policySeedService.ts:3-109`) during compliance tests on `2026-12-17T10:18:43Z` (with 1 row's `updated_at` touched at `11:29:38Z`).

### Key Risk Findings
1. **Direct Financial Reconciliation Impact (`compareFinancialTotals`):** **None (₹0.00)** — `db_booking` and `db_payment` business tables currently hold **0 rows**.
2. **Row-Count Reconciliation Impact (`reconcileDatabases.ts`):** **Will FAIL all 5 tables** unless handled before reconciliation, because `reconcileDatabases.ts` enforces strict `mongoCount === pgCount` via `SELECT COUNT(*)::int AS cnt FROM <table>` (producing `+1`, `+1`, `+2`, `+1`, and `+5` mismatches).
3. **Live Catalog & Policy Duplication Risk:**
   - Leaving `Broken Split Service` (`is_active = true`, `100 + 300 != 500`) pollutes live catalog responses with an invalid split service.
   - Leaving active auto-seed `Standard Vitlojas Global Rule` (`f55b8e5d-...`, `version = 1`) alongside an ETL-imported MongoDB active `GlobalPricingRule` creates two simultaneous `is_active = true` rows.
   - Leaving the 5 microservice stub policies (`customer-cancellation-policy`, `customer-refund-policy`, `provider-settlement-commission-policy`, `provider-conduct-otp-policy`, `lab-sample-collection-policy`) alongside the 47 canonical MongoDB policies (`backend/src/services/policySeedService.ts`) creates duplicate policy cards without hitting `policies_audience_slug_key` (because their slugs differ from MongoDB's slugs) and breaks exact `COUNT(*)` reconciliation (`+5`).

---

## 1. Complete Row Inventory (Primary Keys & Metadata)

### 1.1 `db_catalog.service_categories` (1 Row)

| Field | Value |
|---|---|
| **`id` (PK)** | `6c02369a-452a-44cf-b146-618e3f85b256` |
| `legacy_mongo_id` | `NULL` |
| `name` | `Lab Test_498352` |
| `slug` | `lab-test-498352` |
| `description` | `Automated test lab category` |
| `icon_name` | `FlaskConical` |
| `is_active` | `true` |
| `display_order` | `0` |
| `created_at` | `2026-12-16T12:51:38.389Z` |
| `updated_at` | `2026-12-16T12:51:38.389Z` |

### 1.2 `db_catalog.services` (1 Row)

| Field | Value |
|---|---|
| **`id` (PK)** | `065c79d0-dfee-482f-b1eb-9bacdd67f218` |
| `legacy_mongo_id` | `NULL` |
| `category_id` (FK) | `6c02369a-452a-44cf-b146-618e3f85b256` (`Lab Test_498352`) |
| `name` | `Broken Split Service` |
| `description` | `Must fail` |
| `base_price` / `original_price` / `discount_percent` | `500.00` / `625.00` / `20.00` |
| `test_category` | `NULL` |
| `visit_charge_type` / `visit_charge_amount` | `FREE` / `0.00` |
| `duration_minutes` | `45` |
| `service_modes_supported` | `{HOME_VISIT}` |
| `engagement_types_supported` | `{ONE_TIME,REGULAR_RECURRING}` |
| `is_active` | `true` |
| `commission_type` / `commission_value` | `INDEPENDENT` / `20.00` |
| `platform_commission` / `provider_payout` | `100.00` / `300.00` *(unreconciled: `100 + 300 = 400 != 500`)* |
| `pricing_effective_date` / `pricing_version` | `2026-12-16T12:51:38.580Z` / `1` |
| `created_at` / `updated_at` | `2026-12-16T12:51:38.588Z` / `2026-12-16T12:51:38.588Z` |

*(Child check: `db_catalog.service_plan_pricing` count = `0`.)*

### 1.3 `db_catalog.global_pricing_rules` (2 Rows)

| Field | Row 1 (Inactive Duplicate) | Row 2 (Active Default) |
|---|---|---|
| **`id` (PK)** | `80dbe9f9-ef06-4cc0-b326-8d9042de294a` | `f55b8e5d-73bf-474d-8e86-722c1f0bde04` |
| `legacy_mongo_id` | `NULL` | `NULL` |
| `rule_name` | `Standard Vitlojas Global Rule` | `Standard Vitlojas Global Rule` |
| `default_commission_type` / `value` | `PERCENTAGE` / `20.00` | `PERCENTAGE` / `20.00` |
| `free_visiting_threshold` / `default_visit_charge` | `350.00` / `30.00` | `350.00` / `30.00` |
| `weekly_discount_pct` / `monthly_discount_pct` | `5.00` / `8.00` | `5.00` / `8.00` |
| `is_active` | **`false`** | **`true`** |
| `version` | `1` | `1` |
| `updated_by_user_id` | `NULL` | `NULL` |
| `notes` | `Initial default global pricing rule` | `Initial default global pricing rule` |
| `created_at` | `2026-12-16T12:52:40.059Z` | `2026-12-16T12:59:33.833Z` |
| `updated_at` | `2026-12-16T12:52:40.109Z` | `2026-12-16T12:59:33.833Z` |

### 1.4 `db_catalog.pricing_audit_logs` (1 Row)

| Field | Value |
|---|---|
| **`id` (PK)** | `11fc5318-fcc2-4141-93e3-61b09aba83de` |
| `legacy_mongo_id` | `NULL` |
| `admin_id` | `3b4edf50-d21f-43b0-afdf-22adb5c458d1` *(ephemeral test UUID; `0` users in `db_identity.users`)* |
| `admin_name` / `admin_email` | `admin@vitlojas.in` / `admin@vitlojas.in` |
| `action` | `CREATE_SERVICE` |
| `target_type` / `target_id` | `SERVICE` / `065c79d0-dfee-482f-b1eb-9bacdd67f218` |
| `target_name` / `category_name` | `Broken Split Service` / `Lab Test_498352` |
| `old_values` | `{}` |
| `new_values` | `{"basePrice": 500, "originalPrice": 625, "providerPayout": 300, "discountPercent": 20, "platformCommission": 100}` |
| `reason` | `Created new healthcare service/test with pricing rules` |
| `version` / `ip_address` | `1` / `127.0.0.1` |
| `created_at` | `2026-12-16T12:51:38.597Z` |

### 1.5 `db_compliance.policies` (5 Rows)

*(Child check: `db_compliance.policy_acceptances` count = `0`.)*

| # | `id` (PK) | `legacy_mongo_id` | `audience` | `slug` | `title` | `category` | `version` | `is_active` | `bullets` | `created_at` | `updated_at` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `f3be6b16-46a7-4b35-90fb-5107a4e5299d` | `NULL` | `CUSTOMER` | `customer-cancellation-policy` | `Patient Cancellation Policy` | `Bookings & Cancellations` | `1.0` | `true` | `3` | `2026-12-17T10:18:43.057Z` | `2026-12-17T10:18:43.057Z` |
| 2 | `db470e02-9983-4454-9699-5c9b2050f455` | `NULL` | `CUSTOMER` | `customer-refund-policy` | `Patient Refund Policy` | `Payments & Refunds` | `1.0` | `true` | `2` | `2026-12-17T10:18:43.080Z` | `2026-12-17T10:18:43.080Z` |
| 3 | `e77955a6-f006-4534-a68b-1a603ecc4b19` | `NULL` | `PROVIDER` | `provider-settlement-commission-policy` | `Payment, Commission & Cash Settlement Policy` | `Payments & Settlements` | `1.0` | `true` | `2` | `2026-12-17T10:18:43.088Z` | `2026-12-17T10:18:43.088Z` |
| 4 | `c246170b-52c7-42f5-a429-2de859cfb09a` | `NULL` | `PROVIDER` | `provider-conduct-otp-policy` | `OTP Verification & Service Completion Policy` | `Service Operations` | `1.0` | `true` | `2` | `2026-12-17T10:18:43.098Z` | `2026-12-17T10:18:43.098Z` |
| 5 | `ea69fd4b-5551-4759-ab9f-256fef3ccb2b` | `NULL` | `LAB` | `lab-sample-collection-policy` | `Home Sample Collection & Staff Verification Policy` | `Diagnostics & Safety` | `1.0` | `true` | `2` | `2026-12-17T10:18:43.107Z` | `2026-12-17T11:29:38.509Z` |

---

## 2. Classification & Forensic Origin Analysis

| Table & Row(s) | Classification | Exact Code Provenance & Mechanism |
|---|---|---|
| `db_catalog.service_categories` (`6c02369a-...`)<br>`db_catalog.services` (`065c79d0-...`)<br>`db_catalog.pricing_audit_logs` (`11fc5318-...`) | **Test Data (Orphaned Negative-Test Remnants)** | Created by `services/catalog-pricing-service/tests/catalogPricingService.test.ts` (lines `96-152`) during a pre-fix run on `2026-12-16T12:51:38Z`:<br>1. Line `101` created category `Lab Test_${catSlugSuffix}` (`498352`) and added `catId` to `createdCatIds`.<br>2. Line `139` submitted `Broken Split Service` (`basePrice: 500`, `commissionType: 'INDEPENDENT'`, `platformCommission: 100`, `providerPayout: 300`). Before the validation fix was applied, `POST /api/v1/services` returned `201` (inserting the service, `pricing_audit_logs`, and an `outbox_events` row `d4795a61-a455-42e7-98a9-db8b490a7ce7` 2 ms later), causing line `152` (`assert.equal(badIndepRes.status, 400)`) to fail and jump directly to `finally`.<br>3. Because `Broken Split Service` was never pushed to `createdServiceIds`, `finally` (lines `279-288`) deleted the 3 valid panel services (`CBC`, `Sugar`, `Lipid`), missed `Broken Split Service` and its audit log (`targetId: 065c79d0-...`), and silently swallowed the FK deletion error on `Lab Test_498352` via `.catch(() => {})`. |
| `db_catalog.global_pricing_rules` Row 1 (`80dbe9f9-...`, `is_active = false`) | **Stale Auto-Seed Artifact (Deactivated by Test)** | Lazily auto-seeded at `12:52:40.059Z` by `getActiveGlobalPricingRule()` (`services/catalog-pricing-service/src/services/pricingEngine.ts:67-91`) during `POST /api/v1/pricing/preview` (`catalogPricingService.test.ts:155`), then deactivated 50 ms later (`12:52:40.109Z`) when line `186` created `'E2E Threshold Test 500'`. Because `priorActiveRules` (line `70`) was snapshotted before auto-seed occurred, `finally` deleted `'E2E Threshold Test 500'` and left Row 1 behind in `is_active = false` state. |
| `db_catalog.global_pricing_rules` Row 2 (`f55b8e5d-...`, `is_active = true`) | **Legitimate Auto-Seed Default Pricing Config** | Lazily auto-seeded 7 minutes later (`12:59:33.833Z`, coinciding with `gateway/tests/e2eMilestone4.test.ts`) by `getActiveGlobalPricingRule()` because no `is_active = true` rule existed. Holds canonical Vitlojas defaults (`₹350` threshold, `₹30` visiting charge, `20%` commission, `5%` weekly, `8%` monthly). |
| `db_compliance.policies` (All 5 rows) | **Legitimate Auto-Seed Default Policy Config** | Inserted by `ensureDefaultPolicies(prisma)` (`services/compliance-support-service/src/services/policySeedService.ts:3-109`) when `GET /api/v1/policies` ran during `services/compliance-support-service/tests/complianceSupportService.test.ts` on `2026-12-17T10:18:43Z` (and refreshed `lab-sample-collection-policy` at `11:29:38Z`). |

### Companion Non-Target Hygiene Observations (Read-Only Scan Across All 8 Databases)
For completeness before ETL starts, the read-only `COUNT(*)` scan across all `db_*` databases also detected the following test-generated metadata/outbox rows (all other business tables are at `0`):
- `db_catalog.outbox_events`: `1` row (`d4795a61-a455-42e7-98a9-db8b490a7ce7`, `catalog.service.created`, `aggregate_id = 065c79d0-dfee-482f-b1eb-9bacdd67f218` for `Broken Split Service`, `published_at = NULL`, `created_at = 2026-12-16 12:51:38.599+00`)
- `db_directory`: `directory_user_refs: 12`, `outbox_events: 11`
- `db_booking`: `outbox_events: 11`
- `db_payment`: `outbox_events: 23`
- `db_identity`: `id_counters: 4` (`carepulse_id_PROVIDER=25`, `carepulse_id_CUSTOMER=27`, `carepulse_id_LAB=18`, `carepulse_id_LAB_EMPLOYEE=5`)
- `db_media` & `db_notification`: `0` rows across all tables.

---

## 3. Migration Loader & Constraint Interaction Analysis (`wave1CatalogAuth.ts`)

All 5 target tables are loaded during **Wave 1** (`infra/migrations/src/waves/wave1CatalogAuth.ts`) using deterministic UUID mapping (`legacy_mongo_id`) and `ON CONFLICT (legacy_mongo_id) DO UPDATE / DO NOTHING`. Because all 10 existing PostgreSQL rows have **`legacy_mongo_id = NULL`**, **none** of them match an incoming MongoDB document on `ON CONFLICT (legacy_mongo_id)`.

| PostgreSQL Table | MongoDB Source Collection & Wave 1 Loader | Unique Indexes in PostgreSQL | Exact Interaction During Wave 1 ETL |
|---|---|---|---|
| `db_catalog.service_categories` | `servicecategories` (Wave 1) | `service_categories_pkey (id)`<br>`service_categories_legacy_mongo_id_key (legacy_mongo_id)`<br>`service_categories_name_key (name)`<br>`service_categories_slug_key (slug)` | `Lab Test_498352` / `lab-test-498352` will not collide with real Mongo categories on `name`/`slug`, nor on `legacy_mongo_id`. It remains as an extra active category row (`+1`). |
| `db_catalog.services` | `services` (Wave 1) | `services_pkey (id)`<br>`services_legacy_mongo_id_key (legacy_mongo_id)` | `Broken Split Service` has no unique constraint on `name`; Mongo services are inserted cleanly beside it, leaving `Broken Split Service` (`is_active = true`, unreconciled financial split) in the catalog (`+1`). |
| `db_catalog.global_pricing_rules` | `globalpricingrules` (Wave 1) | `global_pricing_rules_pkey (id)`<br>`global_pricing_rules_legacy_mongo_id_key (legacy_mongo_id)` | No unique constraint on `rule_name` or `is_active = true`. ETL inserts Mongo `globalpricingrules` beside existing rows (`+2`). If Mongo also has an `is_active = true` rule, **two active global rules will coexist**, creating ambiguity in `findFirst({ where: { isActive: true }, orderBy: { version: 'desc' } })`. |
| `db_catalog.pricing_audit_logs` | `pricingauditlogs` (Wave 1) | `pricing_audit_logs_pkey (id)`<br>`pricing_audit_logs_legacy_mongo_id_key (legacy_mongo_id)` | ETL inserts Mongo audit logs alongside `11fc5318-...` (`+1`). |
| `db_compliance.policies` | `policies` (Wave 1) | `policies_pkey (id)`<br>`policies_legacy_mongo_id_key (legacy_mongo_id)`<br>**`policies_audience_slug_key (audience, slug)`** | Inspection of `backend/src/services/policySeedService.ts` shows MongoDB's 47 canonical seed policies use `PATIENT`, `PROVIDER`, and `LAB` audiences with slugs such as `cancellation-policy`, `refund-policy`, `payment-and-settlement-policy`, `otp-verification-policy`, and `home-sample-collection-policy` — **all different `(audience, slug)` pairs** from the 5 PostgreSQL auto-seed rows (`CUSTOMER`+`customer-cancellation-policy`, `CUSTOMER`+`customer-refund-policy`, `PROVIDER`+`provider-settlement-commission-policy`, `PROVIDER`+`provider-conduct-otp-policy`, `LAB`+`lab-sample-collection-policy`).<br>**Result:** Wave 1 will normally **not** hit `23505` against MongoDB's 47 seeded policies (unless a custom Mongo policy happens to share one of those exact 5 `(audience, slug)` pairs, in which case `ON CONFLICT (legacy_mongo_id)` would NOT intercept `policies_audience_slug_key` and Wave 1 would fail with `23505`). Instead, Mongo's 47 + PG's 5 = **52 rows (`+5`)** and duplicate policy cards shown in UI/APIs. |

---

## 4. Impact on Post-ETL Row-Count and Financial Reconciliation

`infra/migrations/src/reconcileDatabases.ts` verifies migration completeness using two mechanisms:

1. **Row-Count Reconciliation (`SELECT COUNT(*)::int AS cnt FROM <table>`, `mongoCount === pgCount`):**
   Leaving these 10 rows as-is guarantees `countMismatches` failures on **all 5 tables**:
   - `db_catalog.service_categories`: `pgCount = mongoCount + 1` → **FAIL**
   - `db_catalog.services`: `pgCount = mongoCount + 1` → **FAIL**
   - `db_catalog.global_pricing_rules`: `pgCount = mongoCount + 2` → **FAIL**
   - `db_catalog.pricing_audit_logs`: `pgCount = mongoCount + 1` → **FAIL**
   - `db_compliance.policies`: `pgCount = mongoCount + 5` → **FAIL**

2. **Financial Reconciliation (`compareFinancialTotals`):**
   - **Direct `SUM()` impact: ₹0.00.** `compareFinancialTotals` reconciles `db_booking` (`bookings`) and `db_payment` (`payments`, `refunds`, `settlements`, `provider_wallets`). All financial/booking tables currently have **0 rows**.
   - **Indirect catalog / pricing risk:**
     - `Broken Split Service` has `base_price = 500.00`, `platform_commission = 100.00`, `provider_payout = 300.00` (a ₹100 reconciliation gap) and `is_active = true`. If ever quoted or booked post-cutover, it breaks commission reconciliation.
     - Active auto-seed `Standard Vitlojas Global Rule` (`f55b8e5d-...`, `is_active = true`, `version = 1`) coexisting with a Mongo-migrated active rule could miscalculate visiting thresholds or commissions if Mongo's rule has different values and `version <= 1`.

---

## 5. Recommended Safest Cleanup & Preservation Strategy

> **Important:** Zero rows have been deleted, updated, or backed up during this read-only investigation. Perform the **pre-ETL PostgreSQL backup (`pg_dump`) FIRST** once approved so even auto-seeded defaults are safely archived before any cleanup.

### Step A — Take Pre-ETL Snapshot Backup First
Execute the existing backup script across all 8 databases before modifying any pre-ETL row.

### Step B — Unconditional Cleanup of Pure Test Remnants (No Legitimate Config Lost)
Remove **only** the verified orphan test artifacts in dependency order (in a single transaction after backup):
1. `db_catalog.outbox_events`: delete `id = 'd4795a61-a455-42e7-98a9-db8b490a7ce7'` (`aggregate_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'`).
2. `db_catalog.pricing_audit_logs`: delete `id = '11fc5318-fcc2-4141-93e3-61b09aba83de'`.
3. `db_catalog.services`: delete `id = '065c79d0-dfee-482f-b1eb-9bacdd67f218'` (`Broken Split Service`).
4. `db_catalog.service_categories`: delete `id = '6c02369a-452a-44cf-b146-618e3f85b256'` (`Lab Test_498352` — must delete after `services` due to FK).
5. `db_catalog.global_pricing_rules`: delete `id = '80dbe9f9-ef06-4cc0-b326-8d9042de294a'` (stale `is_active = false` test-deactivated duplicate).

*(Also inspect `db_directory.directory_user_refs` (`12`), `db_directory/db_booking/db_payment` `outbox_events` (`45` total), and `db_identity.id_counters` (`4`) during pre-ETL cleanup approval so no unrelated test artifacts linger in staging.)*

### Step C — Conditional Handling of Legitimate Default Configuration (`global_pricing_rules` Row 2 & 5 `policies` Rows)
Before deciding whether to **preserve in-place** or **supersede with MongoDB records**, run a **read-only count check against MongoDB Atlas** for `globalpricingrules` and `policies`:

- **Scenario 1 (Expected — MongoDB already holds canonical `globalpricingrules` >= 1 and `policies` = 47):**
  - **MongoDB is the authoritative source.** If the 1 active PG rule (`f55b8e5d-...`) and 5 PG stub policies (`legacy_mongo_id IS NULL`) remain in PostgreSQL alongside MongoDB's imported records, `reconcileDatabases.ts` will fail (`+1` and `+5`), `global_pricing_rules` will have **two active rules**, and `policies` will expose **5 redundant stub policies** alongside the **47 canonical policies**.
  - **Recommended Action:** Because the mandatory pre-ETL `pg_dump` preserves them offline, delete `f55b8e5d-...` (`legacy_mongo_id IS NULL`) and the 5 `legacy_mongo_id IS NULL` auto-seed `policies` rows immediately prior to running Wave 1 ETL, **then verify right after Wave 1** that MongoDB imported the canonical `GlobalPricingRule` (`is_active = true`) and all `policies`. Additionally, ensure services (`catalog-pricing-service`, `compliance-support-service`) remain stopped during Wave 1 + reconciliation so lazy auto-seeders (`getActiveGlobalPricingRule`, `ensureDefaultPolicies`) do not recreate them mid-migration.

- **Scenario 2 (If MongoDB holds `0` documents in `globalpricingrules` or `policies`):**
  - **Preserve in-place!** Keep `f55b8e5d-73bf-474d-8e86-722c1f0bde04` (`Standard Vitlojas Global Rule`, `is_active = true`) and the **5 `db_compliance.policies` rows** in PostgreSQL so staging never operates with missing global pricing rules or zero active compliance policies. (Note: if `mongoCount === 0` and PG intentionally holds `1` / `5` fallback defaults, document that intentional baseline in `reconcileDatabases.ts` rather than deleting legitimate defaults.)

---

**Status:** Read-only investigation complete. Awaiting user approval before any backup, cleanup, or Milestone 5 ETL execution.

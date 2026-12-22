# VITLOJAS – WAVE 1 STAGING ETL EXECUTION REPORT

**Date:** 2026-12-17  
**Environment:** STAGING PostgreSQL (`vitlojas-postgres`, local Docker) ← READ-ONLY MongoDB Atlas (`healthcare_marketplace`)  
**Verified Pre-ETL Backup:** `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`ALL_CHECKSUMS_VERIFIED=True`)  
**Scope Executed:** Phase **A2** + **Wave 1 ETL ONLY** (`--wave=1 --reset-checkpoint`, task `c151f87d-b074-4c1e-a8a2-1dfa7d16d8a8/task-12614`, exit code `0`, duration `22s`)  
**Strictly Untouched:** MongoDB Atlas (read-only), Wave 2 & Wave 3 tables (`0` rows), production traffic, Docker volumes (`5/5` intact)

---

## 1. Pre-ETL Gate & Phase A2 Execution Log

| Step | Action | Result & Evidence |
|---|---|---|
| **1. Backup Verification** | Re-verified all 8 `.dump` files against `manifest.sha256` | **PASS** — `8/8` SHA-256 checksums matched (`ALL_CHECKSUMS_VERIFIED=True`). |
| **2. Service Isolation Check** | Confirmed `catalog-pricing-service` and `compliance-support-service` stopped | **PASS** — Only infra containers running (`vitlojas-postgres`, `vitlojas-redis`, `vitlojas-rabbitmq`, `vitlojas-rustfs`); zero Node microservice processes running. |
| **3. Phase A2 Execution (`db_catalog`)** | Transactional exact-PK delete (`BEGIN` → check `DELETE 1` → `COMMIT`):<br>`DELETE FROM public.global_pricing_rules WHERE id = 'f55b8e5d-73bf-474d-8e86-722c1f0bde04' AND is_active = true AND legacy_mongo_id IS NULL;` | **COMMITTED** (`DELETE 1` verified before `COMMIT`). |
| **4. Rule Removal Check** | `SELECT COUNT(*)::int AS remaining_global_pricing_rules FROM public.global_pricing_rules;` | **`0` rows remaining** before Wave 1 start. |

---

## 2. Wave 1 ETL Execution Counts (`--wave=1 --reset-checkpoint`)

Wave 1 ran via `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=1 --reset-checkpoint`:

| # | MongoDB Collection | Target Staging Table | Imported / Upserted | Skipped Records | Failed Records | Notes |
|---:|---|---|---:|---:|---:|---|
| 1 | `servicecategories` | `db_catalog.service_categories` | `6` | `0` | `0` | Deterministic UUID + `ON CONFLICT (legacy_mongo_id)` |
| 2 | `services` | `db_catalog.services` (+ `service_plan_pricing`) | `166` *(+`2` plan pricing rows)* | `0` | `0` | Embedded `planPricing` expanded into `2` child rows |
| 3 | `globalpricingrules` | `db_catalog.global_pricing_rules` | `1` | `0` | `0` | Canonical `Standard Vitlojas Global Rule` (`6af845c3016f4ad5dc823610`) |
| 4 | `categorypricingconfigs` | `db_catalog.category_pricing_configs` | `0` | `0` | `0` | Empty collection in MongoDB (`0` source docs) |
| 5 | `pricingauditlogs` | `db_catalog.pricing_audit_logs` | `13` | `0` | `0` | All `admin_id` references matched `db_identity.users` |
| 6 | `coupons` | `db_catalog.coupons` | `0` | `0` | `0` | Empty collection in MongoDB (`0` source docs) |
| 7 | `cancellationpolicies` | `db_payment.cancellation_policies` | `0` | `0` | `0` | Empty collection in MongoDB (`0` source docs) |
| 8 | `users` | `db_identity.users` | `28` | `0` | `0` | Two-pass load across all `5` active roles (`0` missing `legacy_mongo_id`) |
| 9 | `counters` | `db_identity.id_counters` | `5` | `0` | `0` | Exact parity (`ADMIN=2`, `CUSTOMER=8`, `LAB=2`, `PROVIDER=12`, `vitlojas_lab_employee_id=1`) |
| 10 | `policies` | `db_compliance.policies` | `48` | `0` | `0` | **`47` canonical active** (`13` `PATIENT`, `17` `PROVIDER`, `17` `LAB`) + `1` inactive `LAB` policy |
| 11 | `authotps` | *(Ephemeral Redis TTL audit only)* | `0` *(read-only audit)* | `N/A` | `0` | `0` active OTP documents in MongoDB; intentionally not persisted in SQL |

*Note: Collections owned by Wave 2 (`documents`, `customerprofiles`, `providerprofiles`, `labprofiles`, `clinicprofiles`, `providerteammembers`, `diagnosticemployees`, `invites`, `auditlogs`) and Wave 3 (`bookings`, `settlements`, `complaints`, `supportchatsessions`, `notifications`, `policyacceptances`, etc.) were intentionally untouched (`0` PG rows across `db_directory`, `db_booking`, `db_media`, `db_notification`, and remaining Wave 2/3 tables).*

---

## 3. Canonical Rule, Policies, Counters & Referential Integrity Verification

### 3.1 Canonical Global Pricing Rule Imported (`db_catalog.global_pricing_rules`)
- **`id`:** `1c46a8a4-5a34-515a-b1cf-23ed2a31692d`
- **`legacy_mongo_id`:** `6af845c3016f4ad5dc823610`
- **`rule_name`:** `Standard Vitlojas Global Rule` (`version = 1`, `is_active = true`)
- **Parameters Verified:** `default_commission_type = PERCENTAGE`, `default_commission_value = 20.00`, `free_visiting_threshold = 350.00`, `default_visit_charge = 30.00`, `weekly_discount_pct = 5.00`, `monthly_discount_pct = 8.00`

### 3.2 Compliance Policies Verified (`db_compliance.policies`)
- `PATIENT` (`is_active = true`): `13` (`missing_mongo_id = 0`)
- `PROVIDER` (`is_active = true`): `17` (`missing_mongo_id = 0`)
- `LAB` (`is_active = true`): `17` (`missing_mongo_id = 0`)
- `LAB` (`is_active = false`): `1` (`test-dynamic-policy-1795078577`, `missing_mongo_id = 0`)
- **Total Active Canonical Policies:** **`47`** | **Total Migrated:** **`48`**

### 3.3 Users, ID Counters & Foreign Keys (`db_identity` & `db_catalog`)
- **`db_identity.users` Breakdown (`28` total, `0` missing `legacy_mongo_id`):**
  - `CUSTOMER`: `8` (`max_cp_id = CP-CUS-000008`)
  - `PROVIDER`: `12` (`max_cp_id = CP-PRV-000012`)
  - `LAB`: `5` (`max_cp_id = CP-LAB-000002`)
  - `LAB_EMPLOYEE`: `1` (`max_cp_id = VIT-LAB-0001`)
  - `ADMIN`: `2` (`max_cp_id = CP-ADM-000002`)
- **`db_identity.id_counters` Parity (`5` rows):**
  - `carepulse_id_ADMIN = 2`, `carepulse_id_CUSTOMER = 8`, `carepulse_id_LAB = 2`, `carepulse_id_PROVIDER = 12`, `vitlojas_lab_employee_id = 1`
- **Referential Integrity Checks:**
  - `db_catalog.services` missing `category_id` (`LEFT JOIN service_categories`): **`0` orphans** (`166/166` valid).
  - `db_catalog.service_plan_pricing` missing `service_id`: **`0` orphans** (`2/2` valid).
  - `db_catalog.pricing_audit_logs` unresolved `admin_id` against `db_identity.users`: **`0` unresolved** (`13/13` valid).

---

## 4. Exact Wave 1 Row-Count & Data-Integrity Reconciliation

Direct live count comparison across all `10` Wave 1 PostgreSQL tables vs MongoDB Atlas (`0` mismatches):

| MongoDB Collection | PostgreSQL Table | MongoDB Count | Staging PG Count | Status |
|---|---|---:|---:|---|
| `servicecategories` | `db_catalog.service_categories` | `6` | `6` | **MATCH** |
| `services` | `db_catalog.services` | `166` | `166` | **MATCH** |
| `globalpricingrules` | `db_catalog.global_pricing_rules` | `1` | `1` | **MATCH** |
| `categorypricingconfigs` | `db_catalog.category_pricing_configs` | `0` | `0` | **MATCH** |
| `pricingauditlogs` | `db_catalog.pricing_audit_logs` | `13` | `13` | **MATCH** |
| `coupons` | `db_catalog.coupons` | `0` | `0` | **MATCH** |
| `cancellationpolicies` | `db_payment.cancellation_policies` | `0` | `0` | **MATCH** |
| `users` | `db_identity.users` | `28` | `28` | **MATCH** |
| `counters` | `db_identity.id_counters` | `5` | `5` | **MATCH** |
| `policies` | `db_compliance.policies` | `48` | `48` | **MATCH** |

*(Full 33-collection `npm run reconcile` check is reserved until after Waves 2 & 3 complete, because Wave 2/3 tables remain intentionally empty at `0`.)*

---

## 5. `₹350` Visiting-Charge Threshold Verification

Executed read-only verification via `services/catalog-pricing-service/src/services/pricingEngine.ts` (`calculateSmartPrice`) reading the newly migrated `db_catalog.global_pricing_rules` row (`1c46a8a4-5a34-515a-b1cf-23ed2a31692d`, `freeVisitingThreshold = 350`, `defaultVisitCharge = 30`):

| Test Scenario | Input Subtotal | Expected Behaviour | Observed Output | Status |
|---|---:|---|---|---|
| **Boundary: Exactly `₹350` (`PAID` items)** | `₹350` | Visiting charge applies (`₹30`), `visitingChargeWaived = false`, payable `₹380` | `visitingCharges = 30`, `visitingChargeWaived = false`, `finalPayableAmount = 380` (`Subtotal <= ₹350 (Visiting Charges: ₹30)`) | **PASS** |
| **Boundary: Above `₹350` (`₹351`, `PAID` items)** | `₹351` | Visiting charge FREE (`₹0`), `visitingChargeWaived = true`, payable `₹351` | `visitingCharges = 0`, `visitingChargeWaived = true`, `finalPayableAmount = 351` (`Subtotal > ₹350 (FREE Visiting Charges)`) | **PASS** |
| **Real Migrated Tests (`SGOT` ₹120 + `TRIGLYCERIDES` ₹200)** | `₹320` | Migrated `lab-test` items (`146` rows) have `visit_charge_type = 'FREE'` from MongoDB | `visitingCharges = 0`, `visitingChargeWaived = true`, `finalPayableAmount = 320` *(matches legacy `bookingController.ts:300` `FREE` override; description label note below)* | **OBSERVED** |

---

## 6. Remaining Blockers & Pre-Wave-2 / Pre-Cutover Notes

1. **Wave 2 Data & Media Anomalies Identified in Read-Only Audit (Already Tracked for Wave 2):**
   - `documentsWithoutUser = 12` (of `43` `documents` in MongoDB) — confirm Wave 2 handles nullable `userId` on those `12` document records cleanly without failing non-null constraints or silent drops.
   - `mixedLabIdsNormalized = 1` (`unresolvedLabRefs = 0`) — Wave 3 booking normalization will resolve `labId` cleanly once `lab_profiles` load in Wave 2.
   - File migration (`migrate:files` to RustFS for `57` documents and `8` reports; `0` invalid magic bytes) has **not** been run yet (part of Wave 2 / Media phase).
2. **Pre-Cutover Counter Key Alignment (`Phase E2`):**
   - Wait until **after** Wave 2 + Wave 3 + full `reconcileDatabases.ts` (`5 === 5` counter count parity passes) before running **Phase E2** (`carepulse_id_LAB_EMPLOYEE` upsert from `vitlojas_lab_employee_id = 1`) for `identity-service/src/utils/carePulseId.ts`.
3. **Minor Pricing Description Observation on Migrated `FREE` Lab Tests:**
   - All `146` migrated `lab-test` rows carry `visit_charge_type = 'FREE'` from MongoDB (`bookingController.ts:300`), so `allTestsFree` waives visiting charges under `₹350` just like the monolith, though `pricingEngine.ts:390-393` formats the rule description as `"Subtotal > ₹350 (FREE Visiting Charges)"` when waived via `allTestsFree`. Functional calculations (`₹0`) match the monolith.

---

**Wave 1 Status:** **COMPLETE & RECONCILED (`10/10` Wave 1 SQL tables `100%` matched, `0` failed records, `0` skipped SQL records).**  
**Awaiting separate user approval before executing Wave 2 ETL / media migration.**

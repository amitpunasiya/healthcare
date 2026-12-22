# VITLOJAS – WAVE 3 ORPHAN REMEDIATION REPORT

**Date:** 2026-12-17  
**Reference Audit:** `vitlojas-wave3-readiness-audit.md`  
**Scope Executed:** ETL Loader & Reconciliation Code Guards + In-Memory Regression Tests (`91 PASSED, 0 FAILED`)  
**Strictly Preserved (Untouched):** Staging PostgreSQL (`Wave 1/2` intact, `Wave 3 = 0`), MongoDB Atlas (`0` writes), Docker volumes (`5/5`), legacy `backend/`, production traffic, `Phase E2`

---

## 1. Files Modified

| File | Exact Changes Implemented |
|---|---|
| `infra/migrations/src/waves/wave3Transactions.ts` | 1. **Exported `resolveSettlementPaymentLink(...)` & updated `settlements` loader:** Dynamically checks `information_schema.columns` (`is_nullable`) on `db_payment.settlements.payment_id` and queries existing `payments(id)`. For settlements referencing missing `payments`, nulls `payment_id = NULL` **only if nullable** (throws if `NOT NULL`), emits structured `[WARN][Wave3][settlements]` log, preserves both settlement records (`gross = ₹800.00`, `netEarning = ₹320.00`, `openCashDue = ₹0.00`), and updates `ON CONFLICT (legacy_mongo_id) DO UPDATE SET payment_id = EXCLUDED.payment_id, ...`.<br>2. **Exported `partitionPolicyAcceptances(...)` & updated `policyacceptances` loader:** Cross-checks `pa.policyId` against valid `policies` (`MongoDB` + `db_compliance.policies`), quarantines the `12` orphaned records referencing deleted `policyId`s with structured `[QUARANTINE][Wave3][policyacceptances]` logs (printing Mongo `_id`, `reason`, `userId`, `policyId`, `policySlug`, `policyVersion`), and imports strictly the `52` valid-FK records.<br>3. **Updated `notifications` loader:** Cross-checks `userId` (`users`) and `bookingId` (`bookings`) read-only, preserves **all `34` notification records** (`0` discarded), and logs `[WARN][Wave3][notifications] Preserving record with orphan reference` for each of the `10` orphan-reference rows. |
| `infra/migrations/src/reconcileDatabases.ts` | 1. **Exported `computeValidPolicyAcceptanceParity(...)`:** Reconciles `db_compliance.policy_acceptances` against valid-FK MongoDB `policyacceptances` (`Expected = 52 / 52`), while visibly reporting `rawMongo = 64` and `quarantinedOrphanPolicyRefs = 12`.<br>2. **Notification Orphan Telemetry:** Preserves exact `34 === 34` count parity while computing and displaying `[WARNING: 10 preserved record(s) carry orphan user/booking refs]`. |
| `infra/migrations/tests/migrationFoundation.test.ts` | Added Section **6B (`Wave 3 Orphan Remediation Regression Tests`)** using isolated in-memory mocked `Db` and `DomainPgPools` (zero live PostgreSQL/MongoDB writes), verifying all requirements (`C` & `D`) below. |

---

## 2. Safeguard Details by Domain

### A. Settlements (`db_payment.settlements`)
- **Schema Verified:** `payment_id` is nullable (`uuid`) with `settlements_payment_id_fkey` (`ON UPDATE CASCADE ON DELETE SET NULL`).
- **Behavior Verified:** Runtime query confirms `is_nullable = 'YES'` before nulling missing `paymentId`s; throws immediately if a target schema has `payment_id NOT NULL`. Both MongoDB settlements (`STL-1794760603059-8627` & `STL-1794760843229-7644`) retain exact financial fields (`grossAmount = 400 + 400 = ₹800.00`, `platformCommission = 0 + 80 = ₹80.00`, `netEarning = 0 + 320 = ₹320.00`, `openCashDue = ₹0.00`).

### B. Policy Acceptances (`db_compliance.policy_acceptances`)
- **Behavior Verified:** `partitionPolicyAcceptances` quarantines the `12` records whose `policyId` was deleted in MongoDB (`3` superseded v1.0 `PROVIDER` acceptances + `9` deleted `test-community-policy-*` acceptances) without touching MongoDB, logs all skipped `_id`s and exact reason (`ORPHAN_POLICY_REFERENCE_DELETED_IN_MONGO`), imports all `52` valid acceptances cleanly without `23503`, and `reconcileDatabases.ts` expects `52/52` valid-FK parity.

### C. Notifications (`db_notification.notifications`)
- **Behavior Verified:** All `34` notifications (`24` linked + `10` carrying deleted `userId`/`bookingId` refs from `2026-11-15/16`) are preserved in `db_notification.notifications`, with structured warnings logged for every one of the `10` orphan references and in `reconcileDatabases.ts`.

---

## 3. Test & Validation Results

- **Command Run:** `npm --prefix d:\Healthcare\infra\migrations test` (`task-12789`, duration `41s`, exit code `0`)
- **Total Assertions:** **`91 PASSED, 0 FAILED`**
  - `resolveSettlementPaymentLink`: verified valid UUID preservation, nullable `payment_id = NULL` on missing payment, and `NOT NULL` safety throw.
  - Mocked end-to-end `runWave3TransactionsAndSupport`:
    - `settlements = 2` (`all payment_id = null`, `0` FK errors, `gross = 800`, `net = 320`, `openCashDue = 0`)
    - `policyacceptances = 52` (`12` quarantined with `[QUARANTINE]` logs, `0` simulated `policy_acceptances_policy_id_fkey` errors)
    - `notifications = 34` (all `34` inserted, `10` `[WARN]` logs emitted)
    - Retry (`resume = true`) & non-resumed `ON CONFLICT` re-run (`resume = false`): exact idempotent counts (`2`, `52`, `34`) with zero duplicates.
  - `computeValidPolicyAcceptanceParity`: verified `totalRaw = 64`, `validFkCount = 52`, `quarantinedOrphanCount = 12`.
  - Prisma validation (`npm run prisma:validate-all`): **`8/8` service schemas passed**.
  - TypeScript compiler (`npx tsc --noEmit` inside `infra/migrations`): **`0` errors**.

---

## 4. Post-Test Staging Integrity Check (Read-Only)

Verified live PostgreSQL counts remain completely unchanged (`0` Wave 3 writes):
- **Wave 1 & 2 Intact:** `users = 28`, `id_counters = 5` (`Phase E2` untouched), `services = 166`, `global_pricing_rules = 1`, `directory_user_refs = 28`, `customer_profiles = 8`, `provider_profiles = 11`, `lab_profiles = 5`, `documents = 43`, `policies = 48`.
- **Wave 3 Empty (`0` writes):** `bookings = 0`, `settlements = 0`, `notifications = 0`, `policy_acceptances = 0`.

---

**STOPPED — Ready for separate user approval before executing `--wave=3` ETL and full 33-collection + financial reconciliation.**

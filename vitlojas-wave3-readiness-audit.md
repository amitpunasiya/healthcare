# VITLOJAS – WAVE 3 READ-ONLY PRE-FLIGHT READINESS AUDIT

**Date:** 2026-12-17  
**Mode:** Strictly READ-ONLY Audit (Zero ETL execution, zero PG/Mongo writes, zero Docker volume changes, zero traffic changes, legacy `backend/` preserved)  
**Baseline Reports Verified:** `vitlojas-wave1-etl-execution-report.md`, `vitlojas-wave2-etl-execution-report.md`, `vitlojas-wave2-final-safety-report.md`, `vitlojas-phase2-final-remediation-report.md`

---

## Overall Verdict: **CONDITIONAL / BLOCKED BY 2 HARD FOREIGN-KEY ANOMALIES IN MONGODB SOURCE DATA**

Unmodified execution of `wave3Transactions.ts` (`--wave=3`) **would fail** in PostgreSQL on two hard foreign-key constraints (`23503`), even though `bookings` (`6`), `complaints` (`6`), `supportchatsessions` (`5`), `notifications` (`34`), and all Wave 1/Wave 2 foundations pass cleanly:

| Check # | Priority Audit Check | Status | Summary Finding |
|---:|---|---|---|
| **1** | **Bookings Migration Readiness** (`6` docs) | **PASS** | `6/6` bookings (`₹2,085.00` total) have valid `customerId`, `createdById`, `providerId`, `categoryId`, `serviceId`, child items/responses/history/tracking, and `CP-20261116-8987` lab ID resolution (`NORMALIZED_FROM_USER_ID`). |
| **2** | **Payments & Transaction References** (`0` docs) | **PASS** | MongoDB `payments = 0`; `db_payment.payments = 0`. Clean (`2` stale `paymentId` pointers sit inside `settlements`, caught in Check #4). |
| **3** | **Refunds & Cancellation Relationships** (`0` docs) | **PASS** | `refunds = 0`, `cancellationpolicies = 0`, `0` orphan refunds; cancelled bookings (`CP-20261116-8987`, `CP-20261119-8957`) map cleanly. |
| **4** | **Settlements & Cash-Payment Records** (`2` docs) | **BLOCKED** | Both `settlements` (`RAZORPAY`, `2026-11-15`) reference **deleted** `paymentId`s (`6af9df9adbf4126361154e7a`, `6af9e08bdf459955ddae21ab`) while `payments = 0`. `db_payment.settlements` enforces `FOREIGN KEY (payment_id) REFERENCES payments(id)` → **PostgreSQL `23503` FK error** unless `wave3Transactions.ts` nulls missing `payment_id`s. |
| **5** | **Diagnostic Reports & Lab References** (`0` docs) | **PASS** | `diagnosticreports = 0` (`vitlojas-reports` RustFS bucket = `0` objects); `mixedLabIdsNormalized = 1` resolves to `09a7a630-05ba-5bad-926d-84b538d74806` (`0` unresolved lab refs). |
| **6** | **Financial Reconciliation Baseline (`NUMERIC(12,2)`)** | **BLOCKED *(Pending #4)*** | MongoDB baseline: `bookingsTotalAmount = ₹2,085.00`, `platformCommission = ₹415.00`, `providerAmount = ₹1,670.00` (`415+1670 = 2085`); `settlementsGross = ₹800.00`, `settlementsNetEarning = ₹320.00`, `openCashDue = ₹0.00`. Blocked only because #4 prevents loading the `2` `settlements` (`₹320.00` delta) unless fixed. |
| **7** | **Duplicate IDs & Foreign-Key Dependencies** | **BLOCKED** | **Hard FK Blocker A:** `settlements_payment_id_fkey` (`2` stale `paymentId`s). **Hard FK Blocker B:** `policy_acceptances_policy_id_fkey` (**`12` of `64`** `policyacceptances` point to `policyId`s deleted from `policies`). **Non-blocking warning:** `10/34` `notifications` point to deleted `userId`/`bookingId`s (`0` SQL FK errors). |
| **8** | **MongoDB → PostgreSQL Row-Count Parity** | **BLOCKED *(Pending #4 & #7)*** | `bookings (6)`, `complaints (6)`, `supportchatsessions (5 + 27 msgs)`, `notifications (34)`, and `7` empty collections project `100%` parity; `settlements (2)` and `policy_acceptances (12/64)` require remediation before running Wave 3 + `npm run reconcile`. |
| **9** | **Existing Wave 1 & Wave 2 Data Integrity** | **PASS** | Live PG verification confirms exact Wave 1 & Wave 2 counts intact (`users=28`, `counters=5`, `cats=6`, `svcs=166`, `rules=1`, `audits=13`, `policies=48`, `refs=28`, `cust=8`, `prov=11`, `lab=5`, `tm=1`, `emp=1`, `docs=43`). |
| **10** | **Backup & Rollback Readiness** | **PASS** | `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` re-verified (`BACKUP_8_SHA256_OK=True`), `restore-all.ps1` intact, `5/5` Docker volumes intact, MongoDB untouched. |
| **11** | **API Compatibility (Website, Admin & Mobile)** | **PASS** | Verified in `vitlojas-phase2-final-remediation-report.md`: `₹350` threshold parity (`>350` FREE), all missing endpoints mounted, multi-platform builds & E2E suites verified (`0` code FAILs; gateway/microservices stopped during ETL). |
| **12** | **Phase E2 Deferral Verified** | **PASS** | `db_identity.id_counters` holds exact `5` MongoDB counters (`carepulse_id_ADMIN=2`, `CUSTOMER=8`, `LAB=2`, `PROVIDER=12`, `vitlojas_lab_employee_id=1`); `carepulse_id_LAB_EMPLOYEE` remains absent. |

---

## Detailed Findings & Remediation Options (Report-Only; No Code/DB Modified)

### 1. Bookings (`6` Docs) — **PASS**
- All `6` bookings load cleanly with valid Wave 1/Wave 2 FKs (`missingItemSvcs = 0`, `missingRespProvs = 0`, `0` missing `parentBookingId` / `assignedEmployeeId` / `assignedTeamMemberId`):
  - `CP-20261116-8987` (`6afae4d80e5e33744613a4c1`): `CANCELLED`, `HOME_VISIT`, `ONE_TIME`, `₹400.00` (`platformFee = ₹80.00`, `providerAmount = ₹320.00`), `4` `items`, `2` `statusHistory`, `liveTracking = true`, `labId` (`6afad62290a163edc84c680c` → normalized to `09a7a630-05ba-5bad-926d-84b538d74806` / Indore Central Pathology & Diagnostics).
  - `CP-20261119-2712`, `CP-20261119-4200`, `CP-20261119-9280`: `NO_PROVIDER_FOUND`, `HOME_VISIT`, `₹337.00` each (`platformFee = ₹67.00`, `providerAmount = ₹270.00`).
  - `CP-20261119-8957`: `CANCELLED`, `HOME_VISIT`, `₹337.00` (`1` provider response, `4` status history).
  - `CP-20261119-2387`: `ACCEPTED`, `HOME_VISIT`, `₹337.00` (`1` provider response, `3` status history).

### 2. Hard Blocker A — `settlements` (`2` Docs, `settlements_payment_id_fkey`) — **BLOCKED**
- **Exact Constraint in `db_payment`:**
  `"settlements_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES payments(id) ON UPDATE CASCADE ON DELETE SET NULL` (`payment_id` is nullable).
- **Exact MongoDB Orphan Records:**
  1. `_id = 6af9df9bdf459955ddae2126` (`STL-1794760603059-8627`, `RAZORPAY`, `PENDING`, `gross = ₹400.00`, `platformCommission = ₹0.00`, `netEarning = ₹0.00`) → references deleted `paymentId = 6af9df9adbf4126361154e7a`, deleted `bookingId = 6af9df9adbf4126361154e79`, deleted `entityUserId = 6af9df99dbf4126361154e76`.
  2. `_id = 6af9e08bdf459955ddae21c4` (`STL-1794760843229-7644`, `RAZORPAY`, `PENDING`, `gross = ₹400.00`, `platformCommission = ₹80.00`, `netEarning = ₹320.00`) → references deleted `paymentId = 6af9e08bdf459955ddae21ab`, deleted `bookingId = 6af9e089df459955ddae2161`, deleted `entityUserId = 6af9e0887d868c70238138c6`.
- **Why Wave 3 Blocks:** `wave3Transactions.ts:482,502` passes non-null `payId` into `settlements.payment_id` even though `db_payment.payments` has **`0` rows**.
- **Recommended Safe Fix (MongoDB Untouched):** Update `wave3Transactions.ts` (`settlements` loader) to validate `payId` against the loaded `payments` ID set (`validPaymentIdSet.has(payId) ? payId : null`), preserving both settlement rows (`2 === 2`), preserving exact financial sums (`netEarning = ₹320.00`, `gross = ₹800.00`), and honoring `ON DELETE SET NULL` semantics. *(Cash settlement `payment.paidAt + 24h` rule is unaffected because both settlements are `RAZORPAY` with `0` cash due.)*

### 3. Hard Blocker B — `policyacceptances` (`12` of `64` Docs, `policy_acceptances_policy_id_fkey`) — **BLOCKED**
- **Exact Constraint in `db_compliance`:**
  `"policy_acceptances_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES policies(id) ON UPDATE CASCADE ON DELETE CASCADE` (`policy_id` is **`NOT NULL`**).
- **Exact MongoDB Breakdown (`64` total):**
  - **`52` records** match existing migrated `policies` (`48` rows in `db_compliance.policies`).
  - **`12` records** point to **deleted** MongoDB `policyId`s (`matchingCurrentPolicyByAudienceSlug = null` for all `12`):
    - **`3` superseded v1.0 `PROVIDER` acceptances** (`userId = 6afd4e3fa474a7257a63a186`, `acceptedAt = 2026-11-19T08:03:19Z`): `payment-and-commission-policy` (`6afea356ebf2572722046bdd`), `provider-complaints-and-disputes-policy` (`6afea356ebf2572722046bef`), `cash-collection-and-settlement-policy` (`6afea356ebf2572722046bf5`).
    - **`9` deleted dynamic `test-community-policy-179507...` acceptances** (`userId = 6afd4e3fa474a7257a63a184`, `CUSTOMER`/`PATIENT`, `2026-11-19T07:24Z–08:03Z`).
- **Why Wave 3 Blocks:** `wave3Transactions.ts:788-797` inserts all `64` rows unconditionally → PostgreSQL raises `23503` on the first orphaned `policyId`.
- **Recommended Safe Fix (MongoDB Untouched):** Filter out orphaned `policyacceptances` whose `policyId` does not exist in `policies` during Wave 3 (`52` valid acceptances migrated, `12` skipped with structured audit log of skipped IDs), and reconcile `policy_acceptances` against valid-FK `policyacceptances` in `reconcileDatabases.ts` (`52 === 52`) so orphaned test-policy history does not crash migration or corrupt FK integrity.

### 4. Additional Cross-DB Observations (`db_compliance` & `db_notification`)
- **`complaints` (`6` docs) & `supportchatsessions` (`5` docs, `27` messages):** **PASS** (`0` missing `reporterId`/`reportedUserId`/`bookingId`/`userId`, `6` unique `complaintNumber`s, all statuses `OPEN`, types `CUSTOMER_COMPLAINT`).
- **`notifications` (`34` docs):** **WARNING (Non-Blocking)** — `10` historical test notifications (`2026-11-15/16`, `PAYMENT_SUCCESS`/`BOOKING_CREATED`) reference deleted Mongo `userId`s / `bookingId`s (`24` match valid Wave 1 users). Because `db_notification` has no cross-DB FK to `users` or `bookings`, all `34` insert cleanly (`34 === 34`) without SQL error; keep as-is for exact `COUNT(*)` reconciliation parity.
- **Zero-Doc Wave 3 Collections (`7`):** `diagnosticcarts`, `diagnosticreports`, `payments`, `refunds`, `reviews`, `adminbroadcasts`, `devicetokens` all have `0` docs in MongoDB.

---

## Pre-Wave-3 Gate Recommendation

**DO NOT run `--wave=3` yet.**  
Awaiting separate approval to apply the two minimal ETL-only loader/reconciler fixes (`wave3Transactions.ts` nullable `payment_id` check for the `2` orphan `settlements`, plus orphaned-`policyId` quarantine/logging & parity adjustment in `wave3Transactions.ts` + `reconcileDatabases.ts` for the `12` deleted-policy `policyacceptances`, keeping MongoDB 100% read-only) before executing Wave 3 ETL and full 33-collection reconciliation.

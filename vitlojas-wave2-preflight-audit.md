# VITLOJAS – WAVE 2 READ-ONLY PRE-FLIGHT AUDIT

**Date:** 2026-12-17  
**Mode:** Strictly READ-ONLY Pre-Flight Audit (Zero Wave 2 ETL, zero DB writes, zero Docker volume modifications, zero traffic switches)  
**Baseline Verified:** Post-Wave 1 staging state (`10/10` Wave 1 SQL tables `100%` matched; Waves 2 & 3 at `0` rows)

---

## Executive Readiness Summary

| Investigation Area | Verdict | Key Finding |
|---|---|---|
| **1. `12` `documentsWithoutUser` Records** | **PASS (Safe for Wave 2, IDOR-Protected)** | All `12` have valid files (`4` on `2026-11-12`, `8` on `2026-11-18`), `user_id` in `db_media.documents` is nullable (`uuid`, no FK), and `wave2ProfilesMedia.ts:103` safely writes `NULL`. Non-admin endpoints cannot claim `user_id IS NULL`. |
| **2. RustFS Readiness (`57` docs + `8` reports)** | **PASS** | `vitlojas-rustfs` healthy on `localhost:9000`; `migrate:files -- --dry-run` verified `57` documents + `8` reports (`0` invalid magic bytes); private buckets `vitlojas-documents` & `vitlojas-reports` exist (`keyCount = 0`). |
| **3. `mixedLabIdsNormalized = 1`** | **PASS (Resolved by Wave 2 → Wave 3)** | Booking `CP-20261116-8987` (`6afae4d80e5e33744613a4c1`, `CANCELLED`, `₹400`) stored `users._id` (`6afad62290a163edc84c680c`) as `labId`; importing `5` `labprofiles` in Wave 2 enables deterministic resolution to `6afad6220371e103bef47971` in Wave 3. |
| **4. `Phase E2` (`carepulse_id_LAB_EMPLOYEE`)** | **HOLD UNTIL POST-WAVE-3 RECONCILIATION** | `db_identity.id_counters` is at `5 === 5` Mongo parity (`vitlojas_lab_employee_id = 1`). Do **not** run Phase E2 until after Wave 3 + full `reconcileDatabases.ts` passes (`5 === 5` check at `reconcileDatabases.ts:24`), or reconciliation will fail `6 vs 5`. |
| **5. Wave 2 FKs & Duplicate-ID Conflicts** | **PASS (`0` Blockers)** | Phase C cleanup left `directory_user_refs = 0` (`0` colliding `CP-PRV-*` IDs). MongoDB Wave 2 collections have `0` duplicate `userId`/`employeeId`, `0` missing users/categories, and `0` enum mismatches. |
| **6. Row-Count & Financial Reconciliation** | **READY FOR WAVE 2 (`10/10` Expected Match)** | Wave 2 imports `9` SQL collections + `directory_user_refs` (`28`) + child tables with `0` expected count mismatches. Financial ledger (`₹2,085.00` bookings, `₹320.00` net settlements) remains `₹0.00` in PG until Wave 3. |

---

## 1. Investigation of All `12` `documentsWithoutUser` Records

MongoDB `healthcare_marketplace.documents` contains **`43` documents** total:
- **`31` records** have valid `userId` values (`0` orphan `userId`s against `users`).
- **`12` records** have `userId = null / undefined` (`status = UNDER_REVIEW`). None of these `12` `_id`s are referenced by any `providerprofiles`, `labprofiles`, `providerteammembers`, or `diagnosticemployees` `*DocId` pointer (`referencedBy: []`).

### 1.1 Complete Inventory of the `12` Records

| # | Mongo `_id` | `documentType` | `originalName` | Local File (`filePath` basename) | `status` | `createdAt` (UTC) |
|---:|---|---|---|---|---|---|
| 1 | `6af5a7b2279e24d840dc4eea` | `DEGREE` | `Screenshot_2026-09-14_133719.png` | `DOC-1794484146608-997053540.png` | `UNDER_REVIEW` | `2026-11-12T11:49:06.627Z` |
| 2 | `6af5a7c1279e24d840dc4eec` | `EXPERIENCE_CERT` | `Screenshot_2026-11-02_142531.png` | `DOC-1794484161586-137082141.png` | `UNDER_REVIEW` | `2026-11-12T11:49:21.599Z` |
| 3 | `6af5a7cc279e24d840dc4eee` | `AADHAAR` | `Screenshot_2026-10-02_150615.png` | `DOC-1794484172919-412606324.png` | `UNDER_REVIEW` | `2026-11-12T11:49:32.932Z` |
| 4 | `6af5a7d2279e24d840dc4ef0` | `PAN` | `Screenshot_2026-11-02_154838.png` | `DOC-1794484178477-23005880.png` | `UNDER_REVIEW` | `2026-11-12T11:49:38.494Z` |
| 5 | `6afda076ca3a717fe2eb5a33` | `PROFILE_PHOTO` | `owner.png` | `DOC-1795006582699-156107554.png` | `UNDER_REVIEW` | `2026-11-18T12:56:22.722Z` |
| 6 | `6afda078ca3a717fe2eb5a35` | `LAB_CERT` | `lab_cert.pdf` | `DOC-1795006584789-352722729.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:24.807Z` |
| 7 | `6afda07aca3a717fe2eb5a37` | `OWNER_AADHAAR` | `aadhaar.pdf` | `DOC-1795006586874-765246838.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:26.893Z` |
| 8 | `6afda07cca3a717fe2eb5a39` | `OWNER_PAN` | `pan.pdf` | `DOC-1795006588964-293253639.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:28.969Z` |
| 9 | `6afda07fca3a717fe2eb5a3b` | `DMLT_CERT` | `dmlt.pdf` | `DOC-1795006591032-503567819.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:31.038Z` |
| 10 | `6afda083ca3a717fe2eb5a3d` | `TEAM_PHOTO` | `rahul_emp.png` | `DOC-1795006595428-234431263.png` | `UNDER_REVIEW` | `2026-11-18T12:56:35.713Z` |
| 11 | `6afda085ca3a717fe2eb5a3f` | `DMLT_CERT` | `rahul_dmlt.pdf` | `DOC-1795006597831-658585439.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:37.834Z` |
| 12 | `6afda087ca3a717fe2eb5a41` | `TEAM_ID_PROOF` | `rahul_aadhaar.pdf` | `DOC-1795006599903-733329556.pdf` | `UNDER_REVIEW` | `2026-11-18T12:56:39.908Z` |

### 1.2 PostgreSQL Schema & ETL Compatibility (`db_media.documents`)
- **Column Definition (`\d documents`):** `user_id | uuid | nullable` (no `NOT NULL`, no FK constraint).
- **Enum & Field Check:** `unknownDocTypes = []`, `unknownDocStatuses = []`, `missingFileSize = 0`. All `43` documents match a local disk file in `backend/uploads/documents`.
- **Conclusion:** `wave2ProfilesMedia.ts:103` (`mongoIdToUuid('users', d.userId)`) inserts `NULL` into `user_id` cleanly (`43 === 43`, `0` skipped/failed records), and `media-document-service` ownership checks prevent non-admin access to `user_id IS NULL` rows.

---

## 2. RustFS Migration Readiness (`57` Documents & `8` Reports)

Executed `npm --prefix d:\Healthcare\infra\migrations run migrate:files -- --dry-run` and live read-only S3 `ListBuckets` / `ListObjectsV2` checks against `vitlojas-rustfs`:

- **Service & Bucket State:**
  - `vitlojas-rustfs`: `Up 26 hours (healthy)` (`http://localhost:9000`, `forcePathStyle = true`).
  - Buckets present: **`vitlojas-documents`** (`keyCount = 0`) and **`vitlojas-reports`** (`keyCount = 0`).
- **Disk Inventory Verification (`migrateUploadsToS3.ts` `--dry-run`):**
  - `backend/uploads/documents`: **`57` files** (`0` invalid magic bytes).
  - `backend/uploads/reports`: **`8` files** (`0` invalid magic bytes).
- **Disk-to-MongoDB Cross-Reference Audit:**
  - **`43` of `57` disk documents** match active `documents` collection records; **`14` disk files** (`57 - 43 = 14`) are unreferenced anywhere across MongoDB collections (`unrefMatchedAnywhere = []` in profiles, team members, employees, bookings, or complaints).
  - **`8` disk reports** (`REPORT-*.pdf`) correspond to `0` `diagnosticreports` collection rows (`repsMatchedAnywhere = []`).
- **Execution Order Note:** `migrate:files` reads local files independently and uses SHA-256 `HeadObjectCommand` metadata for idempotency (`migrateUploadsToS3.ts:165-170`), while `runFullMigration.ts:144-152` builds `checksumsByBasename` directly from `scanLocalUploads` when loading `db_media.documents`. Running `migrate:files` first (then Wave 2 ETL) ensures all `65` RustFS objects exist before Wave 2 records their keys & SHA-256 digests in PostgreSQL.

---

## 3. Investigation of `mixedLabIdsNormalized = 1`

Inspected `bookings` and `labprofiles` in MongoDB Atlas:
- **Exact Record:** Booking `_id = 6afae4d80e5e33744613a4c1`, `bookingNumber = CP-20261116-8987`, `status = CANCELLED`, `pricing.totalAmount = 400`.
- **Cause:** Its `labId` field (`6afad62290a163edc84c680c`) stores the **`users._id`** of `"Indore Central Pathology & Diagnostics"`, whereas the canonical **`labprofiles._id`** is `6afad6220371e103bef47971`.
- **Wave 2 Impact & Resolution:** In Wave 2 (`wave2ProfilesMedia.ts:305-408`), all `5` `labprofiles` load cleanly with `id = mongoIdToUuid('labprofiles', lp._id)` and `user_id = mongoIdToUuid('users', lp.userId)`. Once Wave 2 populates `lab_profiles`, Wave 3's `resolveCanonicalLabIds()` deterministically maps `6afad62290a163edc84c680c` → `6afad6220371e103bef47971` with `unresolvedLabRefs = 0`.

---

## 4. `Phase E2` (`carepulse_id_LAB_EMPLOYEE`) Counter Requirements

- **Current PostgreSQL `db_identity.id_counters` (`5` rows, `100%` matched to Mongo `counters`):**
  - `carepulse_id_ADMIN = 2`, `carepulse_id_CUSTOMER = 8`, `carepulse_id_LAB = 2`, `carepulse_id_PROVIDER = 12`, `vitlojas_lab_employee_id = 1`.
- **Wave 2 Interaction (`diagnosticemployees`):**
  - MongoDB has `1` employee (`_id = 6afda95cdf9ba2e78eb0329f`, `employeeId = "VIT-LAB-0001"`, `userId = 6afda95cdf9ba2e78eb0329d`, `labId = 6afda950df9ba2e78eb03287`).
  - Wave 2 inserts this record directly with its preserved `employee_id = "VIT-LAB-0001"` (`0` counter increments during Wave 2).
- **Strict Timing Rule for `Phase E2`:**
  - **DO NOT run Phase E2 before or during Wave 2/3 reconciliation.** `reconcileDatabases.ts:24` checks exact row count `id_counters === counters` (`5 === 5`). Inserting `carepulse_id_LAB_EMPLOYEE` before `npm run reconcile` creates `6` rows vs `5` and fails reconciliation.
  - Execute **Phase E2** (`carepulse_id_LAB_EMPLOYEE` seeded from `vitlojas_lab_employee_id = 1`) **only after Wave 3 + full `reconcileDatabases.ts` pass**, right before live traffic cutover (`identity-service` `carePulseId.ts:29`). *(Also align 4-digit vs 6-digit `VIT-LAB-` formatting between `directory-service` and `identity-service` before live employee creation cutover.)*

---

## 5. Wave 2 Foreign-Key Dependencies & Duplicate-ID Conflicts

### 5.1 PostgreSQL Schema & Foreign Key Verification (`db_directory`, `db_media`, `db_identity`)
Verified via `pg_indexes` and `pg_constraint`:
- **`db_directory` Internal Ordering (Satisfied by `wave2ProfilesMedia.ts` order):**
  1. `directory_user_refs`: synced from `users` (`28` rows). Clean (`0` pre-existing E2E rows remaining after Phase C cleanup; **`0` `CP-PRV-*` collisions**).
  2. `customer_profiles` (`UNIQUE (user_id)`) → `customer_addresses` (`FK customer_profile_id ON DELETE CASCADE`).
  3. `provider_profiles` (`UNIQUE (user_id)`) → `provider_working_hours` & `provider_workplace_experiences` (`FK provider_profile_id ON DELETE CASCADE`). Cross-DB ref `category_id` matches `db_catalog.service_categories` (loaded in Wave 1).
  4. `lab_profiles` (`UNIQUE (user_id)`) → `lab_opening_hours` & `lab_custom_pricing` (`FK lab_profile_id ON DELETE CASCADE`).
  5. `clinic_profiles` (`UNIQUE (user_id)`) → `clinic_opening_hours` (`FK clinic_profile_id ON DELETE CASCADE`).
  6. `provider_team_members` → `FK provider_profile_id REFERENCES provider_profiles(id) ON DELETE SET NULL` (runs *after* `provider_profiles`).
  7. `diagnostic_employees` (`UNIQUE (user_id)`, `UNIQUE (employee_id)`) → `FK lab_id REFERENCES lab_profiles(id) ON DELETE RESTRICT` (runs *after* `lab_profiles`).
- **`db_identity` Wave 2 FKs:**
  - `invites`: `inviter_user_id` (`RESTRICT`), `invited_user_id` (`SET NULL`) → `users(id)` (loaded in Wave 1).
  - `audit_logs`: `admin_id` (`RESTRICT`), `target_user_id` (`RESTRICT`) → `users(id)` (loaded in Wave 1).

### 5.2 MongoDB Data Integrity Audit Across Wave 2 Collections

| Collection | Mongo Docs | Child Rows Expected | Orphan Refs (`userId` / `category` / `labId`) | Duplicate Unique Keys (`userId`, `employeeId`, `carePulseId`) | Readiness |
|---|---:|---:|---|---|---|
| `users` → `directory_user_refs` | `28` | — | `0` (`0` stale E2E rows left in PG) | `0` | **PASS** |
| `documents` | `43` | — | `0` orphan `userId` (`12` `userId=null` allowed by nullable schema) | `0` | **PASS** |
| `customerprofiles` | `8` | `3` (`customer_addresses`) | `0` | `0` | **PASS** |
| `providerprofiles` | `11` | `77` (`working_hours`), `1` (`workplaces`) | `0` missing `userId`, `0` missing `category` | `0` | **PASS** |
| `labprofiles` | `5` | `0` (`opening_hours`), `0` (`custom_pricing`) | `0` (`5/5` `userExists: true`) | `0` | **PASS** |
| `clinicprofiles` | `0` | `0` | `0` | `0` | **PASS** |
| `providerteammembers` | `1` | — | `0` (`providerProfileId = 6afd4e3fa474a7257a63a18a`) | `0` | **PASS** |
| `diagnosticemployees` | `1` | — | `0` (`labId = 6afda950df9ba2e78eb03287`) | `0` (`VIT-LAB-0001` unique) | **PASS** |
| `invites` | `0` | — | `0` | `0` | **PASS** |
| `auditlogs` | `0` | — | `0` | `0` | **PASS** |

---

## 6. Expected MongoDB vs. PostgreSQL Row-Count & Financial Reconciliation

### 6.1 Expected Cumulative PostgreSQL State After Wave 2
*(Wave 1 (`10` SQL tables) already matched `100%`; Wave 2 adds the `9` collections below + `directory_user_refs` + child tables.)*

| Table | MongoDB Expected | PostgreSQL Post-Wave-2 Expected | Status Expected |
|---|---:|---:|---|
| `db_media.documents` | `43` | `43` | **MATCH (`43 === 43`)** |
| `db_directory.directory_user_refs` | `28` *(from `users`)* | `28` | **MATCH (`28 === 28`)** |
| `db_directory.customer_profiles` (+ `customer_addresses`) | `8` (`+3` embedded) | `8` (`+3` rows) | **MATCH (`8 === 8`)** |
| `db_directory.provider_profiles` (+ `working_hours`, `workplaces`) | `11` (`+77`, `+1`) | `11` (`+77`, `+1`) | **MATCH (`11 === 11`)** |
| `db_directory.lab_profiles` (+ `opening_hours`, `custom_pricing`) | `5` (`+0`, `+0`) | `5` (`+0`, `+0`) | **MATCH (`5 === 5`)** |
| `db_directory.clinic_profiles` | `0` | `0` | **MATCH (`0 === 0`)** |
| `db_directory.provider_team_members` | `1` | `1` | **MATCH (`1 === 1`)** |
| `db_directory.diagnostic_employees` | `1` | `1` | **MATCH (`1 === 1`)** |
| `db_identity.invites` | `0` | `0` | **MATCH (`0 === 0`)** |
| `db_identity.audit_logs` | `0` | `0` | **MATCH (`0 === 0`)** |
| RustFS Object Buckets (`vitlojas-documents`, `vitlojas-reports`) | `57` docs + `8` reports on disk | `57` + `8` objects (with SHA-256 metadata) | **MATCH (`65/65` synced)** |

### 6.2 Financial Reconciliation Expectations
- Wave 2 loads **zero financial tables** (`bookings`, `payments`, `refunds`, `settlements` remain `0` in PostgreSQL).
- MongoDB baseline financial totals (`bookingsTotalAmount = ₹2,085.00`, `settlementsNetEarning = ₹320.00`, `paymentsTotalAmount = ₹0.00`, `refundsTotalAmount = ₹0.00`, `settlementsPlatformPayable = ₹0.00`) will be verified for `₹0.00` exact variance via full `npm run reconcile` **after Wave 3**.

---

## Pre-Wave-2 Recommended Execution Checklist (Awaiting Approval)

1. Verify `directory-service`, `media-document-service`, and `identity-service` remain stopped so no synthetic outbox or ref rows are created.
2. Execute media migration (`migrate:files`) into RustFS (`57` docs + `8` reports, `0` overwrites/failures).
3. Execute **Wave 2 ETL ONLY** (`--wave=2`, keeping existing Wave 1 checkpoint / without touching Wave 3).
4. Run targeted read-only reconciliation for Wave 1 + Wave 2 tables + RustFS checksum parity + FK checks (`0` blockers found in pre-flight).

**Status: READ-ONLY PRE-FLIGHT COMPLETE — READY FOR WAVE 2 APPROVAL.**

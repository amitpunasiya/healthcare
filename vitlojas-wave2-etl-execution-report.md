# VITLOJAS – WAVE 2 STAGING ETL EXECUTION REPORT

**Date:** 2026-12-17  
**Environment:** STAGING PostgreSQL (`vitlojas-postgres`) + RustFS (`vitlojas-rustfs`) ← READ-ONLY MongoDB Atlas (`healthcare_marketplace`)  
**Verified Pre-ETL Backup:** `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`ALL_CHECKSUMS_VERIFIED=True`)  
**Scope Executed:** **43-Document Filtered RustFS Upload** + **Wave 2 ETL ONLY** (`npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=2`, exit code `0`)  
**Strictly Untouched:** `14` unmatched PNGs & `8` unmatched PDFs (not uploaded/deleted), local `backend/uploads/`, MongoDB Atlas (read-only), Wave 3 tables (`0` rows), Phase `E2` (`id_counters = 5`), production traffic, Docker volumes (`5/5` intact)

---

## 1. Pre-Execution Gate Verification

| Check | Result | Evidence |
|---|---|---|
| **Pre-ETL Backup Checksums** | **PASS (`8/8`)** | Verified all 8 `.dump` files in `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` against `manifest.sha256` (`ALL_CHECKSUMS_VERIFIED=True`). |
| **PostgreSQL & RustFS Health** | **PASS** | `vitlojas-postgres`, `vitlojas-rustfs`, `vitlojas-redis`, `vitlojas-rabbitmq`: all `Up 26 hours (healthy)`; microservice processes stopped. |
| **Wave 1 Baseline Intact** | **PASS** | Confirmed `users = 28`, `id_counters = 5`, `service_categories = 6`, `services = 166`, `global_pricing_rules = 1`, `policies = 48`; Wave 2 tables at `0`. |
| **Docker Volumes Intact** | **PASS (`5/5`)** | `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs`. |

---

## 2. Filtered RustFS Document Migration (`43` DB-Linked Documents Only)

Uploaded strictly the **`43`** MongoDB-linked documents into `vitlojas-documents` (`legacy/documents/<fileName>`) with full SHA-256 and ID metadata (`documentid`, `legacymongoid`, `documenttype`, `userid`):

| Verification Metric | Expected | Observed | Status |
|---|---:|---:|---|
| **Linked Documents Uploaded (`vitlojas-documents`)** | `43` | `43` (`0` skipped existing) | **PASS** |
| **Documents With Owner (`user_id != NULL`)** | `31` | `31` | **PASS** |
| **Documents Without User (`user_id = NULL` preserved)** | `12` | `12` | **PASS** |
| **`14` Unmatched PNGs Excluded From `vitlojas-documents`** | `0` uploaded | `ListObjectsV2 KeyCount = 43` | **PASS** |
| **`8` Unmatched PDFs Excluded From `vitlojas-reports`** | `0` uploaded | `ListObjectsV2 KeyCount = 0` | **PASS** |
| **SHA-256 & Byte-Size Verification (`HeadObject` vs PG & Disk)** | `43/43` exact (`0` mismatch) | `pgVerifiedAgainstRustFS = 43`, `headSizeMismatches = 0`, `headSha256Mismatches = 0` | **PASS** |
| **Private Bucket Unauthenticated HTTP Access** | `403` | `403` | **PASS** |
| **Presigned Download URL (`60s` TTL) — Owned & `NULL`-User Samples** | `200` + SHA-256 match | Owned: `200` (`true`), `NULL`-user: `200` (`true`) | **PASS** |

*Original disk files in `D:\Healthcare\backend\uploads\` were neither deleted nor modified.*

---

## 3. Wave 2 ETL Imported Counts (`--wave=2`, Checkpoint Preserved)

Executed `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=2` (retaining Wave 1's `11` completed checkpoints and writing checkpoints for all `9` Wave 2 collections in `infra/migrations/.etl-checkpoint.json`):

| # | MongoDB Source | Target Staging Table(s) | Imported / Upserted | Child Rows Imported | Skipped | Failed | Status |
|---:|---|---|---:|---:|---:|---:|---|
| 1 | `users` *(sync)* | `db_directory.directory_user_refs` | `28` | — | `0` | `0` | **PASS** |
| 2 | `documents` | `db_media.documents` | `43` (`31` owned + `12` `NULL`) | — | `0` | `0` | **PASS** |
| 3 | `customerprofiles` | `db_directory.customer_profiles` | `8` | `customer_addresses`: `3` | `0` | `0` | **PASS** |
| 4 | `providerprofiles` | `db_directory.provider_profiles` | `11` | `provider_working_hours`: `77`<br>`provider_workplace_experiences`: `1` | `0` | `0` | **PASS** |
| 5 | `labprofiles` | `db_directory.lab_profiles` | `5` | `lab_opening_hours`: `0`<br>`lab_custom_pricing`: `0` | `0` | `0` | **PASS** |
| 6 | `clinicprofiles` | `db_directory.clinic_profiles` | `0` | `clinic_opening_hours`: `0` | `0` | `0` | **PASS** |
| 7 | `providerteammembers` | `db_directory.provider_team_members` | `1` | — | `0` | `0` | **PASS** |
| 8 | `diagnosticemployees` | `db_directory.diagnostic_employees` | `1` | — | `0` | `0` | **PASS** |
| 9 | `invites` | `db_identity.invites` | `0` | — | `0` | `0` | **PASS** |
| 10 | `auditlogs` | `db_identity.audit_logs` | `0` | — | `0` | `0` | **PASS** |

*Skipped disk exclusions (`22` files: `14` unmatched PNGs + `8` unmatched PDFs) and untouched Wave 3 collections were excluded intentionally per scope.*

---

## 4. Wave 2 Reconciliation & Referential Integrity Results

### 4.1 MongoDB vs. PostgreSQL Row-Count Parity (`10/10` Wave 2 Targets Exact Match)
- `users` → `db_directory.directory_user_refs`: **`28 / 28` MATCH**
- `documents` → `db_media.documents`: **`43 / 43` MATCH**
- `customerprofiles` → `db_directory.customer_profiles`: **`8 / 8` MATCH** (`+3` addresses)
- `providerprofiles` → `db_directory.provider_profiles`: **`11 / 11` MATCH** (`+77` working hours, `+1` workplace exp)
- `labprofiles` → `db_directory.lab_profiles`: **`5 / 5` MATCH** (`0` opening hours/custom pricing)
- `clinicprofiles` → `db_directory.clinic_profiles`: **`0 / 0` MATCH**
- `providerteammembers` → `db_directory.provider_team_members`: **`1 / 1` MATCH**
- `diagnosticemployees` → `db_directory.diagnostic_employees`: **`1 / 1` MATCH** (`VIT-LAB-0001`)
- `invites` → `db_identity.invites`: **`0 / 0` MATCH**
- `auditlogs` → `db_identity.audit_logs`: **`0 / 0` MATCH**

### 4.2 Foreign Keys, Ownership & Constraint Integrity
- **Profile-to-User Relationships:** `0` orphan `user_id`s across `directory_user_refs` (`0`), `customer_profiles` (`0`), `provider_profiles` (`0`), `lab_profiles` (`0`), `provider_team_members` (`0`), and `diagnostic_employees` (`0`).
- **Document-to-User Relationships (`db_media.documents`):** `31` linked to valid Wave 1 `users`, `12` safely preserved with `user_id = NULL`, **`0` orphan non-null `user_id`s**.
- **Duplicate IDs / Unique Constraints:** `0` constraint errors; all `6` pre-cleanup `CP-PRV-*` collisions in `directory_user_refs` resolved cleanly.
- **Unresolved Lab Reference (`mixedLabIdsNormalized = 1`):** Verified `"Indore Central Pathology & Diagnostics"` (`legacy_mongo_id = 6afad6220371e103bef47971`, `id = 09a7a630-05ba-5bad-926d-84b538d74806`, `user_id = 4ae74b86-f5b2-5d88-92bc-3e61b8c2f243`) is migrated in `db_directory.lab_profiles`, ready for deterministic Wave 3 booking normalization (`0` unresolved refs).
- **Wave 3 & Financial Isolation Confirmed:** `bookings = 0`, `diagnostic_carts = 0`, `reviews = 0`, `payments = 0`, `refunds = 0`, `settlements = 0`, `diagnostic_reports = 0`.
- **Phase E2 Deferred Confirmed:** `db_identity.id_counters = 5` (exact Wave 1 Mongo parity preserved).

---

## 5. Remaining Blockers & Pre-Wave-3 Notes

1. **Wave 3 Transactional & Compliance ETL Pending Approval:**
   - Collections pending Wave 3 (`wave === '3'`): `diagnosticcarts` (`0`), `bookings` (`6`, total `₹2,085.00`, including `mixedLabIdsNormalized = 1`), `diagnosticreports` (`0`), `payments` (`0`), `refunds` (`0`), `settlements` (`2`, net earning `₹320.00`), `reviews` (`0`), `complaints` (`6`), `supportchatsessions` (`5`), `adminbroadcasts` (`0`), `notifications` (`34`), `devicetokens` (`0`), `policyacceptances` (`64`).
2. **Full 33-Collection + Financial `SUM()` Reconciliation (`npm run reconcile`):**
   - Can pass end-to-end only **after** Wave 3 executes (currently expected `0` in Wave 3 tables).
3. **`Phase E2` (`carepulse_id_LAB_EMPLOYEE`) Remains Held:**
   - Execute only **after** Wave 3 + `npm run reconcile` pass `5 === 5` counter parity, right before traffic cutover.
4. **`12` `documents` With `user_id = NULL`:**
   - Preserved cleanly for Admin review/re-linking; non-admin users receive `403` via `mediaController.canAccessDocument`.

---

## 6. Rollback Readiness

- **Pre-ETL Immutable Snapshot (`D:\Healthcare\backups\postgres\pre-etl\20261217-181908`):** `8/8` dumps and SHA-256 checksums intact (`restore-all.ps1` ready with `-ConfirmFullRestore`).
- **MongoDB Atlas & Local Uploads:** Untouched (read-only), providing an authoritative live fallback at all times.
- **RustFS Isolation:** Contains strictly the `43` DB-linked objects (`0` unmatched files), safely versioned and private.

---

**Wave 2 Status:** **COMPLETE & VERIFIED (`10/10` Wave 2 tables + `43/43` RustFS objects reconciled with `0` errors).**  
**STOPPED — Awaiting separate user approval before proceeding to Wave 3 ETL.**

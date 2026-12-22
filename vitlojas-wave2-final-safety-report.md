# VITLOJAS – WAVE 2 FINAL READ-ONLY SAFETY REPORT

**Date:** 2026-12-17  
**Mode:** Strictly READ-ONLY Safety Verification (Zero PG writes, zero Mongo writes, zero RustFS uploads/deletions, zero ETL runs, zero Docker volume edits, zero traffic switches)  
**Source Reports Verified:** `vitlojas-wave1-etl-execution-report.md`, `vitlojas-wave2-preflight-audit.md`

---

## Overall Check Matrix (`PASS` / `FAIL` / `BLOCKED`)

| Check # | Safety Verification Gate | Status | Key Evidence |
|---:|---|---|---|
| **1** | **14 Unmatched Document Files Classified** | **PASS** | All `14` PNGs (`backend/uploads/documents`) inventoried (`fileName`, `mime`, `sizeBytes`, `SHA-256`, `embeddedUploadTime`, `fullPath`); `0/14` referenced in any of the `33` MongoDB collections (`matchedCollections = []`). Not uploaded or deleted. |
| **2** | **8 Unmatched Report PDFs Classified** | **PASS** | All `8` PDFs (`backend/uploads/reports`) inventoried; raw ASCII inspection proves synthetic test PDF stubs (`6` × `47`-byte upload/replace test fixtures + `2` × `289`-byte blank A4 stubs); `0/8` referenced in `diagnosticreports` (`0` docs) or any MongoDB collection. Not uploaded or deleted. |
| **3** | **43 Database-Linked Documents Ready** | **PASS** | `43/43` linked files exist on disk (`0` missing), `43/43` match exact `fileSize` bytes (`linkedSizeMismatches = []`), `43/43` match exact `mimeType` vs magic header (`linkedMimeMismatches = []`), `31` linked to valid Wave 1 `users`, `12` nullable `userId = null`. |
| **4** | **RustFS Buckets, Permissions, Storage & Signed URL Security** | **PASS** | `vitlojas-documents` & `vitlojas-reports` exist with `versioning = Enabled`, full `PublicAccessBlock` (`4/4` `true`), no public bucket policy, anonymous HTTP `GET` returns **`403`**, `/data` has `936 GB` free (`D:` `12.49 GB` free vs `9,620,623` B total), and `media-document-service` enforces ownership/RBAC + `30s–900s` presigned TTL + `media_access_audit_logs`. |
| **5** | **Wave 2 Checkpoints, FKs, Duplicate Protection & Rollback** | **PASS** | `.etl-checkpoint.json` holds `11/11` Wave 1 `COMPLETED` entries and `0` Wave 2/3 entries; all `db_directory`/`db_identity`/`db_media` Wave 2 tables at `0` rows; `ON CONFLICT` & FK ordering verified; verified pre-ETL backup `20261217-181908` (`8/8` SHA-256) ready for rollback. |
| **6** | **Phase E2 Deferred Verification** | **PASS** | `db_identity.id_counters` holds exact `5` MongoDB counters (`carepulse_id_ADMIN=2`, `CUSTOMER=8`, `LAB=2`, `PROVIDER=12`, `vitlojas_lab_employee_id=1`); `carepulse_id_LAB_EMPLOYEE` confirmed absent and deferred until after Wave 2, Wave 3, and full reconciliation. |

**Overall Verdict:** **6/6 PASS (`0` FAIL, `0` BLOCKED) — SAFE TO PROCEED TO APPROVED WAVE 2 EXECUTION.**

---

## 1. Classification of All `14` Unmatched Document Files (`D:\Healthcare\backend\uploads\documents\`)

Cross-checking all `57` disk files in `backend/uploads/documents` against all `33` collections in MongoDB `healthcare_marketplace` confirmed `43` files match `documents` collection records and **`14` files have `0` references anywhere in MongoDB** (`matchedCollections = []`).

- **Group A — Initial Development Onboarding Artifacts (`7` PNGs, `2026-09-23T14:44:31Z – 14:45:33Z`):** Uploaded during early development (`10` days after `admin@healthcare.com` creation on `2026-09-13`, prior to November customer/provider accounts); contains duplicate content SHA-256 pairs (`d358fabdf8422b3d` × 2, `620f5bb7ea607cd8` × 3).
- **Group B — Automated `1×1` PNG Smoke-Test Fixtures (`3` PNGs, `2026-10-03T11:24:51Z – 11:25:47Z`):** Exact `67`-byte minimal PNG stubs with identical SHA-256 (`ebf4f635a17d10d6`).
- **Group C — Mid-Development Onboarding Test Uploads (`4` PNGs, `2026-11-03T11:05:34Z – 11:06:24Z`):** Uploaded ~1.5 hours after `admin@vitlojas.com` (`2026-11-03T09:42:10Z`), unlinked to any surviving MongoDB user/document (`matchedCollections = []`; includes duplicate `b5057f9eec2411b3` × 2).

| # | Filename | Magic Type | Size (B) | SHA-256 Prefix | Embedded Upload Time (UTC) | Valid User / Doc Ref? | Original Disk Path |
|---:|---|---|---:|---|---|---|---|
| 1 | `DOC-1790174671414-162456432.png` | `image/png` | `1,209,318` | `12ead019bdea3d3b` | `2026-09-23T14:44:31.414Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174671414-162456432.png` |
| 2 | `DOC-1790174683503-12027.png` | `image/png` | `176,840` | `9b461e6eb791cc3e` | `2026-09-23T14:44:43.503Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174683503-12027.png` |
| 3 | `DOC-1790174706187-689604115.png` | `image/png` | `243,674` | `620f5bb7ea607cd8` | `2026-09-23T14:45:06.187Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174706187-689604115.png` |
| 4 | `DOC-1790174711841-880436220.png` | `image/png` | `223,574` | `d358fabdf8422b3d` | `2026-09-23T14:45:11.841Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174711841-880436220.png` |
| 5 | `DOC-1790174725258-35783809.png` | `image/png` | `223,574` | `d358fabdf8422b3d` | `2026-09-23T14:45:25.258Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174725258-35783809.png` |
| 6 | `DOC-1790174729234-771451971.png` | `image/png` | `243,674` | `620f5bb7ea607cd8` | `2026-09-23T14:45:29.234Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174729234-771451971.png` |
| 7 | `DOC-1790174733762-422214463.png` | `image/png` | `243,674` | `620f5bb7ea607cd8` | `2026-09-23T14:45:33.762Z` | No (Orphan pre-reset upload) | `D:\Healthcare\backend\uploads\documents\DOC-1790174733762-422214463.png` |
| 8 | `DOC-1791026691678-732632807.png` | `image/png` | `67` | `ebf4f635a17d10d6` | `2026-10-03T11:24:51.678Z` | No (`67`-B test PNG stub) | `D:\Healthcare\backend\uploads\documents\DOC-1791026691678-732632807.png` |
| 9 | `DOC-1791026718354-927219924.png` | `image/png` | `67` | `ebf4f635a17d10d6` | `2026-10-03T11:25:18.354Z` | No (`67`-B test PNG stub) | `D:\Healthcare\backend\uploads\documents\DOC-1791026718354-927219924.png` |
| 10 | `DOC-1791026747494-797166621.png` | `image/png` | `67` | `ebf4f635a17d10d6` | `2026-10-03T11:25:47.494Z` | No (`67`-B test PNG stub) | `D:\Healthcare\backend\uploads\documents\DOC-1791026747494-797166621.png` |
| 11 | `DOC-1793703934260-245285248.png` | `image/png` | `263,551` | `c737e44879a2fc15` | `2026-11-03T11:05:34.260Z` | No (Orphan dev test upload) | `D:\Healthcare\backend\uploads\documents\DOC-1793703934260-245285248.png` |
| 12 | `DOC-1793703972642-612254551.png` | `image/png` | `261,296` | `b5057f9eec2411b3` | `2026-11-03T11:06:12.642Z` | No (Orphan dev test upload) | `D:\Healthcare\backend\uploads\documents\DOC-1793703972642-612254551.png` |
| 13 | `DOC-1793703979227-644333719.png` | `image/png` | `261,296` | `b5057f9eec2411b3` | `2026-11-03T11:06:19.227Z` | No (Orphan dev test upload) | `D:\Healthcare\backend\uploads\documents\DOC-1793703979227-644333719.png` |
| 14 | `DOC-1793703984158-110092418.png` | `image/png` | `164,012` | `4d1c87bef31cff54` | `2026-11-03T11:06:24.158Z` | No (Orphan dev test upload) | `D:\Healthcare\backend\uploads\documents\DOC-1793703984158-110092418.png` |

**Preservation Confirmed:** None of these `14` files were uploaded or deleted. *(Operational Note: `migrate:files` uploads all `57` non-hidden files in `backend/uploads/documents` to RustFS unless filtered to the `43` DB-linked basenames; uploading them into private S3 creates zero SQL mismatch because `db_media.documents` is governed only by the `43` MongoDB records.)*

---

## 2. Classification of All `8` Unmatched Report PDFs (`D:\Healthcare\backend\uploads\reports\`)

MongoDB `diagnosticreports` has **`0` documents**, and `matchedCollections = []` across all `33` collections. Raw ASCII inspection of all `8` PDFs confirms they contain **zero patient/clinical data** and are synthetic test fixtures:

| # | Filename | Size (B) | SHA-256 Prefix | Timestamp (UTC) | Observed Raw PDF Content & Purpose | Valid DB Ref? |
|---:|---|---:|---|---|---|---|
| 1 | `REPORT-1794754727933-292059207.pdf` | `47` | `2ab94463e399ce58` | `2026-11-15T14:58:47.933Z` | Minimal `%PDF-1.4` `1 0 obj <<>>` stub (automated upload test fixture, paired `~326ms` before #2) | **No** |
| 2 | `REPORT-1794754728259-584830191.pdf` | `47` | `d9286148e9fca534` | `2026-11-15T14:58:48.259Z` | Minimal `%PDF-1.4` `2 0 obj <<>>` stub (automated replace-report test fixture) | **No** |
| 3 | `REPORT-1794754776166-293275936.pdf` | `47` | `2ab94463e399ce58` | `2026-11-15T14:59:36.166Z` | Duplicate minimal `1 0 obj` stub (paired `~287ms` before #4) | **No** |
| 4 | `REPORT-1794754776453-384795432.pdf` | `47` | `d9286148e9fca534` | `2026-11-15T14:59:36.453Z` | Duplicate minimal `2 0 obj` replace-report test stub | **No** |
| 5 | `REPORT-1794754932149-598969529.pdf` | `47` | `2ab94463e399ce58` | `2026-11-15T15:02:12.149Z` | Duplicate minimal `1 0 obj` stub (paired `~274ms` before #6) | **No** |
| 6 | `REPORT-1794754932423-156467815.pdf` | `47` | `d9286148e9fca534` | `2026-11-15T15:02:12.423Z` | Duplicate minimal `2 0 obj` replace-report test stub | **No** |
| 7 | `REPORT-1794757218018-724384225.pdf` | `289` | `d149f96150895b7f` | `2026-11-15T15:40:18.018Z` | Blank 1-page `%PDF-1.4` (`MediaBox [0 0 595 842]`, zero text objects — test fixture) | **No** |
| 8 | `REPORT-1794816369811-62427751.pdf` | `289` | `d149f96150895b7f` | `2026-11-16T08:06:09.811Z` | Identical blank 1-page `%PDF-1.4` (`MediaBox [0 0 595 842]`, zero text objects — test fixture) | **No** |

**Preservation Confirmed:** None of these `8` files were uploaded or deleted.

---

## 3. Verification of All `43` Database-Linked Documents

- **Disk Presence (`43/43`):** `missingLinkedFilesOnDisk = 0` (`100%` of MongoDB `documents` rows map cleanly by basename to an existing file in `D:\Healthcare\backend\uploads\documents\`).
- **Exact Byte Size Parity:** `linkedSizeMismatches = []` (`43/43` exact `mongo.fileSize === fs.statSync.size`).
- **Exact MIME & Magic-Byte Parity:** `linkedMimeMismatches = []` (`43/43` exact match between `mongo.mimeType` and binary magic header; `0` invalid magic headers).
- **Owner Linking:** `31` records reference valid Wave 1 users (`0` orphan `userId`s); `12` records carry `userId = null`, compatible with nullable `db_media.documents.user_id`.
- **Total Migration Payload Size:** All `57` disk documents (`9,619,763` B) + `8` disk reports (`860` B) = **`9,620,623` B (`~9.18 MiB`)**.

---

## 4. RustFS Buckets, Permissions, Storage & Signed URL Security

- **Buckets & Versioning:** `vitlojas-documents` (`exists: true`, `versioning: Enabled`, `keyCount: 0`) and `vitlojas-reports` (`exists: true`, `versioning: Enabled`, `keyCount: 0`).
- **Private Access Enforcement (Live Read-Only Probed):**
  - `PublicAccessBlock`: `BlockPublicAcls: true`, `IgnorePublicAcls: true`, `BlockPublicPolicy: true`, `RestrictPublicBuckets: true` on **both** buckets.
  - `PolicyStatus`: `NoSuchBucketPolicy`; `ACL`: Canonical owner `rustfs` `FULL_CONTROL` only.
  - Unauthenticated HTTP `GET http://127.0.0.1:9000/vitlojas-documents/` & `/vitlojas-reports/`: both returned **`403`**.
- **Storage Availability:** Container `/data` (`/dev/sdd`) has **`936 GB` free (`3%` used)**; host `D:` has **`12.49 GB` free** (`C:` has `3.04 GB` free) — >1,000× headroom for the `9.18 MiB` media dataset.
- **Signed URL & Authorization Security (`services/media-document-service`):**
  - `mediaController.ts:43-60, 146-162, 311-326`: Document signed URLs require `ADMIN` or exact owner (`doc.userId && doc.userId === user.id`, blocking non-admin access to `user_id = NULL` docs with `403` + `ACCESS_DENIED` audit log). Report signed URLs require `ADMIN`, `customerId`, `uploadedByUserId`, or `labOwnerUserId`.
  - `s3StorageService.ts:71-82`: Presigned `GetObjectCommand` URLs clamp expiration strictly to **`30s – 900s`** (`Math.min(900, Math.max(30, ...))`) and log `SIGNED_URL_ISSUED` in `media_access_audit_logs`.
  - Public unauthenticated photo route (`/documents/profile-photo/:docId`) enforces `PUBLIC_PHOTO_TYPES` allowlist (`PROFILE_PHOTO`, `SELFIE`, `TEAM_PHOTO`) and explicitly blocks private KYC documents with `403`.

---

## 5. Wave 2 Checkpoints, Foreign Keys, Duplicate Protection & Rollback Readiness

- **Checkpoint File (`d:\Healthcare\infra\migrations\.etl-checkpoint.json`):** Verified `11/11` Wave 1 collections marked `"status": "COMPLETED"` (`2026-12-17T13:49:04.447Z`) and **`0` Wave 2 or Wave 3 entries**. Running `--wave=2` (without `--reset-checkpoint`) resumes cleanly into Wave 2 without skipping any Wave 2 collection or altering Wave 1 checkpoints.
- **Clean Staging Pre-State Verified:** `db_directory` (`0` rows across all tables including `directory_user_refs`), `db_media.documents` (`0`), `db_identity.invites` (`0`), and `db_identity.audit_logs` (`0`).
- **Foreign Keys & Duplicate Protection:** Wave 2 order (`directory_user_refs` → `documents` → `customer_profiles` → `provider_profiles` → `lab_profiles` → `clinic_profiles` → `provider_team_members` → `diagnostic_employees` → `invites` → `audit_logs`) satisfies all `8` `db_directory` FKs and `3` `db_identity` Wave 2 FKs, and every loader uses `ON CONFLICT (legacy_mongo_id)` / `ON CONFLICT (user_id)` / child reset-by-parent-ID idempotency.
- **Rollback Readiness:** Pre-ETL snapshot `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`8/8` SHA-256 verified) + `restore-all.ps1` intact; `vitlojas_*` Docker volumes intact; local `backend/uploads` read-only.

---

## 6. Confirmation of `Phase E2` Deferral

Live query of `db_identity.id_counters` confirms **`5` rows** matching MongoDB `counters` (`carepulse_id_ADMIN=2`, `carepulse_id_CUSTOMER=8`, `carepulse_id_LAB=2`, `carepulse_id_PROVIDER=12`, `vitlojas_lab_employee_id=1`). `carepulse_id_LAB_EMPLOYEE` remains absent and **deferred until after Wave 2, Wave 3, and full `reconcileDatabases.ts` parity verification**.

---

**STOPPING FOR APPROVAL:** No PostgreSQL writes, MongoDB writes, RustFS uploads/deletions, ETL runs, Docker volume modifications, or traffic switches were executed. Ready for explicit Wave 2 execution approval (and specify whether `migrate:files` should upload all `65` disk files or filter exclusively to the `43` DB-linked documents).

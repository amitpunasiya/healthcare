# VITLOJAS – CONTROLLED CLEANUP EXECUTION & WAVE 1 READINESS REPORT

**Date:** 2026-12-17  
**Verified Pre-ETL Backup:** `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`ALL_CHECKSUMS_VERIFIED=True`)  
**Approved Phases Executed:** `A1`, `B`, `C`, `D`, `E1`  
**Explicitly Deferred / Not Executed:** `A2` (`f55b8e5d-...` active default rule preserved until Wave 1), ETL / `--dry-run`, MongoDB writes, traffic cutover, Docker volume changes

---

## 1. Pre-Cleanup Safety Gate Verification

| Safety Check | Verification Result | Evidence |
|---|---|---|
| **Backup Integrity (`20261217-181908`)** | **PASS** (`8/8` SHA-256 match) | Re-verified `db_identity.dump`, `db_directory.dump`, `db_catalog.dump`, `db_booking.dump`, `db_payment.dump`, `db_media.dump`, `db_notification.dump`, `db_compliance.dump` against `manifest.sha256` (`ALL_CHECKSUMS_VERIFIED=True`). |
| **`compliance-support-service` Stopped** | **PASS** | `docker ps -a` showed only infrastructure containers (`vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis`); `Win32_Process` confirmed zero microservice Node processes running. |
| **Phase D Consumer Dependency Check** | **PASS** | `docker exec vitlojas-rabbitmq rabbitmqctl list_queues` confirmed `0` active consumers across all 18 queues (`q.directory.events=0`, `q.booking.events=0`, `q.payment.events=0`). Parent tables `provider_team_members`, `diagnostic_employees`, `bookings`, `reviews`, `payments`, `refunds`, and `settlements` all confirmed `0` rows before `BEGIN`. |
| **Phase E1 Empty `users` Guard** | **PASS** | Verified `db_identity.users` `COUNT(*) = 0` prior to `BEGIN;` and enforced `WHERE NOT EXISTS (SELECT 1 FROM public.users)` in SQL. |
| **Docker Volumes Untouched** | **PASS** | All 5 volumes intact: `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs`. |

---

## 2. Transactional Cleanup Execution Log (Phases A1, B, C, D, E1)

Every SQL statement below was executed interactively inside a database transaction (`BEGIN;` → exact-PK SQL → verify `ROW_COUNT` equals expected count → `COMMIT;`).

### Phase A1 — `db_catalog` (Test Remnants + Inactive Duplicate Rule; `A2` Preserved)
- **Transaction Status:** **COMMITTED** (`5` rows deleted across `5` statements; `0` rollbacks; `f55b8e5d-73bf-474d-8e86-722c1f0bde04` preserved untouched).
- **Executed SQL & Pre-Commit Row Verification:**
  1. `DELETE FROM public.outbox_events WHERE id = 'd4795a61-a455-42e7-98a9-db8b490a7ce7' AND aggregate_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218' AND published_at IS NULL;` → **`DELETE 1`** *(expected `1`)*
  2. `DELETE FROM public.pricing_audit_logs WHERE id = '11fc5318-fcc2-4141-93e3-61b09aba83de' AND target_id = '065c79d0-dfee-482f-b1eb-9bacdd67f218' AND legacy_mongo_id IS NULL;` → **`DELETE 1`** *(expected `1`)*
  3. `DELETE FROM public.services WHERE id = '065c79d0-dfee-482f-b1eb-9bacdd67f218' AND name = 'Broken Split Service' AND legacy_mongo_id IS NULL;` → **`DELETE 1`** *(expected `1`)*
  4. `DELETE FROM public.service_categories WHERE id = '6c02369a-452a-44cf-b146-618e3f85b256' AND slug = 'lab-test-498352' AND legacy_mongo_id IS NULL;` → **`DELETE 1`** *(expected `1`)*
  5. `DELETE FROM public.global_pricing_rules WHERE id = '80dbe9f9-ef06-4cc0-b326-8d9042de294a' AND is_active = false AND legacy_mongo_id IS NULL;` → **`DELETE 1`** *(expected `1`)*
- **Before → After Counts:**
  - `outbox_events`: `1 → 0`
  - `pricing_audit_logs`: `1 → 0`
  - `services`: `1 → 0`
  - `service_categories`: `1 → 0`
  - `global_pricing_rules (is_active=false)`: `1 → 0`
  - `global_pricing_rules (is_active=true)`: `1 → 1` *(preserved as required by Rule 8)*
  - `category_pricing_configs`: `0 → 0`, `service_plan_pricing`: `0 → 0`

### Phase B — `db_compliance` (5 Auto-Seeded Stub Policies)
- **Transaction Status:** **COMMITTED** (`5` rows deleted; `compliance-support-service` confirmed stopped beforehand).
- **Executed SQL & Pre-Commit Row Verification:**
  - `DELETE FROM public.policies WHERE id IN ('f3be6b16-46a7-4b35-90fb-5107a4e5299d','db470e02-9983-4454-9699-5c9b2050f455','e77955a6-f006-4534-a68b-1a603ecc4b19','c246170b-52c7-42f5-a429-2de859cfb09a','ea69fd4b-5551-4759-ab9f-256fef3ccb2b') AND legacy_mongo_id IS NULL;` → **`DELETE 5`** *(expected `5`)*
- **Before → After Counts:**
  - `policies`: `5 → 0`
  - `policy_acceptances`, `complaints`, `support_chat_sessions`, `compliance_audit_logs`, `outbox_events`: `0 → 0`

### Phase C — `db_directory` (12 Orphaned E2E `directory_user_refs` Rows)
- **Transaction Status:** **COMMITTED** (combined transaction with Phase D directory outbox below; `12` rows deleted).
- **Executed SQL & Pre-Commit Row Verification:**
  - `DELETE FROM public.directory_user_refs WHERE user_id IN ('389d3868-0810-4845-aed7-4d9dfb604db3','4f506ec9-8851-42be-89b3-21962ded4c4a','cf781132-5d4b-4d87-9834-44dba7010b3c','ebb7c02b-d4ca-4a7f-8e3b-101aeab31c10','9759d2bd-3756-4961-b281-d62e8666ef9a','4c1a13ae-ef94-4108-a9d4-5b709853cb11','4108f538-9ec6-4910-a96e-9da3dfdde0f7','5f4a8665-db94-4c21-bddf-6de0aea1d385','330f3ddb-1d56-43c8-884b-588a97f47261','dac354f3-9ef8-4443-80b7-07f52294d218','32469e43-4e30-4a3f-9459-50c52b3871db','29a651e5-8e14-40b1-9573-552e9f7e6214') AND email LIKE 'e2e.prv.%@gmail.com';` → **`DELETE 12`** *(expected `12`)*
- **Before → After Counts:**
  - `directory_user_refs`: `12 → 0` (all `6` colliding `CP-PRV-*` IDs cleared without touching MongoDB).
  - `customer_profiles`, `provider_profiles`, `lab_profiles`, `clinic_profiles`, `provider_team_members`, `diagnostic_employees`: `0 → 0`

### Phase D — Cross-Service `outbox_events` (`45` Remaining Synthetic Rows; `1` Already Deleted in Phase A1)
- **Note on Execution:** Initial `db_payment` `BEFORE` metadata check failed on a typo referencing non-existent table `provider_wallets` *prior* to `BEGIN;` (zero data touched), was corrected using `information_schema.tables`, and executed cleanly.
- **D1 (`db_directory` — `11` unpublished events) — COMMITTED:**
  - `DELETE FROM public.outbox_events WHERE published_at IS NULL AND id IN ('56cf39f2-7b94-415d-b054-831ba92d9e49','e61d6955-dcca-4e90-9d6c-c9fd62887805','f7ae1045-7493-419d-a19b-d3b16862163e','7d7f3489-9606-470e-b69e-8b82bf36ed96','a67cc735-deae-4ad6-ae59-509bfe68a391','bd7555f6-aba7-48a3-987e-cf2c1ecd54bc','cc4d62b7-bffe-497f-86f7-1f214607842b','889e4fda-d6bd-4416-b0a9-a17c13f4a694','dc7e3995-4c98-406a-b58d-0fadf475cf38','7ca79576-6080-4448-9ffd-b7e14b8d95f2','c8f7cf66-a293-4b89-810f-0427cf25fc1a');` → **`DELETE 11`** *(expected `11`)*
  - Before → After: `outbox_events (unpublished): 11 → 0`, `provider_team_members: 0`, `diagnostic_employees: 0`
- **D2 (`db_booking` — `11` published synthetic review events) — COMMITTED:**
  - `DELETE FROM public.outbox_events WHERE event_type = 'booking.review.created' AND NOT EXISTS (SELECT 1 FROM public.reviews) AND id IN ('32641cf5-2db2-4eb6-beb1-0635ed8a6851','bbc8ab2d-4688-46e7-a373-a7e5a35d0785','9aff27d2-4a42-462f-a9e8-162b75391000','86cb78a3-6b35-46f1-ae32-939f872cfeaf','b3a8e64f-fbda-481e-ab97-a2485cb3659a','a997cc7b-3231-490c-9cd9-defb0355ea23','88aaac81-bc7d-4aff-95aa-cd856a40c136','ae44a738-485d-4ab5-8263-91d24f1c540c','971671a0-0149-4683-b66e-e56fcbd05d6e','411e2e21-3ce7-434e-a866-47e60a6e3850','9f1d6818-44d8-47d9-b1f2-d6fd1a4de47e');` → **`DELETE 11`** *(expected `11`)*
  - Before → After: `outbox_events: 11 → 0`, `reviews: 0`, `bookings: 0`, `diagnostic_carts: 0`
- **D3 (`db_payment` — `23` published synthetic settlement events) — COMMITTED:**
  - `DELETE FROM public.outbox_events WHERE event_type = 'settlement.recorded' AND NOT EXISTS (SELECT 1 FROM public.settlements) AND id IN ('30f911dd-b4b8-418b-ae80-9f74c3c544a6','e04ea242-9f73-4a03-aaf3-055ad87ac596','2c20f299-e169-4d52-91bf-66c8c057e6ab','92fabb04-20d4-4379-a198-9cf430bb2570','f0b6cd2d-cae1-4b8c-9764-3a216b4a7db3','5c5d022f-1bac-4104-81cc-2b93cd168176','6a36e5a6-5d6d-4e49-8ffc-24e337adb7cf','d393f3df-66ca-4409-b775-9c71c178fac2','80b105cc-99e2-4b0d-94a1-d5dafe84df28','ca9ba1c2-2266-4b26-b9ed-55561ed2a443','cf2e3e6d-1925-4a04-bb73-4a1ac09d65ca','e76dd227-1253-42be-b110-bec423800ff0','430c5816-b706-4f57-a0ee-41335722746d','4098f8a6-b68e-4de0-ad91-bd0987f30c6d','c01f3fc0-fd11-4659-b4b7-29dd5defad20','21239922-b5bb-40ad-9b7d-d6d6ec6e493b','7cadca3b-e09b-4389-a5bf-590d9ab4f510','36203613-019c-492a-a4bd-64c173b736d7','899c6f1b-eee3-47db-a959-18fc90f14ae3','a5615aaa-94c5-4d11-a835-5e96fb21abc2','8fd9f5e9-e584-4b13-bcd6-58e0f64a0ab5','e2d5f649-3a6f-4a95-bb4f-f302c5488671','c8db2220-2f87-4527-bee8-2c175b5a2ef8');` → **`DELETE 23`** *(expected `23`)*
  - Before → After: `outbox_events: 23 → 0`, `settlements: 0`, `payments: 0`, `refunds: 0`, `cancellation_policies: 0`, `payment_audit_logs: 0`

### Phase E1 — `db_identity` (`id_counters` Canonical Watermark Reset)
- **Transaction Status:** **COMMITTED** (`users_count = 0` pre-check passed; `3` rows reset to `seq = 0`, `1` unmapped test key deleted).
- **Executed SQL & Pre-Commit Row Verification:**
  1. `UPDATE public.id_counters SET seq = 0, updated_at = NOW() WHERE NOT EXISTS (SELECT 1 FROM public.users) AND key IN ('carepulse_id_CUSTOMER', 'carepulse_id_PROVIDER', 'carepulse_id_LAB');` → **`UPDATE 3`** *(expected `3`)*
  2. `DELETE FROM public.id_counters WHERE NOT EXISTS (SELECT 1 FROM public.users) AND key = 'carepulse_id_LAB_EMPLOYEE';` → **`DELETE 1`** *(expected `1`)*
- **Before → After Counts:**
  - `users`: `0 → 0`
  - `id_counters`: `carepulse_id_CUSTOMER` (`27 → 0`), `carepulse_id_PROVIDER` (`25 → 0`), `carepulse_id_LAB` (`18 → 0`), `carepulse_id_LAB_EMPLOYEE` (`5 → deleted`)

---

## 3. Post-Cleanup Read-Only PostgreSQL Hygiene Verification (All 8 Databases)

Live read-only `COUNT(*)` query across every public table (excluding `_prisma_migrations`) immediately after commit:

| Database | Non-Zero Tables Remaining | All Other Tables | Status |
|---|---|---|---|
| `db_identity` | `id_counters`: `3` (`carepulse_id_CUSTOMER=0`, `carepulse_id_LAB=0`, `carepulse_id_PROVIDER=0`) | `0` | **CLEAN FOR WAVE 1** |
| `db_directory` | *(none)* | `0` | **CLEAN FOR WAVE 2** |
| `db_catalog` | `global_pricing_rules`: `1` (`f55b8e5d-73bf-474d-8e86-722c1f0bde04`, `is_active=true`, `350.00`/`30.00`/`20.00%`, `legacy_mongo_id=NULL`) | `0` | **CLEAN (`A2` deferred until Wave 1)** |
| `db_booking` | *(none)* | `0` | **CLEAN FOR WAVE 3** |
| `db_payment` | *(none)* | `0` | **CLEAN FOR WAVE 1/3** |
| `db_media` | *(none)* | `0` | **CLEAN FOR WAVE 2** |
| `db_notification` | *(none)* | `0` | **CLEAN FOR WAVE 3** |
| `db_compliance` | *(none)* (`policies=0` ready for Mongo `48` rows) | `0` | **CLEAN FOR WAVE 1** |

---

## 4. Wave 1 ETL Readiness Verdict

- **Overall Readiness Status:** **READY FOR WAVE 1 UPON ONE EXPLICIT PRE-ETL STEP (`Phase A2`)**
- **Exact Conditions Before Starting Wave 1 ETL:**
  1. Keep `catalog-pricing-service` and `compliance-support-service` **stopped** during Wave 1 + reconciliation so lazy auto-seeders (`getActiveGlobalPricingRule`, `ensureDefaultPolicies`) do not insert extra `legacy_mongo_id IS NULL` rows.
  2. Immediately prior to executing Wave 1 (`infra/migrations`), execute **Phase A2** (`DELETE FROM public.global_pricing_rules WHERE id = 'f55b8e5d-73bf-474d-8e86-722c1f0bde04' AND legacy_mongo_id IS NULL;`) so Wave 1 imports MongoDB's identical canonical rule (`6af845c3016f4ad5dc823610`) cleanly (`1 === 1`, zero duplicate active rules).
  3. After Wave 1 + full reconciliation pass (`reconcileDatabases.ts`), execute **Phase E2** (`carepulse_id_LAB_EMPLOYEE` upsert from `vitlojas_lab_employee_id`) prior to production traffic cutover.

---

**Stopped and awaiting explicit user approval before executing Phase A2, ETL dry-run, or Wave 1 migration.**

# VITLOJAS – WAVE 3 STAGING ETL EXECUTION & FULL RECONCILIATION REPORT

**Date:** 2026-12-17  
**Environment:** Local Docker Staging PostgreSQL (`vitlojas-postgres`), RabbitMQ 3.13 (`vitlojas-rabbitmq`), RustFS (`vitlojas-rustfs`), Redis 7 (`vitlojas-redis`)  
**Source Database:** MongoDB Atlas (strictly **READ-ONLY**, zero writes/deletions)  
**Target State:** Wave 1 + Wave 2 + Wave 3 STAGING ETL Complete (`33/33` MongoDB collections reconciled; `₹0.00` financial variance)  
**Overall Verdict:** **PASS — STOP & AWAIT SEPARATE APPROVAL BEFORE PHASE E2 / CUTOVER**

---

## 1. Executive Summary

Wave 3 of the VITLOJAS MongoDB-to-PostgreSQL staging ETL (`--wave=3`) executed cleanly with zero fatal errors, zero PostgreSQL foreign-key violations, and exact INR `NUMERIC(12,2)` financial parity (`₹0.00` variance across all 10 tracked metrics).

All three approved Wave 3 safety guards operated as specified:
1. **Settlements (`2/2` preserved):** PostgreSQL `db_payment.settlements.payment_id` was confirmed nullable (`is_nullable = YES`), both settlements with missing `payment` documents were imported with `payment_id = NULL`, and exact financial totals (`gross = ₹800.00`, `commission = ₹80.00`, `net = ₹320.00`, `open_cash_due = ₹0.00`) were preserved.
2. **Policy Acceptances (`52/52` valid imported; `12` quarantined):** Exactly `52` valid-FK acceptances migrated cleanly into `db_compliance.policy_acceptances`, while `12` records referencing deleted MongoDB `policyId` documents were quarantined with structured logs and left untouched in MongoDB.
3. **Notifications (`34/34` preserved; `10` warnings):** All `34` notifications were imported into `db_notification.notifications`, with all `10` historical orphan `userId`/`bookingId` references logged explicitly rather than silently dropped.

Pre-ETL backup `D:\Healthcare\backups\postgres\pre-etl\20261217-181908` (`8/8` SHA-256 checksums), all `5` named Docker volumes, Wave 1 & Wave 2 data, MongoDB Atlas, and `Phase E2` deferral (`db_identity.id_counters = 5`) remain completely intact.

---

## 2. Final Safety & Infrastructure Checks

| Check | Command / Evidence | Result |
| :--- | :--- | :--- |
| **Pre-ETL Backup Manifest** | `D:\Healthcare\backups\postgres\pre-etl\20261217-181908\manifest.sha256` (`db_identity.dump`, `db_directory.dump`, `db_catalog.dump`, `db_booking.dump`, `db_payment.dump`, `db_media.dump`, `db_notification.dump`, `db_compliance.dump`) | **PASS (`8/8 match=True`)** |
| **Docker Containers** | `docker ps`: `vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis` | **PASS (`Up 28 hours (healthy)`)** |
| **Docker Volumes** | `docker volume ls`: `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs` (+ 1 local anonymous volume) | **PASS (Preserved Untouched)** |
| **Migration Automated Suite** | `npm --prefix d:\Healthcare\infra\migrations test` (`task-12848`, executed post-Wave-3) | **PASS (`91 PASSED, 0 FAILED`, `8/8` Prisma schemas validated)** |
| **Phase E2 Counter Guard** | `SELECT key, seq FROM id_counters` in `db_identity` | **PASS (`5` rows preserved; Phase E2 deferred)** |
| **Production Isolation** | Staging PostgreSQL only; MongoDB Atlas read-only; no traffic switch | **PASS** |

---

## 3. Wave 3 Imported Counts by Collection

Command executed: `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=3` (resuming from `d:\Healthcare\infra\migrations\.etl-checkpoint.json` with Wave 1 & Wave 2 checkpoints preserved; exited with code `0`).

| MongoDB Collection | Target PostgreSQL DB & Table(s) | Mongo Raw Count | Imported / Reconciled Count | Quarantined / Orphaned | Child Tables & Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `diagnosticcarts` | `db_booking.diagnostic_carts` | `0` | `0` | `0` | — |
| `bookings` | `db_booking.bookings` | `6` | `6` | `0` | `booking_items = 4`, `booking_provider_responses = 2`, `booking_status_history = 12`, `booking_assignment_history = 0`, `booking_live_tracking = 6`; `CP-20261116-8987` lab ID normalized (`mixedLabIdsNormalized = 1`) |
| `diagnosticreports` | `db_media.diagnostic_reports` | `0` | `0` | `0` | — |
| `payments` | `db_payment.payments` | `0` | `0` | `0` | — |
| `refunds` | `db_payment.refunds` | `0` | `0` | `0` | `Orphan refunds = 0` |
| `settlements` | `db_payment.settlements` | `2` | `2` | `0` (`2` nullable `payment_id = NULL`) | `STL-1794760603059-8627` & `STL-1794760843229-7644` preserved |
| `reviews` | `db_booking.reviews` | `0` | `0` | `0` | — |
| `complaints` | `db_compliance.complaints` | `6` | `6` | `0` | `0` duplicate `complaint_number` |
| `supportchatsessions` | `db_compliance.support_chat_sessions` | `5` | `5` | `0` | `support_chat_messages = 27`, `0` orphan `session_id` |
| `adminbroadcasts` | `db_notification.admin_broadcasts` | `0` | `0` | `0` | — |
| `notifications` | `db_notification.notifications` | `34` | `34` | `0` skipped (`10` orphan warnings) | All `34` preserved; `10` orphan `userId`/`bookingId` refs logged |
| `devicetokens` | `db_notification.device_tokens` | `0` | `0` | `0` | — |
| `policyacceptances` | `db_compliance.policy_acceptances` | `64` | `52` | `12` quarantined | `0` PostgreSQL `policy_id` FK orphans; `52/52` valid parity |

---

## 4. Safety Guards, Quarantined & Preserved Anomaly Log

### 4.1 Settlements Nullable `payment_id` Guard (`2/2` Preserved)

PostgreSQL schema verification confirmed `db_payment.settlements.payment_id` has `is_nullable = YES`. Both legacy settlements missing parent `payments` rows were imported cleanly with `payment_id = NULL`:

- `STL-1794760603059-8627` (`legacy_mongo_id = 6af9df9bdf459955ddae2126`, missing `paymentId = 6af9df9adbf4126361154e7a`) -> `gross_amount = 400.00`, `platform_commission = 0.00`, `net_earning = 0.00`, `platform_payable_amount = 0.00`, `platform_settlement_status = NOT_APPLICABLE`, `status = PENDING`, `payment_id = NULL`
- `STL-1794760843229-7644` (`legacy_mongo_id = 6af9e08bdf459955ddae21c4`, missing `paymentId = 6af9e08bdf459955ddae21ab`) -> `gross_amount = 400.00`, `platform_commission = 80.00`, `net_earning = 320.00`, `platform_payable_amount = 0.00`, `platform_settlement_status = NOT_APPLICABLE`, `status = PENDING`, `payment_id = NULL`

### 4.2 Policy Acceptances Quarantine (`12` Skipped; `52` Imported)

All `12` records referencing deleted MongoDB `policyId` documents were quarantined with reason `ORPHAN_POLICY_REFERENCE_DELETED_IN_MONGO` (MongoDB unmodified):

| MongoDB `_id` | Audience | User ID (Mongo) | Missing Policy ID (Mongo) | Policy Slug & Version |
| :--- | :--- | :--- | :--- | :--- |
| `6afea42c98fb7a12d19cccdc` | `PROVIDER` | `6afd4e3fa474a7257a63a186` | `6afea356ebf2572722046bdd` | `payment-and-commission-policy` (`1.0`) |
| `6afea42c98fb7a12d19ccce2` | `PROVIDER` | `6afd4e3fa474a7257a63a186` | `6afea356ebf2572722046bef` | `provider-complaints-and-disputes-policy` (`1.0`) |
| `6afea42c98fb7a12d19ccce5` | `PROVIDER` | `6afd4e3fa474a7257a63a186` | `6afea356ebf2572722046bf5` | `cash-collection-and-settlement-policy` (`1.0`) |
| `6afea43c98fb7a12d19cccf8` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afea435ebf2572722046c59` | `test-community-policy-1795073075` (`1.0`) |
| `6afea5c498fb7a12d19ccd3a` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afea5beec99547bb49f280a` | `test-community-policy-1795073468` (`1.0`) |
| `6afea6f198fb7a12d19ccd3f` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afea6eaec99547bb49f2891` | `test-community-policy-1795073768` (`1.0`) |
| `6afea8a998fb7a12d19ccd63` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afea8a3ec99547bb49f2e40` | `test-community-policy-1795074209` (`1.0`) |
| `6afea96098fb7a12d19ccd7b` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afea95aec99547bb49f2ee0` | `test-community-policy-1795074392` (`1.0`) |
| `6afeab1298fb7a12d19ccda4` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afeaa5311ad090ee5ed7bfe` | `test-community-policy-1795074641` (`1.0`) |
| `6afeab3598fb7a12d19ccda7` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afeab2e11ad090ee5ed7c63` | `test-community-policy-1795074860` (`1.0`) |
| `6afeabc798fb7a12d19ccdad` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afeabc011ad090ee5ed8489` | `test-community-policy-1795075006` (`1.0`) |
| `6afead5798fb7a12d19cce72` | `PATIENT` | `6afd4e3fa474a7257a63a184` | `6afead5111ad090ee5ed8c92` | `test-community-policy-1795075407` (`1.0`) |

### 4.3 Notifications Preserved with Explicit Orphan Warnings (`10 of 34`)

All `34` notifications were preserved cleanly in `db_notification.notifications`, with the following `10` historical orphan references logged verbatim:

1. `6af9d0e816b4b2fa47358620` (`PAYMENT_SUCCESS`) — `missingUserId=6af9d0e5b1854475cebb5449`, `missingBookingId=6af9d0e716b4b2fa473585bb`
2. `6af9d0e816b4b2fa47358622` (`BOOKING_CREATED`) — `missingUserId=6af9d0e5b1854475cebb544d`, `missingBookingId=6af9d0e716b4b2fa473585bb`
3. `6af9d26216b4b2fa473586e8` (`PAYMENT_SUCCESS`) — `missingUserId=6af9d25c0ea695bcb0104a32`, `missingBookingId=6af9d25e16b4b2fa4735866a`
4. `6af9d26216b4b2fa473586ea` (`BOOKING_CREATED`) — `missingUserId=6af9d25c0ea695bcb0104a36`, `missingBookingId=6af9d25e16b4b2fa4735866a`
5. `6af9df9adf459955ddae2113` (`PAYMENT_SUCCESS`) — `missingUserId=6af9df99dbf4126361154e74`, `missingBookingId=6af9df99dbf4126361154e78`
6. `6af9df9adf459955ddae2115` (`BOOKING_CREATED`) — `missingUserId=6af9df99dbf4126361154e76`, `missingBookingId=6af9df99dbf4126361154e78`
7. `6af9e08bdf459955ddae21c7` (`PAYMENT_SUCCESS`) — `missingUserId=6af9e0887d868c70238138c2`, `missingBookingId=6af9e089df459955ddae2161`
8. `6af9e08bdf459955ddae21c9` (`BOOKING_CREATED`) — `missingUserId=6af9e0887d868c70238138c6`, `missingBookingId=6af9e089df459955ddae2161`
9. `6afab972ea24545c0735c4b1` (`PAYMENT_SUCCESS`) — `missingUserId=6afab96ed1fad4125c9fdd00`, `missingBookingId=6afab970ea24545c0735c432`
10. `6afab972ea24545c0735c4b3` (`BOOKING_CREATED`) — `missingUserId=6afab96fd1fad4125c9fdd04`, `missingBookingId=6afab970ea24545c0735c432`

---

## 5. Full 33-Collection & Exact `NUMERIC(12,2)` Financial Reconciliation

Executed: `npm --prefix d:\Healthcare\infra\migrations run reconcile` -> **`[RECONCILIATION PASSED]`** (`0` mismatches).

### 5.1 Full 33-Collection Parity Across All 8 Databases

- **`db_identity`:** `users` `28/28`, `id_counters` `5/5`, `invites` `0/0`, `audit_logs` `0/0`
- **`db_directory`:** `customer_profiles` `8/8`, `provider_profiles` `11/11`, `lab_profiles` `5/5`, `clinic_profiles` `0/0`, `provider_team_members` `1/1`, `diagnostic_employees` `1/1` (`directory_user_refs = 28` intact)
- **`db_catalog`:** `service_categories` `6/6`, `services` `166/166`, `global_pricing_rules` `1/1`, `category_pricing_configs` `0/0`, `pricing_audit_logs` `13/13`, `coupons` `0/0`
- **`db_booking`:** `diagnostic_carts` `0/0`, `bookings` `6/6`, `reviews` `0/0`
- **`db_payment`:** `payments` `0/0`, `refunds` `0/0`, `settlements` `2/2`, `cancellation_policies` `0/0`
- **`db_media`:** `documents` `43/43` (`12` with nullable `user_id IS NULL` preserved), `diagnostic_reports` `0/0`
- **`db_notification`:** `notifications` `34/34` (`[WARNING: 10 preserved record(s) carry orphan user/booking refs]`), `device_tokens` `0/0`, `admin_broadcasts` `0/0`
- **`db_compliance`:** `policies` `48/48`, `policy_acceptances` `52/52` (`rawMongo=64, quarantinedOrphanPolicyRefs=12`), `complaints` `6/6`, `support_chat_sessions` `5/5` (`support_chat_messages = 27`)
- **Ephemeral (`Redis`):** `authotps` (`0`) -> Redis TTL store (`not migrated to SQL`)

### 5.2 Financial Totals (`NUMERIC(12,2)`)

| Financial Metric | MongoDB Total (INR) | PostgreSQL Total (INR) | Variance | Status |
| :--- | :---: | :---: | :---: | :---: |
| `bookingsTotalAmount` | `2085.00` | `2085.00` | `₹0.00` | **EXACT MATCH** |
| `bookingsPlatformCommission` | `415.00` | `415.00` | `₹0.00` | **EXACT MATCH** |
| `bookingsProviderAmount` | `1670.00` | `1670.00` | `₹0.00` | **EXACT MATCH** |
| `paymentsTotalAmount` | `0.00` | `0.00` | `₹0.00` | **EXACT MATCH** |
| `paymentsPaidAmount` | `0.00` | `0.00` | `₹0.00` | **EXACT MATCH** |
| `refundsTotalAmount` | `0.00` | `0.00` | `₹0.00` | **EXACT MATCH** |
| `settlementsGrossAmount` | `800.00` | `800.00` | `₹0.00` | **EXACT MATCH** |
| `settlementsNetEarning` | `320.00` | `320.00` | `₹0.00` | **EXACT MATCH** |
| `settlementsPlatformPayable` | `0.00` | `0.00` | `₹0.00` | **EXACT MATCH** |
| `settlementsOpenCashDue` | `0.00` | `0.00` | `₹0.00` | **EXACT MATCH** |

Additional Booking Breakdown Verification (`db_booking.bookings`):
- `CP-20261116-8987` (`6afae4d80e5e33744613a4c1`, `CANCELLED`): `total_amount = 400.00`, `platform_commission = 80.00`, `provider_amount = 320.00`, normalized `lab_id = 09a7a630-05ba-5bad-926d-84b538d74806`, `lab_owner_user_id = 4ae74b86-f5b2-5d88-92bc-3e61b8c2f243`
- `CP-20261119-2387` (`ACCEPTED`), `CP-20261119-2712` (`NO_PROVIDER_FOUND`), `CP-20261119-4200` (`NO_PROVIDER_FOUND`), `CP-20261119-8957` (`CANCELLED`), `CP-20261119-9280` (`NO_PROVIDER_FOUND`): each `total_amount = 337.00`, `platform_commission = 67.00`, `provider_amount = 270.00` (`400 + 5 × 337 = 2085.00`, `80 + 5 × 67 = 415.00`, `320 + 5 × 270 = 1670.00`).

---

## 6. Foreign-Key, Duplicate, Idempotency & Wave 1/2 Verification

- **PostgreSQL Foreign-Key Integrity:**
  - `db_booking`: `0` orphan rows across `booking_items`, `booking_provider_responses`, `booking_status_history`, `booking_assignment_history`, `booking_live_tracking`
  - `db_compliance`: `0` orphan `policy_acceptances.policy_id`, `0` orphan `support_chat_messages.session_id`
  - `db_payment`: `Orphan refunds = 0`; `2` settlements with missing `payment` intentionally nulled on nullable `payment_id`
- **Duplicate Protection:** `0` duplicates on `bookings.booking_number`, `settlements.settlement_id`, `policy_acceptances.legacy_mongo_id`, `complaints.complaint_number`, `support_chat_sessions.legacy_mongo_id`, `notifications.legacy_mongo_id`. (One customer `94d46f78-d6a8-5cb8-b62a-7d93296b60a2` legitimately holds `6` `cancellation-policy` acceptances across distinct versions `1.0`, `1.1`, `2.0`, `3.4862`, `3.5008`, `3.5409`.)
- **Checkpoint & Retry Idempotency:** `.etl-checkpoint.json` holds all `33/33` collections `COMPLETED`. A second run of `npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=3` logged `[RESUME SKIP]` across all `13` Wave 3 collections and inserted zero duplicates.
- **Wave 1 & Wave 2 Integrity:** Unchanged (`users = 28`, `id_counters = 5`, `service_categories = 6`, `services = 166`, `global_pricing_rules = 1`, `pricing_audit_logs = 13`, `customer_profiles = 8`, `provider_profiles = 11`, `lab_profiles = 5`, `provider_team_members = 1`, `diagnostic_employees = 1`, `directory_user_refs = 28`, `documents = 43`, `policies = 48`).
- **Failed Records:** `0`.

---

## 7. Remaining Blockers Before Production Cutover

Wave 3 Staging ETL and full reconciliation are **complete**. The following steps require separate explicit approval before advancing:

1. **Phase E2 Counter Migration (Deferred):** `db_identity.id_counters` currently retains MongoDB's exact `5` counter rows (`carepulse_id_CUSTOMER=8`, `carepulse_id_PROVIDER=12`, `carepulse_id_ADMIN=2`, `carepulse_id_LAB=2`, `vitlojas_lab_employee_id=1`). Backfilling/aligning `carepulse_id_LAB_EMPLOYEE` remains deferred until approved.
2. **Application Service Integration / Shadow Read & Cutover:** Microservices + API Gateway have NOT been switched into live traffic; legacy monolith and MongoDB Atlas remain untouched and authoritative until separate staging-service E2E / cutover approval.

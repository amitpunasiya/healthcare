# VITLOJAS – PHASE 8.14: BUG & REGRESSION REPORT

**Date:** 2026-12-20  
**Scope:** Automated defects uncovered, verified, fixed, and regression-tested during Phase 8.14 across `gateway`, `8` microservices, databases, RabbitMQ, websites, admin, and mobile.  
**Rules Enforced:** Fixed only confirmed defects without weakening security or altering production/MongoDB/Docker volume state.

---

## 1. Defects Found & Fixed in Phase 8.14

### DEFECT-8.14-01 — `e2eMilestone3.test.ts` Leaked `id_counters` Drift & Ephemeral `q.directory.events` / `q.audit.events` Test Messages (FIXED & VERIFIED)

- **File:** [e2eMilestone3.test.ts](file:///d:/Healthcare/gateway/tests/e2eMilestone3.test.ts)
- **Root Cause:**
  1. `e2eMilestone3.test.ts` registered two temporary `PROVIDER` test accounts via Identity Service, incrementing `db_identity.id_counters` (`carepulse_id_PROVIDER`), and deleted `users` in `finally` **without** snapshotting and restoring `idCountersBefore`.
  2. `e2eMilestone3.test.ts` flushed `identity.user.registered` events for those ephemeral `e2e.prv.*` test users onto `vitlojas.events`, which delivered persistent copies into durable queues `q.directory.events` and `q.audit.events`. Because `e2eMilestone3.test.ts` never consumed `q.directory.events`, deleted test users accumulated inside `q.directory.events` and later poisoned subsequent Directory consumer runs.
- **Fix Applied:**
  1. Snapshot `idCountersBefore = await idCtx.prisma.idCounter.findMany()` before test setup and restore all counter `seq` values in `finally`.
  2. Open an isolated cleanup AMQP channel in `finally` to inspect and `ack` **only** messages in `q.directory.events` and `q.audit.events` matching `createdUserIds` (`aggregateId` or `payload.userId`), closing the cleanup channel cleanly so any non-matching messages remain requeued intact.
- **Verification:** Re-ran `npm --prefix gateway run test:e2e` (**PASS `3/3`**, exit `0`) and `tsc -p gateway/tsconfig.json --noEmit` (**PASS**, `GATEWAY_TSC_EXIT=0`).

---

### DEFECT-8.14-02 — Orphaned `e2e.prv.*` Rows in `db_directory.directory_user_refs` Caused `e2eRemainingServices.test.ts` Failure (`Unique constraint failed on care_pulse_id`) (FIXED & VERIFIED)

- **Observed Failure:** Initial Phase 8.14 run of `npm --prefix gateway run test:e2e:remaining` failed at `gateway/tests/e2eRemainingServices.test.ts:350` (`AssertionError [ERR_ASSERTION]: false !== true` waiting for `customerProfile && providerProfile && labProfile` RabbitMQ sync).
- **Root Cause Diagnosis:**
  1. Inspecting RabbitMQ `dlq.q.directory.events` revealed `3` dead-lettered messages: one Phase 8.11 ephemeral `booking.review.created` (`83dd8bf7-...`, `0` rows in `db_identity`/`db_directory`/`db_booking`) and two `identity.user.registered` events failing on `tx.directoryUserRef.upsert`: `Unique constraint failed on the fields: ('care_pulse_id')` for `CP-PRV-000013` and `CP-PRV-000014`.
  2. Inspecting `db_directory.directory_user_refs` confirmed `31` rows vs. `28` canonical users in `db_identity.users` — the extra `3` rows were orphaned `e2e.prv.*` records (`CP-PRV-000013`, `CP-PRV-000014`, `CP-PRV-000015` for `e2e.prv.9150cf49@gmail.com`, `e2e.prv.1a441988@gmail.com`, `e2e.prv.32853325@gmail.com`) previously written when stale `e2eMilestone3` messages drained out of `q.directory.events`.
  3. Notice why keeping the unique constraint on `directory_user_refs.care_pulse_id` in `identitySyncService.ts` is intentional security/data hygiene — the real fix was cleaning test-leaked data and preventing `e2eMilestone3` from polluting `q.directory.events`.
- **Remediation Executed (Transactional & Targeted):**
  1. Verified `0` matching rows in `db_identity.users`, `customer_profiles`, `provider_profiles`, and `lab_profiles` for the `3` orphaned `e2e.prv.*` UUIDs (`9ef1adaf-b064-4154-a780-4bf609bc7ab7`, `2fe8b5c2-c565-4c08-90b5-46087adabe2c`, `d745f719-5381-4aec-886d-ed2dca0b7080`).
  2. Removed those exact `3` rows transactionally (`DELETE 3`, `remaining_refs = 28`, matching `db_identity.users = 28`).
  3. Acked only verified ephemeral test/DLQ messages (`dlq.q.directory.events`: `3`, `q.audit.events`: audited test events, removed orphaned `q.test.e2e.9a5c1e` created when an intermediate `e2eMilestone3` run failed prior to cleanup).
- **Verification:** Re-ran `npm --prefix gateway run test:e2e:remaining` → **PASS (`8/8` end-to-end checks, Duration `26s`, exit `0`)**; verified all `18/18` RabbitMQ queues at `0` messages and `infra/migrations run reconcile` **PASS (`33/33 [MATCH]`, `₹0.00` financial variance, `28/28` user parity)**.

---

## 2. Sandbox Execution Environmental Findings (Not Code Defects)

1. **`booking-dispatch-service` initial sandbox run (`503`):** Returned `503` at health check inside Standard Sandbox because outbound loopback TCP sockets to PostgreSQL (`:5432`) and Redis (`:6379`) are blocked by sandbox policy. Re-running with `BypassSandbox: true` connected cleanly and passed all `9/9` checks (`exit 0`).
2. **Docker CLI & `npm audit` inside sandbox:** Blocked by Windows named pipe (`docker_engine`) and offline network policy; both succeeded with `BypassSandbox: true`.

---

## 3. Non-Blocking Advisories Recorded for Post-Freeze Maintenance

1. **Unused Legacy Components in `frontend/src` (`5` files):** `LocationMap.tsx`, `ProviderAnalyticsChart.tsx`, `ProviderCard.tsx`, `ProviderProfileModal.tsx`, and `config/firebase.ts` have zero references in `frontend/src`. Left untouched during freeze; safe to remove or archive later.
2. **Package Advisories (`npm audit --omit=dev`):**
   - `gateway` (`1 high` in `zod`) & microservices (`5 high` each in Prisma CLI toolchain `@prisma/config`/`deepmerge-ts`/`effect` + `zod`; plus `2 moderate` in `bullmq`/`semver` on notifications): `0 critical` across API Gateway & all `8` microservices.
   - `admin` (`3 high`: `follow-redirects`, `react-router`, `react-router-dom`) and `frontend` (`10 high, 1 critical`: unused `firebase@12` dependency chain + `axios`/`react-router*` + `ws`/`engine.io-client`).
   - `mobile` (`7 mod, 3 high, 2 critical`: Expo/Metro CLI tooling `cross-spawn` & `shell-quote`, plus `expo@58.0.22 -> 58.1.4` & `@expo/fingerprint` `minimatch`).
   - **Action Policy:** Avoided destructive `npm audit fix --force` under release freeze so locked Expo SDK 58 / Prisma 6 / React trees remain stable; target `axios 1.22.0`, `react-router-dom 7.18.8`, and removing unused `firebase` from `frontend/package.json` in a scheduled post-launch dependency hygiene sprint.
3. **Vite Chunk Size Advisory:** `frontend` JS (`1,410.40 kB`) and `admin` JS (`619.43 kB`) exceed Vite's `500 kB` informational limit; optional lazy route splitting recommended post-release.

---

## 4. Regression & Build Verification Matrix After Final Fix

- **Automated Test Files Executed:** **`21/21` PASS (`0 FAIL`)** (`infra` node tests `11/11`, `mobile` pricing `4/4`, `infra/migrations` `96/96`, `shared-messaging`, `identity` + `optionalConfig`, `directory`, `catalog-pricing`, `booking-dispatch`, `payment-ledger`, `media-document`, `notification-realtime` + `optionalConfig`, `compliance-support`, `gateway`, `productionSecurity`, `e2eMilestone3`, `e2eMilestone4`, `e2eRemainingServices`).
- **Compiles & Builds:** **`14/14` PASS (`0 FAIL`)** (`gateway`, `shared-messaging`, `8/8` microservices, `mobile`, `backend`, `frontend` Vite build, `admin` Vite build).
- **Compose Config & Reconciliation:** **`2/2` Compose configs PASS**, **`33/33` `[MATCH]`**, **`6/6` `id_counters` aligned**, **`₹0.00` financial variance**, **`18/18` RabbitMQ queues at `0`**, **`5/5` Docker volumes intact**.
- **Phase 8.13 Android Physical-Device Testing:** Remains **PAUSED (`5 PASS`, `0 FAIL`, `8 PENDING`)** with live Expo Go server `:8081` & backend `:5000` verified operational.

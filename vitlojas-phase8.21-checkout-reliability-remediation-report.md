# VITLOJAS – Phase 8.21 Checkout Reliability Remediation Report (Phase 8.19 T2)

**Date:** 2026-12-22
**Scope:** Strictly Phase 8.19 finding **T2** (`services/booking-dispatch-service/tests/bookingDispatchService.test.ts:200` intermittent HTTP `500` on `POST /api/v1/cart/checkout` when run sequentially after `catalogPricingService` tests). Phase 8.19 **T3** was explicitly excluded from this phase.
**Final Status:** **PASS** (T2 root causes fixed, regression-tested across standalone/sequential/all-8-services/all-5-gateway runs, Docker image rebuilt, `33/33` reconciliation & `₹0.00` financial variance confirmed).

---

## 1. Root Cause Analysis

Investigating the intermittent HTTP `500` reported in Phase 8.19 `task-15822` (and reproducing directly against compiled `services/booking-dispatch-service/dist/app.js` plus sequential execution in `task-16135`) isolated **two distinct HTTP `500` mechanisms** in `CartController.checkoutCart` (`services/booking-dispatch-service/src/controllers/cartController.ts`) along with **three diagnostic/test isolation contributors**:

1. **Primary Timing / Contention Cause (`P2028` Interactive Transaction Expiration -> HTTP `500`):**
   - `checkoutCart` executed 6+ sequential SQL operations inside `prisma.$transaction(...)` using Prisma's default interactive transaction limits (`maxWait: 2000 ms`, `timeout: 5000 ms`).
   - During concurrent heavy load (e.g., `task-15822` parallel `expo export` + observed `27.07s` PostgreSQL WAL checkpoints in `vitlojas-postgres`, or host pause/slowdown as also observed at `services/identity-service/tests/identityService.test.ts:312` during `task-16135`), exceeding `5000 ms` inside the interactive transaction caused Prisma to fail with **`P2028`** (`Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction. The timeout for this transaction was 5000 ms...`), bubbling to HTTP `500`.
   - **Direct Reproduction (`Repro-B` via temporary `scratch/repro-821.cjs`, since removed):** Holding a `FOR UPDATE` row lock + `pg_sleep(5.5)` on `diagnostic_carts` caused `POST /api/v1/cart/checkout` to fail at `elapsedMs: 5341` (`5295 ms` inside tx) with `P2028` -> HTTP `500`.

2. **Secondary Race / Concurrency Cause (`P2025` Non-Atomic Cart Delete -> HTTP `500`):**
   - `checkoutCart` previously read the cart outside the transaction, created the `Booking` inside `$transaction`, and called `await tx.diagnosticCart.delete({ where: { id: cart.id } })` at the end.
   - Under concurrent/duplicate checkout requests for the same cart, the second transaction saw the already-deleted cart row and threw Prisma **`P2025`** (`No record was found for a delete.`), returning HTTP `500` instead of `409 Conflict`.
   - **Direct Reproduction (`Repro-A`):** `Promise.all` sending two simultaneous checkouts for the same cart returned `{ r1Status: 500, r2Status: 201 }`.

3. **Contributing Diagnostic & Test Isolation Gaps:**
   - `services/booking-dispatch-service/src/app.ts` error middleware previously lacked `console.error` logging for `status >= 500` (silently hiding underlying Prisma codes like `P2028`/`P2025`).
   - `services/booking-dispatch-service/tests/bookingDispatchService.test.ts` mocked `catalogServiceUrl`, `directoryServiceUrl`, and `paymentServiceUrl`, but left `complianceServiceUrl` pointing to closed `127.0.0.1:4008` (`bookingUtils.callInternalJson` hit loopback `ECONNREFUSED` and silently fell back), and line `200` failed without printing the response body.

---

## 2. Minimal Safe Changes Implemented

Only `services/booking-dispatch-service` files scoped to T2 were modified (no unrelated business logic changes, no production cutover, no MongoDB writes):

1. **[`services/booking-dispatch-service/src/controllers/cartController.ts`](file:///d:/Healthcare/services/booking-dispatch-service/src/controllers/cartController.ts)**
   - Configured explicit interactive transaction budgets: `{ maxWait: 10000, timeout: 15000 }` on `addToCart` and `batchSetCart` `$transaction`, and `{ maxWait: 10000, timeout: 20000 }` on `checkoutCart` `$transaction`.
   - Moved cart removal **first** inside `checkoutCart`'s `$transaction` using atomic `tx.diagnosticCart.deleteMany({ where: { id: cart.id } })`; if `claimed.count === 0`, throws an explicit `409` error (`'Your cart was already checked out or cleared.'`) instead of allowing `P2025` `500`.
   - Added a bounded 3-attempt retry loop on Prisma `P2002` (`bookingNumber` collision).

2. **[`services/booking-dispatch-service/src/app.ts`](file:///d:/Healthcare/services/booking-dispatch-service/src/app.ts#L72-L85)**
   - Added server-side logging on 5xx responses:
     `if (status >= 500) console.error('[booking-dispatch-service] Error:', { requestId: req.requestId, code: err?.code, message: err?.message });`

3. **[`services/booking-dispatch-service/tests/bookingDispatchService.test.ts`](file:///d:/Healthcare/services/booking-dispatch-service/tests/bookingDispatchService.test.ts)**
   - Mocked `/api/v1/policies/internal/booking-snapshot` on `mockServer` and set `bookingConfig.complianceServiceUrl = mockUrl`.
   - Added explicit assertion on `DELETE /api/v1/cart/item/${svcId150}` (`200`) and failure payload diagnostics at `checkout.status` (`line 200`).
   - Added section `[booking-test] 10. Regression (T2): Concurrent double-checkout 409 guard & >5s DB lock resilience`:
     - Concurrent `Promise.all` double-checkout -> verifies exact status set `[201, 409]` (zero `500`s).
     - Contended checkout under `FOR UPDATE` + `pg_sleep(5.5)` lock -> verifies checkout succeeds with `201` (resilient past `5000 ms`).
     - Cleans up `regressCustId` and all created test bookings/outbox rows in `finally`.
   - Temporary reproduction script `scratch/repro-821.cjs` was removed after confirming reproduction.

---

## 3. Verification & Test Evidence

| Check | Command / Task | Result | Key Counts & Evidence |
| :--- | :--- | :--- | :--- |
| Service Build & Typecheck (pre-docker) | `npm --prefix services/booking-dispatch-service run build` (`task-16199`) & `npx --prefix services/booking-dispatch-service tsc --noEmit -p services/booking-dispatch-service/tsconfig.json` (`task-16211`) | **PASS** | Exit `0` (`Prisma Client v6.19.3`, `TSC_EXIT=0`) |
| Standalone `booking-dispatch` + Sequential `catalog-pricing -> booking-dispatch` | `task-16199` | **PASS** | Standalone `10/10` (`[booking-test] ALL CHECKS PASSED`, incl. Section 10 T2 Regression); Sequential `catalog-pricing` (`6/6`) -> `booking-dispatch` (`10/10`), `TASK_7_PASSED` (`1m17s`) |
| Sequential All 8 Microservices + All 5 Gateway Suites | `task-16204` (`3m0s`) | **PASS** | `identity` (`7/7`), `directory` (`6/6`), `catalog-pricing` (`6/6`), `booking-dispatch` (`10/10`), `payment-ledger` (`9/9`), `media` (`6/6`), `notification` (`9/9`), `compliance` (`6` numbered sections), Gateway `test` (`6/6`), `test:security` (`5/5`), `test:e2e` (`3/3`), `test:e2e:m4` (`3/3`), `test:e2e:remaining` (`8/8` incl. `/api/v1/cart/checkout`); `ALL_8_SERVICES_AND_5_GATEWAY_PASSED` |
| Pre-edit Repeated Sequential Check | `task-16149` | **PASS** | `3/3` iterations of `catalog-pricing` -> `booking-dispatch` passed |
| `booking-dispatch-service` Docker Image Rebuild | `docker compose -p healthcare --env-file .env.production.example -f docker-compose.yml -f docker-compose.prod.yml build booking-dispatch-service` (`task-16225`) | **PASS** | `BUILD_EXIT=0`; `sha256:0c3b9396cab7a9ede777c6319d4396f6d9aa6fbd51d828d9795598a90c8da1bc`, `Created=2026-12-22T07:48:16.794395137Z` (preserves Phase 8.20 `stale_count=0`) |
| MongoDB ↔ PostgreSQL Parity & Financial Reconciliation | `npm --prefix infra/migrations run reconcile` (`task-16230`) | **PASS** | `32 [MATCH] + 1 [EPHEMERAL] = 33/33`, `[Financial SUM Parity Check] EXACT MATCH (₹0.00 variance)`, `Orphan refunds=0`, `RECONCILE_EXIT=0` |
| Staging DB Hygiene & Continuity | Read-only SQL on `db_booking`, `docker ps`, `docker volume ls`, disk check, HTTP checks | **PASS** | `db_booking`: `bookings=6`, `diagnostic_carts=0`, `diagnostic_cart_items=0`, `reviews=0`, `outbox_events=22` (`booking.review.created`, `published=t`); `4/4` staging infra containers healthy; `5/5` `healthcare_vitlojas_*` volumes intact; `C:\ 5.57 GB`, `D:\ 11.95 GB`; `LEGACY_5000=200`, `EXPO_8081=packager-status:running` |

### Summary Counts (Phase 8.21 Scope)
- **PASS:** `8` verification tracks (`tsc --noEmit`, `booking-dispatch` build, standalone `booking-dispatch` `10/10`, sequential `catalog-pricing -> booking-dispatch`, full `8` microservices + `5` gateway suites, Docker image rebuild, `33/33` & `₹0.00` reconciliation, staging continuity/DB hygiene)
- **FAIL:** `0`
- **BLOCKED (External / Production Gate — carried from Phase 8.19/8.20):** Production provisioning/cutover external prerequisites (`6` external production blockers identified in earlier phases remain external until provisioning)
- **PENDING:** Phase 8.19 **T3** (explicitly deferred out of Phase 8.21); physical Android Expo Go manual device tests remain `5 PASS / 8 PENDING`

---

## 4. Remaining Risks & Notes

1. **Other Default 5s Interactive `$transaction` Call Sites (Untouched by Design):**
   - `services/booking-dispatch-service/src/controllers/bookingController.ts` (e.g., `createOnlineBooking` at `L348`) and other services (`reviewController.ts`, `identity-service`, where `identityService.test.ts:312` hit `P2028` during a host suspend pause in `task-16135`) still use Prisma's default `5000 ms` interactive transaction timeout where `{ maxWait, timeout }` was not explicitly configured. Left untouched in Phase 8.21 to maintain minimal blast radius on T2.
2. **Test Review Outbox Accumulation in `db_booking`:**
   - `reviewController.ts` writes `booking.review.created` outbox rows using `aggregateId: created.id` (review UUID), so `bookingDispatchService.test.ts` booking-ID cleanup leaves one `booking.review.created` outbox row per test run (`outbox_events` moved from `15` to `22` across 7 runs, all marked `published=t`, with `bookings=6`, `reviews=0`, and `diagnostic_carts=0` unaffected).
3. **Unchanged Out-of-Scope Items:**
   - Phase 8.19 **T3** (Git baseline commit / runbook cleanup) was not started per strict scope boundary.
   - All `5` `healthcare_vitlojas_*` Docker volumes, MongoDB Atlas data, legacy backend `:5000`, and Expo Go LAN server `:8081` remain completely intact and operational.

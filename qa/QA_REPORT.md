# VITLOJAS Full App QA Audit Report (STOP Gate)

**Date:** 2027-01-02  
**Branch:** `qa/audit`  
**Stack Tested:** Live Docker microservices (`api-gateway` `:5000`, 8 PostgreSQL 16 services, Redis 7, RabbitMQ 3.13, RustFS) + Vite dev servers (`frontend` `:5173`, `admin` `:5174`) + Headless Chrome CDP  
**Production Code Modified:** **None** (Phase 6 fixes are blocked pending explicit approval)

---

## Executive Summary

| Phase | Scope | Result Summary |
| :--- | :--- | :--- |
| **Phase 0** | System Map & Seed Accounts | Complete (`11` QA accounts seeded cleanly via `qa/scripts/seed.mjs`) |
| **Phase 1: Patient** | API + Live Web (`:5173`) | **API:** 11 PASS, 5 FAIL, 1 BLOCKED (Razorpay) \| **Web:** Home/Login/Cart/404-shell/12 auth routes PASS; `/services/laboratory-test` 404 FAIL; no catch-all 404 page; logout modal/redirect re-check needed |
| **Phase 1: Provider / Lab / Employee / Clinic** | API + Live Web (`:5173`) | **CRITICAL:** Unverified provider can toggle ONLINE (`200`); `/providers/earnings/monthly`, `/owner/earnings`, `/owner/financials` return **502**; `/providers/earnings` & `/labs/me` return **500**; Employee ID uses **6 digits** (`VIT-LAB-000001..000003`) |
| **Phase 1: Admin** | API (19 routes) + Live Web (`:5174`) | **19/19** core Admin API routes return `200`; **15/15** Admin Web routes loaded with `0` console/HTTP errors & `0` overflow (`/adult-care` alias still active); cross-service user bookings (`502`) & complaints (`500`) **FAIL** |
| **Phase 2: Cross-Role E2E** | Physio / OT / Elder Care / Lab | **PASS:** Atomic concurrent double-claim race (`200`/`409`, `1` winner), OT/Elder Care creation, Lab multi-test cart → checkout → assign employee → collect sample. **Note:** Physio completion & Lab PDF report upload hit test-script input omissions (re-verify in Phase 6) |
| **Phase 3: Business Rules** | Pricing / Tampering / Sort / Dates | **PASS:** Authoritative server pricing ignores `totalAmount: 1`/`discount: 9999` (`₹450`); `Lab Test` strictly sorted ascending (`146` tests, `₹40–₹3200`); Cart shows `₹351` (`> ₹350`) threshold. **FAIL:** Past `bookingDate` (`2020-01-01`) accepted with **HTTP 201** |
| **Phase 4: Security** | Gateway / RBAC / IDOR / Uploads / Socket.IO | **CRITICAL FAIL:** `/api/v1/support/internal/user-complaints/:userId` reachable by `CUSTOMER` (**HTTP 200**)! **PASS:** 11/11 RBAC matrix, IDOR (`403`), `.exe` upload rejected (`400`), forged webhook HMAC rejected (`400`), Socket.IO rejects missing/invalid JWT and allows valid JWT |
| **Phase 5: Reliability** | Docker Networking / RabbitMQ / Outbox | **CRITICAL FAIL:** 6 missing `*_SERVICE_URL` vars in `docker-compose.yml`; **HIGH:** `q.media.events` has `0` consumers. **PASS:** All DLQs `0`, all 8 `outbox_events` tables `0` unpublished |

---

## Verified Findings (Ordered by Severity)

### CRITICAL

#### C-01 — Internal Endpoint `/api/v1/support/internal/*` Exposed Through API Gateway
- **Evidence:** `SEC-01` — Calling `GET /api/v1/support/internal/user-complaints/:userId` with a normal **`CUSTOMER`** token returned **HTTP 200**. All 10 other `/*/internal` prefixes returned `403`.
- **Root Cause:** [gateway/src/app.ts](file:///d:/Healthcare/gateway/src/app.ts#L113-L126) omits `/api/v1/support/internal` from the external blocklist, while the proxy injects `x-internal-service-secret` on forwarded requests.
- **Recommended Fix:** Add `'/api/v1/support/internal'` to the blocklist array in `gateway/src/app.ts` and add a gateway unit test verifying `403` for every service's `/internal` prefix.

#### C-02 — Missing Internal `*_SERVICE_URL` Env Vars in `docker-compose.yml` Break Cross-Service APIs (Live HTTP 502 / 500)
- **Evidence:**
  - `REL-01`: Missing env vars detected in live containers:
    - `vitlojas-identity-service`: `BOOKING_SERVICE_URL`
    - `vitlojas-directory-service`: `BOOKING_SERVICE_URL`, `PAYMENT_SERVICE_URL`, `COMPLIANCE_SERVICE_URL`
    - `vitlojas-booking-dispatch-service`: `PAYMENT_SERVICE_URL`
    - `vitlojas-payment-ledger-service`: `COMPLIANCE_SERVICE_URL`
  - **Live Failures Caused:**
    - `GET /api/v1/providers/earnings/monthly?year=2027` → **HTTP 502** (also reproduced live in Chrome on `/provider/earnings` with 2 console errors!)
    - `GET /api/v1/owner/earnings` → **HTTP 502**
    - `GET /api/v1/owner/financials` → **HTTP 502** (also reproduced live in Chrome on `/lab/profile` and `/lab/tests`!)
    - `GET /api/v1/admin/users/:carePulseId/bookings` → **HTTP 502**
    - `GET /api/v1/admin/users/:carePulseId/complaints` → **HTTP 500**
- **Root Cause:** Services fall back to `http://127.0.0.1:400x` inside Docker when the env vars are absent.
- **Recommended Fix:** Add all 6 missing `*_SERVICE_URL` env vars to [docker-compose.yml](file:///d:/Healthcare/docker-compose.yml) (and verify container startup & cross-service endpoints return `200`).

#### C-03 — Unverified Provider Can Toggle ONLINE
- **Evidence:** `PRV-API-02V2` — `qa-provider-3` (`verificationStatus: PENDING_VERIFICATION`) sent `PATCH /api/v1/provider/availability { isAvailable: true }` and received **HTTP 200**: `"You are now ONLINE and ready to receive service requests."`
- **Root Cause:** [providerDirectoryController.ts](file:///d:/Healthcare/services/directory-service/src/controllers/providerDirectoryController.ts#L306-L318) saves `isAvailable: nextAvailable` without rejecting unverified accounts first (even though line 281 checks `isVerified` for eligibility calculation).
- **Recommended Fix:** Guard `updateProviderAvailability` so turning `isAvailable: true` returns `403` when `userRef.verificationStatus !== 'VERIFIED'` (or account is blocked/suspended).

---

### HIGH

#### H-01 — Route Mismatches & Unhandled Non-UUID Crashes (`HTTP 500`) in `directory-service`
- **Evidence:**
  - `GET /api/v1/labs/me` → **HTTP 500** (`found 'm' at 1` Prisma UUID error — `directoryRoutes.ts` only mounts `PUT /labs/me`, so `GET` falls into `getLabById("me")`).
  - `GET /api/v1/providers/earnings` → **HTTP 500** (`found 'r' at 3` Prisma UUID error — `directoryRoutes.ts` only mounts `/providers/earnings/monthly`).
  - `GET /api/v1/providers/not-a-valid-uuid` & `/labs/not-a-valid-uuid` → **HTTP 500** (`DIR-API-UUID`).
- **Recommended Fix:** Add UUID validation returning `400`/`404` on `getProviderById` / `getLabById`, implement `GET /labs/me` (or remove proxy mismatch), and align `/providers/earnings` route.

#### H-02 — Broken Footer Link `/services/laboratory-test` Returns HTTP 404
- **Evidence:** `PAT-API-08` & `PAT-WEB-06R` — [Footer.tsx](file:///d:/Healthcare/frontend/src/components/Footer.tsx#L56) links to `/services/laboratory-test`, which calls `GET /api/v1/services/categories/laboratory-test` (**HTTP 404**) and renders **"Could not load service category — Service category not found"**. The active DB slug is `lab-test` (`/services/lab-test` returns `200` with 146 tests).
- **Recommended Fix:** Update `Footer.tsx:56` (and `HeroCarousel.tsx:29` if it navigates via slug) to `/services/lab-test` — or add a backend slug alias mapping `laboratory-test` → `lab-test`.

#### H-03 — `GET /api/v1/services?categorySlug=lab-test` Ignores Filter
- **Evidence:** `PAT-API-07` — `?categorySlug=lab-test` returned all `165` active services instead of `146`. Only `?categoryId=<uuid>` works.
- **Root Cause:** [serviceController.ts](file:///d:/Healthcare/services/catalog-pricing-service/src/controllers/serviceController.ts#L123-L136) only reads `req.query.categoryId`.
- **Recommended Fix:** Support `req.query.categorySlug` lookup (resolving category ID or filtering via relation).

#### H-04 — Provider Discovery Missing 5 km Radius Filter & Exposing Public PII
- **Evidence:** `PAT-API-10` — `GET /api/v1/providers` returned `qa-provider-2` (~10.1 km away from Rajwada) while `/labs` properly excluded `qa-lab-2` (~11.8 km away). Also exposed `email` or `phone` in the public provider response.
- **Recommended Fix:** Strip `email`/`phone` from public `/providers` DTOs, and confirm whether 5 km Haversine filtering should apply to `/providers` & dispatch when `lat`/`lng` are supplied.

#### H-05 — Past `bookingDate` (`2020-01-01`) Accepted (`HTTP 201`)
- **Evidence:** `BR-04` — `POST /api/v1/bookings` with `bookingDate: '2020-01-01'` succeeded with **HTTP 201** (`Booking created successfully`).
- **Root Cause:** [bookingController.ts](file:///d:/Healthcare/services/booking-dispatch-service/src/controllers/bookingController.ts#L240-L243) only checks truthiness of `bookingDate`.
- **Recommended Fix:** Validate `YYYY-MM-DD` format and reject dates strictly before today in IST (`Asia/Kolkata`) with `400`.

#### H-06 — `CustomerDashboard` Calls Forbidden Endpoint `PATCH /bookings/:id/status`
- **Evidence:** `PAT-API-14` — [CustomerDashboard.tsx](file:///d:/Healthcare/frontend/src/pages/CustomerDashboard.tsx#L64) calls `PATCH /bookings/:id/status`, which returns **HTTP 403** for `CUSTOMER` (must call `/bookings/:id/cancel`).
- **Recommended Fix:** Switch `CustomerDashboard.tsx:64` to `PATCH /bookings/${cancelTargetId}/cancel`.

#### H-07 — Lab Employee ID Uses 6 Digits (`VIT-LAB-000001`) Instead of 4 Digits
- **Evidence:** `LAB-API-03` & fresh `seed.mjs` output — created `["VIT-LAB-000003","VIT-LAB-000002","VIT-LAB-000001"]`.
- **Recommended Fix:** Align employee ID generator to `VIT-LAB-0001` format (4-digit zero padding) if required by spec.

#### H-08 — RabbitMQ `q.media.events` Has `0` Consumers
- **Evidence:** `REL-02` — `rabbitmqctl list_queues` confirms `q.media.events\t0\t0` (while `q.directory.events`, `q.booking.events`, `q.audit.events`, `q.notification.events`, `q.payment.events` each have `1` consumer and all DLQs have `0` messages).
- **Recommended Fix:** Wire a consumer in `media-document-service` for `identity.user.deleted` (with Redis idempotency) to avoid orphaned media records.

#### H-09 — Guest `POST /api/v1/bookings/pricing-quote` Blocked by Gateway (`HTTP 401`)
- **Evidence:** `PAT-API-12` — Gateway enforces `authenticate` even though `booking-dispatch-service` uses `optionalBookingAuth`.
- **Recommended Fix:** Use `optionalAuthenticate` on `/api/v1/bookings/pricing-quote` in `gateway/src/app.ts` if guest quotes are intended.

---

### MEDIUM / LOW

- **M-01 — Unverified `LAB_EMPLOYEE` Can Login & Read `/employee/bookings` (`HTTP 200`):** `qa-emp-2` (`PENDING_VERIFICATION`) logged in and accessed `/employee/bookings` (`EMP-API-02V2`). Suspended employee `qa-emp-3` was properly blocked (`403`). Confirm whether unverified collectors should be blocked from active bookings.
- **M-02 — Missing Catch-All 404 Route in Customer/Provider Web App:** [frontend/src/App.tsx](file:///d:/Healthcare/frontend/src/App.tsx) has no `<Route path="*">`; visiting `/this-route-does-not-exist-qa` renders only Navbar + Install banner + Footer (`PAT-WEB-09B`).
- **M-03 — Legacy `/adult-care` Alias Still Live in Admin Portal:** [admin/src/App.tsx](file:///d:/Healthcare/admin/src/App.tsx#L94) & line `377` still serve `/adult-care` (`ADM-WEB`).
- **M-04 — Auth Rate Limiter Shared Across `/auth/*` & `/documents/upload`:** `auth_ip` (`60 req / 15 min` on `vitlojas:rl:auth_ip:<ip>`) throttles cleanly (`429`), but sharing one IP bucket across OTP, login, register, and uploads can block shared-NAT clinics/offices or multi-step QA.
- **M-05 — Booking Wizard Confirm Button / Logout Confirmation Check:** `PAT-WEB-08R` completed Steps 1→2→3→browser Back→3→4 cleanly, and `PAT-WEB-10R` clicked Log Out on `/customer/menu` without immediately clearing `token` (likely confirmation dialog or handler mismatch — re-verify interactively during Phase 6).
- **L-01 — Fresh `db_compliance` Only Has 2 Policies vs 13 in Prior Backup:** Because only `db_catalog` was restored from backup, `db_compliance` has `2` policies instead of `13`.

---

## Saved Scope Decisions & Untested / Blocked Items
- **Razorpay Live Checkout:** `BLOCKED` (Deferred by owner; cash-on-visit, payment state, tamper guards, and webhook HMAC rejection `400` were audited).
- **Coupons:** `BLOCKED` (Cancelled by owner).
- **External Integrations (No Local Keys):** BlackSMS (`DEV_OTP_BYPASS=true`), Firebase FCM, Expo Push, AWS SES, Gemini AI marked `BLOCKED`.
- **Mobile Device / Emulator Live Render:** Not executed in this environment (no Android/iOS emulator attached).
- **Admin Sub-routes `/pricing`, `/reports`, `/complaints`:** Returned shell (`len=455`) — likely mounted at different route names in `admin/src/App.tsx`; verify actual Admin route paths before Phase 6 UI checks.
- **E2E Follow-ups:** Re-run Physio OTP start→complete→review (script missed exact OTP column name) and Lab PDF report upload (pass `customerId` alongside `bookingId`).

---

## Result Artifacts
- [phase1a-patient-api-results.json](file:///d:/Healthcare/qa/phase1a-patient-api-results.json)
- [phase1b-patient-web-recheck.json](file:///d:/Healthcare/qa/phase1b-patient-web-recheck.json)
- [phase1c-roles-api-v2-results.json](file:///d:/Healthcare/qa/phase1c-roles-api-v2-results.json)
- [phase1e-admin-web-results.json](file:///d:/Healthcare/qa/phase1e-admin-web-results.json)
- [phase2-3-e2e-rules-results.json](file:///d:/Healthcare/qa/phase2-3-e2e-rules-results.json)
- [phase4-5-security-reliability-results.json](file:///d:/Healthcare/qa/phase4-5-security-reliability-results.json)

---

## STOP Gate — Approval Required Before Phase 6 Fixes
Please confirm which fixes you approve starting first (recommended Batch 1 = Critical + High security/crash bugs):
1. **Batch 1 (CRITICAL):** `C-01` (`/support/internal` block in Gateway), `C-02` (6 missing `*_SERVICE_URL` vars in `docker-compose.yml`), `C-03` (block unverified providers from going ONLINE).
2. **Batch 2 (HIGH):** `H-01` (`labs/me`, `providers/earnings`, non-UUID `500`s), `H-02` (`/services/laboratory-test` footer link), `H-03` (`?categorySlug=`), `H-05` (past `bookingDate`), `H-06` (`CustomerDashboard` cancel endpoint), `H-08` (`q.media.events` consumer), `H-09` (guest `pricing-quote`).
3. **Decisions Needed:**
   - Should `H-04` add 5 km filtering to **providers** (matching labs) and strip `email`/`phone` from public provider responses?
   - Should `H-07` change employee IDs from 6-digit (`VIT-LAB-000001`) to 4-digit (`VIT-LAB-0001`)?
   - Should `M-01` block unverified `LAB_EMPLOYEE` accounts from viewing/accepting bookings?

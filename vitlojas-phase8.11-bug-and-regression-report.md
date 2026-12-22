# VITLOJAS – PHASE 8.11: BUG TRIAGE, FIXES & REGRESSION REPORT

**Date:** 2026-12-20  
**Unresolved Bugs:** `0` (`CRITICAL`: `0`, `HIGH`: `0`, `MEDIUM`: `0` remaining / `4` fixed, `LOW`: `1` informational standalone-boot note)

---

## 1. Confirmed Defects Found, Fixed & Verified

| ID | Severity | Component | Reproducible Failure | Fix Implemented | Post-Fix Verification |
|---|---|---|---|---|---|
| **BUG-001** | `MEDIUM` | [gateway/tests/productionSecurity.test.ts](file:///d:/Healthcare/gateway/tests/productionSecurity.test.ts) | `npm --prefix gateway run test:security` failed at line 53 expecting `/FIREBASE_PROJECT_ID/` because Phase 8.8 gated Firebase & SES behind `FCM_ENABLED=true` and `SES_ENABLED=true`. | Updated assertions to explicitly cover both disabled (`false`) and enabled (`true`) production configurations for Identity & Notification services. | `npm --prefix gateway run test:security` **PASS** (`5/5` groups) |
| **BUG-002** | `MEDIUM` | [admin/src/pages/SmartPricingPage.tsx](file:///d:/Healthcare/admin/src/pages/SmartPricingPage.tsx) | Hardcoded `const API_BASE = '/api/v1'` with raw `axios` bypassed `adminApi` (`getAdminApiBaseUrl()`), failing in Vite standalone dev against Gateway (`:5000` / `:15000`) & omitting Bearer header on `/pricing/preview`; line 602 rendered literal `$₹0$`. | Switched all `/pricing/*` & `/services/*` requests to `adminApi` and replaced `($₹0$)` with `(₹0)`. | `admin vite build` (`1591 modules`) + Chrome Playwright verified `FREE (₹0)` & live `Calculate Authoritative Breakdown` **PASS** |
| **BUG-003** | `MEDIUM` | [admin/src/pages/DiagnosticBookingsPage.tsx](file:///d:/Healthcare/admin/src/pages/DiagnosticBookingsPage.tsx) | Imported `adminApi` yet still defined `const API_BASE = '/api/v1'` and used raw `axios.get(...)` for `loadBookings()`. | Removed `API_BASE`/raw `axios` and switched `loadBookings()` to `adminApi.get(...)`. | `admin vite build` + Chrome Playwright `/diagnostic-bookings` **PASS** |
| **BUG-004** | `MEDIUM` | [gateway/tests/e2eMilestone4.test.ts](file:///d:/Healthcare/gateway/tests/e2eMilestone4.test.ts) | Cleaned up synthetic test users/profiles yet omitted restoring `db_identity.id_counters`, incrementing `carepulse_id_CUSTOMER`, `carepulse_id_LAB`, and `carepulse_id_LAB_EMPLOYEE` by `+1` and breaking `reconcile` counter parity. | Restored staging `id_counters` transactionally back to baseline (`8`, `2`, `1`) and added `idCountersBefore` snapshot/restore in `finally`. | Re-ran `test:e2e:m4` + `infra/migrations run reconcile`: **`[RECONCILIATION PASSED]`** (`6/6` counters, `₹0.00` variance) |

### Informational Note (`LOW` — Non-Defect in Docker Compose)
- `services/identity-service/src/app.ts:22`, `services/directory-service/src/app.ts:31`, `services/catalog-pricing-service/src/app.ts:18`, and `services/media-document-service/src/app.ts:16` instantiate default `new PrismaClient()` expecting `process.env.DATABASE_URL` (always injected by Docker Compose). Running `node dist/server.js` bare outside Docker requires `DATABASE_URL` in env. Left unchanged to preserve Docker Compose & technical freeze scope.

---

## 2. Final Regression Matrix (Run After All Code Fixes)

| Suite / Platform | Command / Method | Result |
|---|---|---|
| **Gateway Security & Core + M4/Remaining E2E** | `test:security`, `test`, `test:e2e:m4`, `test:e2e:remaining` | **PASS (`4/4` suites, `exit 0`)** |
| **All 8 Microservice Suites** | `npm --prefix services/* test` (`identity`, `directory`, `catalog`, `booking`, `payment`, `media`, `notification`, `compliance`) | **PASS (`8/8` suites, `exit 0`)** |
| **Live Chrome Browser Acceptance** | `phase811_acceptance_runner.mjs` (`8` services + Gateway + Vite Web/Admin) | **PASS (`36/36` checks, `0` pageErrors, `0` 5xx)** |
| **Web & Admin Builds** | `frontend run build`, `admin run build` | **PASS (`1678` & `1591` modules)** |
| **Mobile (Android & iOS Shared Code)** | `mobile/tests/labThresholdPricing.test.ts` + `tsc -p mobile/tsconfig.json --noEmit` | **PASS (`4/4` ₹350 tests, `0` TS errors)** |
| **Final Staging DB Reconciliation & Volumes** | `npm --prefix infra/migrations run reconcile` + `docker volume ls` | **PASS (`33/33 [MATCH]`, `6/6` counters, `₹0.00` variance, `5/5` volumes)** |

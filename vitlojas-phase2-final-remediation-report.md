# VITLOJAS – Phase 2 Final Remediation Implementation Report

**Date:** 2026-12-17  
**Repository:** `d:\Healthcare`  
**Verification Reference:** [vitlojas-phase2-final-verification-report.md](file:///d:/Healthcare/vitlojas-phase2-final-verification-report.md)  
**Final Staging Readiness Verdict:** **READY FOR MILESTONE 5 STAGING ETL (All Code/API FAIL Findings Resolved; Operational ETL Steps Remain Gated Until Approval)**

---

## 1. Exact Files Changed

### Phase 1 – Business Rule Fixes (`<= ₹350` Charged / `> ₹350` FREE)
1. [mobile/src/utils/labPricing.ts](file:///d:/Healthcare/mobile/src/utils/labPricing.ts) *(new)* — Shared `calculateMobileLabPricing(subtotalInput, labFeeInput, thresholdInput)` helper enforcing strict `subtotal > threshold` (`isFreeVisit = subtotal > threshold`) and `amountNeededForFree = threshold + 1 - subtotal`.
2. [mobile/src/screens/customer/BookServiceScreen.tsx](file:///d:/Healthcare/mobile/src/screens/customer/BookServiceScreen.tsx#L25-L390) — Replaced `subtotal >= threshold` with `calculateMobileLabPricing`, updated `₹350+` strings to `> ₹350` at lines `665`, `768`, `1299`, and fixed shortfall tip calculation (`threshold + 1 - subtotal`) at line `1304`.
3. [frontend/src/pages/BookingWizardPage.tsx](file:///d:/Healthcare/frontend/src/pages/BookingWizardPage.tsx#L1794-L1796) — Updated footer copy from `(FREE for orders ₹350 and above across Indore)` to `(FREE for orders strictly above ₹350 across Indore)`.

### Phase 2 – API Compatibility & Clinic Manual Booking RBAC
4. [services/media-document-service/src/controllers/mediaController.ts](file:///d:/Healthcare/services/media-document-service/src/controllers/mediaController.ts#L330-L535) — Added `getMyReports`, `getBookingReports` (IDOR-checked), `replaceReport` (magic-byte check + private RustFS upload + atomic `SUPERSEDED` revision & `ReportCorrectionHistory` + audit log), and `adminVerifyDocument` (`ADMIN` document status/rejectionReason updates).
5. [services/media-document-service/src/routes/mediaRoutes.ts](file:///d:/Healthcare/services/media-document-service/src/routes/mediaRoutes.ts#L36-L70) — Mounted `GET /reports/my-reports`, `GET /reports/booking/:bookingId`, `PUT|POST /reports/:id/replace`, and `POST /admin/verify-document/:docId`.
6. [services/payment-ledger-service/src/controllers/refundController.ts](file:///d:/Healthcare/services/payment-ledger-service/src/controllers/refundController.ts#L132-L240) — Enhanced `getRefundHistory` (role-isolated `?status` & `?bookingId` filter + `count`) and added `retryRefund` (`POST /:refundId/retry`, `ADMIN`-only).
7. [services/payment-ledger-service/src/routes/paymentRoutes.ts](file:///d:/Healthcare/services/payment-ledger-service/src/routes/paymentRoutes.ts#L39-L55) — Mounted `GET /refunds/` and `POST /refunds/:refundId/retry`.
8. [services/booking-dispatch-service/src/controllers/bookingController.ts](file:///d:/Healthcare/services/booking-dispatch-service/src/controllers/bookingController.ts#L223-L495) — Added clinic default address handling for manual walk-in bookings, enforced `CLINIC` ownership on `createManualBooking` (forcing `clinicId = req.user.id`, blocking cross-clinic/lab spoofing with `403`), and implemented `getProviderPendingCount`.
9. [services/booking-dispatch-service/src/routes/bookingRoutes.ts](file:///d:/Healthcare/services/booking-dispatch-service/src/routes/bookingRoutes.ts#L55-L56) — Updated `POST /bookings/manual` roles to `ADMIN, CLINIC` and mounted `GET /bookings/pending-count`.
10. [services/booking-dispatch-service/src/app.ts](file:///d:/Healthcare/services/booking-dispatch-service/src/app.ts#L57-L66) — Mounted `GET /api/v1/provider/pending-count` and `GET /api/v1/providers/pending-count`.
11. [gateway/src/app.ts](file:///d:/Healthcare/gateway/src/app.ts#L111-L136) — Routed `POST /api/v1/admin/verify-document/:docId` (`ADMIN`) to Media Service, `GET /api/v1/provider/pending-count` & `/api/v1/providers/pending-count` (`PROVIDER, CLINIC, ADMIN`) to Booking Service, and added `/api/v1/auth/deactivate-account` & `/api/v1/auth/verify-self` to Gateway authentication enforcement.

### Phase 3 – Identity Compatibility
12. [services/identity-service/src/controllers/authController.ts](file:///d:/Healthcare/services/identity-service/src/controllers/authController.ts#L834-L960) — Added:
    - `deactivateAccount`: Authenticated self-deactivation (`ADMIN` blocked `403`, bumps `tokenVersion`, revokes Redis sessions, emits `identity.user.status_updated` Outbox event).
    - `verifySelf`: Strictly blocked (`403`) in non-dev environments and for `CUSTOMER`, `LAB_EMPLOYEE`, and `ADMIN`.
    - `sendRegisterEmailOtp` / `verifyRegisterEmailOtp`: Explicit `400 EMAIL_OTP_DISABLED` response enforcing mobile SMS OTP.
    - `retiredPasswordRoute`: Explicit `410 PASSWORD_AUTH_RETIRED` for legacy password endpoints without exposing password auth.
13. [services/identity-service/src/routes/authRoutes.ts](file:///d:/Healthcare/services/identity-service/src/routes/authRoutes.ts#L12-L44) — Mounted `/register/send-email-otp`, `/register/verify-email-otp`, `/forgot-password`, `/reset-password`, `/change-password`, `/deactivate-account`, and `/verify-self`.

### Phase 4 – Added & Extended Test Suites
14. [mobile/tests/labThresholdPricing.test.ts](file:///d:/Healthcare/mobile/tests/labThresholdPricing.test.ts) *(new)* — Exact ₹300, ₹350 (`charged`), and ₹351 (`FREE`) boundary assertions for Mobile (Android & iOS).
15. [services/media-document-service/tests/mediaService.test.ts](file:///d:/Healthcare/services/media-document-service/tests/mediaService.test.ts#L180-L250) — Tests for `GET /reports/my-reports`, `GET /reports/booking/:bookingId`, `PUT /reports/:id/replace`, and `POST /admin/verify-document/:docId` with RBAC/IDOR checks.
16. [services/payment-ledger-service/tests/paymentLedgerService.test.ts](file:///d:/Healthcare/services/payment-ledger-service/tests/paymentLedgerService.test.ts#L343-L374) — Tests for `GET /refunds` and `POST /refunds/:refundId/retry` RBAC (`CUSTOMER` `403` vs `ADMIN` `200`).
17. [services/booking-dispatch-service/tests/bookingDispatchService.test.ts](file:///d:/Healthcare/services/booking-dispatch-service/tests/bookingDispatchService.test.ts#L350-L410) — Tests for `GET /provider/pending-count` and `POST /bookings/manual` (`CLINIC` `201`, cross-clinic/lab spoof `403`, `CUSTOMER` `403`).
18. [services/identity-service/tests/identityService.test.ts](file:///d:/Healthcare/services/identity-service/tests/identityService.test.ts#L288-L335) — Tests for email-OTP `400`, password `410`, `verify-self` `403`, `invites` routes, and `deactivate-account` token revocation (`401`).
19. [gateway/tests/e2eRemainingServices.test.ts](file:///d:/Healthcare/gateway/tests/e2eRemainingServices.test.ts) — Wired real `media-document-service` alongside all other 7 services and Gateway, testing `/api/v1/provider/pending-count`, `/api/v1/refunds`, `410` `/auth/change-password`, `POST /api/v1/bookings/manual` RBAC, `/api/v1/admin/verify-document/:docId`, and `/api/v1/reports/my-reports`.

---

## 2. Implemented Endpoints & RBAC Summary

| Endpoint | Methods | Allowed Roles | Target Service |
|---|---|---|---|
| `/api/v1/reports/my-reports` | `GET` | `CUSTOMER` (own active), `ADMIN` | `media-document-service` |
| `/api/v1/reports/booking/:bookingId` | `GET` | Booking Patient, Uploading Lab Owner, `ADMIN` | `media-document-service` |
| `/api/v1/reports/:id/replace` | `PUT`, `POST` | Owning `LAB`, `ADMIN` | `media-document-service` |
| `/api/v1/admin/verify-document/:docId` | `POST` | `ADMIN` | `media-document-service` |
| `/api/v1/refunds` | `GET` | `ADMIN` (all), `CUSTOMER` (own) | `payment-ledger-service` |
| `/api/v1/refunds/:refundId/retry` | `POST` | `ADMIN` | `payment-ledger-service` |
| `/api/v1/provider/pending-count`, `/providers/pending-count`, `/bookings/pending-count` | `GET` | `PROVIDER`, `CLINIC`, `ADMIN` | `booking-dispatch-service` |
| `/api/v1/bookings/manual` | `POST` | `ADMIN`, `CLINIC` (strictly own `clinicId`) | `booking-dispatch-service` |
| `/api/v1/auth/deactivate-account` | `POST` | Authenticated Non-Admin Self | `identity-service` |
| `/api/v1/auth/verify-self` | `POST` | `PROVIDER`, `CLINIC`, `LAB` (Dev only; `403` in prod) | `identity-service` |
| `/api/v1/auth/register/(send\|verify)-email-otp` | `POST` | Public (`400 EMAIL_OTP_DISABLED`) | `identity-service` |
| `/api/v1/auth/(forgot\|reset\|change)-password` | `POST` | Retired (`410 PASSWORD_AUTH_RETIRED`) | `identity-service` |

---

## 3. Verification & Build Results (Observed After Final Edits)

| Suite / Build | Command | Outcome | Scope Verified |
|---|---|---|---|
| **Mobile Threshold Boundary Tests** | `d:\Healthcare\gateway\node_modules\.bin\ts-node.cmd -P d:\Healthcare\gateway\tsconfig.json d:\Healthcare\mobile\tests\labThresholdPricing.test.ts` | **PASS** | `₹300` (`50`), exact `₹350` (`50`, add `₹1`), `₹351` (`0` FREE), global `₹30` fee |
| **Mobile TypeScript Check** | `d:\Healthcare\mobile\node_modules\.bin\tsc.cmd -p d:\Healthcare\mobile\tsconfig.json --noEmit` | **PASS** | Clean exit code `0` across Android/iOS Expo app & tests |
| **Frontend Build** | `npm --prefix d:\Healthcare\frontend run build` | **PASS** | `tsc -b && vite build` (`22.54s`, exit code `0`) |
| **Admin Portal Build** | `npm --prefix d:\Healthcare\admin run build` | **PASS** | `tsc -b && vite build` (`15.37s`, exit code `0`) |
| **Legacy Backend Build** | `npm --prefix d:\Healthcare\backend run build` | **PASS** | `tsc` clean (`exit code 0`) |
| **Identity Service Tests** | `npm --prefix d:\Healthcare\services\identity-service test` | **PASS** | Auth, OTP, RBAC, email-OTP `400`, password `410`, `verify-self` `403`, invites, `deactivate-account` revocation |
| **Media Service Tests** | `npm --prefix d:\Healthcare\services\media-document-service test` | **PASS** | Magic bytes, RustFS S3 URLs, `my-reports`, `booking/:id`, `PUT replace`, `/admin/verify-document`, `MediaAccessAuditLog` |
| **Payment Service Tests** | `npm --prefix d:\Healthcare\services\payment-ledger-service test` | **PASS** | Stages 1–8 incl. `payment.paidAt + 24h`, `/cash-payment`, overdue sweeper, `GET /refunds`, `POST /refunds/:id/retry` |
| **Booking Service Tests** | `npm --prefix d:\Healthcare\services\booking-dispatch-service test` | **PASS** | Stages 1–8 incl. exact `₹350` vs `₹400` cart, `/provider/pending-count`, `CLINIC` manual booking ownership & spoof `403` |
| **Gateway Unit Tests** | `npm --prefix d:\Healthcare\gateway test` | **PASS** | Request validation, CORS, `/api/health`, `/internal/*` block, logout-all revocation, Redis rate limit/fallback |
| **Gateway Cross-Service E2E (All 8 Services)** | `npm --prefix d:\Healthcare\gateway run test:e2e:remaining` | **PASS** | Gateway + all 8 microservices (`Identity`, `Directory`, `Catalog`, `Media`, `Booking`, `Payment`, `Notification`, `Compliance`) + Socket.IO WS upgrade |
| **Gateway E2E (Milestone 3)** | `npm --prefix d:\Healthcare\gateway run test:e2e` | **PASS** | Gateway + Identity + Media/RustFS + Outbox/RabbitMQ |
| **Gateway E2E (Milestone 4)** | `npm --prefix d:\Healthcare\gateway run test:e2e:m4` | **PASS** | Gateway + Catalog (`₹350`) + Directory + Lab Employee login |
| **Docker Compose Config & Image Rebuilds** | `docker compose config -q && docker compose build api-gateway identity-service media-document-service booking-dispatch-service payment-ledger-service` | **PASS** | All 5 modified service images rebuilt cleanly (`1m18s`, exit code `0`) |

---

## 4. Remaining FAIL / BLOCKED Items & Final Staging Readiness Verdict

- **Remaining Code / API FAIL Findings:** **0 (None remaining).**
- **Remaining Operational BLOCKED Items (Intentionally Held for Explicit Milestone 5 Approval):**
  1. **Pre-ETL Backup Snapshot:** `infra/postgres/pre-etl-backup.ps1` must be run immediately before executing staging ETL.
  2. **Milestone 5 Staged ETL (`--dry-run`, Waves 1–3, RustFS Sync):** Not yet run, preserving empty staging PostgreSQL target tables and untouched MongoDB Atlas data.
  3. **Live Post-ETL Reconciliation Gate (`reconcileDatabases.ts`):** Awaits Milestone 5 ETL data load.

**Verdict:** All code-level business rules, multi-client API compatibility endpoints, RBAC protections, builds, tests, and Docker image builds pass cleanly. Ready for your explicit approval to begin Milestone 5 pre-ETL snapshot and staging ETL.

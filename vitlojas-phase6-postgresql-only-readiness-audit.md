# VITLOJAS – PHASE 6: POSTGRESQL-ONLY APPLICATION READINESS AUDIT (READ-ONLY)

**Date:** 2026-12-18  
**Audit Scope:** Full-stack READ-ONLY audit of `backend`, `gateway`, all `8` `services/*`, `packages/shared-messaging`, `frontend`, `admin`, `mobile` (Android & iOS), `infra/migrations`, scheduled jobs, and background workers.  
**Strict Restrictions Honored:** Zero code edits, zero MongoDB or PostgreSQL writes, zero ETL, zero Docker volume changes, zero legacy backend disruption.  
**Clear Recommendation:** **NO-GO FOR IMMEDIATE POSTGRESQL-ONLY CUTOVER (CONDITIONAL UNTIL 8 VERIFIED API / INTEGRATION GAPS BELOW ARE REMEDIATED)**

---

## 1. Executive Summary & PASS / FAIL / BLOCKED Results

PostgreSQL data parity (`33/33` collections, `63` domain tables, `6/6` `id_counters`, `₹0.00` financial variance), runtime MongoDB isolation (**zero runtime MongoDB/Mongoose imports across Gateway, all 8 microservices, Frontend, Admin, or Mobile**), authentication/RBAC, booking dispatch, ₹350 lab threshold pricing, `payment.paidAt + 24h` settlement rules, RabbitMQ/Outbox workers, and core web/admin/mobile flows are **ready**.

However, our line-by-line API route & code diff across **186 Legacy backend routes**, **317 microservice route handlers**, **213 Frontend API calls**, **84 Admin API calls**, and **147 Mobile API calls** uncovered **8 real compatibility/implementation gaps** (6 `FAIL` route/integration parity defects + 2 incomplete feature migrations) that would cause runtime `404`/`401`/`400` failures or non-persistent notification behavior if MongoDB/legacy backend were decommissioned today.

| Audit Area | Checks Audited | PASS | FAIL | BLOCKED | Headline Result |
|---|---:|---:|---:|---:|---|
| **1. Zero Runtime MongoDB Dependency** | `6` | **`6`** | `0` | `0` | `0` imports/refs in `gateway`, all `8` `services/*`, `shared-messaging`, `frontend`, `admin`, `mobile` (`nameUtils.ts` / `GlobalUserSearchPage.tsx` contain text labels only) |
| **2. Authentication, OTP, JWT, RBAC & Profiles** | `8` | **`7`** | **`1`** | `0` | Phone OTP, BlackSMS transport, JWT/refresh rotation, `tokenVersion` revocation, Lab Owner & `LAB_EMPLOYEE` IDs **PASS**; **FAIL:** `/auth/public-deletion-request`, `/auth/public-deletion-confirm` & `/auth/delete-account` missing |
| **3. Customer & Provider Website API Parity** | `10` | **`7`** | **`3`** | `0` | Core catalog, booking, cart, ₹350 threshold, payments, complaints, AI chatbot **PASS**; **FAIL:** `PATCH /notifications/preferences` (`404`), `DeleteAccountPage` public deletion (`404`), `MyLabReportsPage` `/reports/:id/download|preview` (`404`) + `LabDashboard` JSON vs multipart `/reports/upload` mismatch |
| **4. Admin Portal Management API Parity** | `8` | **`6`** | **`2`** | `0` | User search (`/users/search`), block/unblock, verifications, payouts, cash verification, smart pricing, policies **PASS**; **FAIL:** `GET /admin/notifications/history/:id` (`404`), `/reports/:id/download` (`404`) in `DiagnosticBookingsPage`; missing `/admin/users/:carePulseId/bookings|complaints` legacy aliases; UI `MongoDB _id:` text label |
| **5. Android & iOS Mobile API Parity** | `8` | **`6`** | **`2`** | `0` | Auth, OTP, Home/Booking, ₹350 pricing (`4/4` tests), Socket.IO tracking, Provider dashboard/earnings, Pending count, Lab Owner/Employee **PASS**; **FAIL:** `MyLabReportsScreen` uses `FALLBACK_SERVER_IP:5000` / unauthenticated browser `download` link; `deliveryProviders.ts` skips non-Expo `FCM` tokens |
| **6. Bookings, Payments, Settlements & Workers** | `10` | **`7`** | **`3`** | `0` | Direct booking, Cart ₹350, Razorpay Orders/HMAC (`api.razorpay.com`), Refunds, `payment.paidAt + 24h` cash sweeper (`60s`), Outbox/RabbitMQ/DLQ consumers (`5` queues) **PASS**; **FAIL:** `POST /settlements/webhook` (`401`), volatile in-memory notification preferences `Map`, stubbed `AMAZON_SES` (`ses-${Date.now()}`), missing `WEEKLY`/`MONTHLY` recurring child visit engine |
| **7. PostgreSQL Data Availability & Live Execution** | `5` | **`4`** | `0` | **`1`** | `8` DBs (`63` tables), `svc_*` isolation, `33/33` & `₹0.00` reconciliation **PASS**; **BLOCKED:** Live AWS S3 Mumbai & prod `.env` cutover held for Phase 5 gates |
| **TOTAL** | **`55`** | **`43`** | **`11`** *(consolidated into 8 root causes)* | **`1`** | **Clear Verdict: `NO-GO` until the 8 remediation items below pass verification** |

---

## 2. Complete MongoDB Dependency Inventory

### 2.1 Production Microservices, Gateway, Shared Messaging & Clients (`0` Runtime Dependencies)
- **`gateway/`** (`package.json`, `src/**`): **0** MongoDB/Mongoose dependencies or queries (`PASS`).
- **`services/identity-service` .. `services/compliance-support-service` (all `8`)**: **0** `mongodb`/`mongoose` packages in `package.json` and **0** queries in `src/**` (`PASS`). Columns named `legacy_mongo_id` are strictly nullable `VARCHAR(24)` migration crosswalk attributes stored inside PostgreSQL for UUID resolution only.
- **`packages/shared-messaging/`**: **0** MongoDB references (`PASS` — uses Prisma Outbox, Redis, and RabbitMQ).
- **`frontend/`**: `0` runtime imports. Only [nameUtils.ts](file:///d:/Healthcare/frontend/src/utils/nameUtils.ts#L4-L41) comments describe 24-hex ObjectId formatting rules (`PASS`).
- **`admin/`**: `0` runtime imports. [GlobalUserSearchPage.tsx](file:///d:/Healthcare/admin/src/pages/GlobalUserSearchPage.tsx#L157-L666) displays UI helper label `"MongoDB _id:"` for the `user._id` UUID (`COSMETIC`).
- **`mobile/` (Android & iOS)**: `0` runtime imports (`nameUtils.ts` comment only) (`PASS`).

### 2.2 Components Intentionally Retaining MongoDB (Not Part of PG-Only Runtime)
- **`backend/` (Legacy Monolith):** Connects to MongoDB via `mongoose` (`backend/src/config/db.ts`), 33 Mongoose models (`backend/src/models/*`), and legacy controllers. Runs strictly as read-only standby until final cutover; deactivated after PG-only cutover.
- **`infra/migrations/` (ETL & Reconciliation):** Uses `mongodb` read-only driver solely for Wave ETL & `reconcileDatabases.ts`. Not deployed in runtime microservice stack.

---

## 3. PostgreSQL Readiness by Application & Microservice

| Component / App | Target Stack | Status | Observed Verification & Gaps |
|---|---|---|---|
| **Identity Service** (`db_identity`) | Prisma PG + Redis + BlackSMS + Outbox | **PARTIAL (`FAIL`)** | OTP login/registration, atomic `CP-*`/`VIT-LAB-*` IDs, JWT/refresh rotation, `logout-all` `tokenVersion`, RBAC, `change-phone`, `deactivate-account` ready. **Missing:** `POST /public-deletion-request`, `POST /public-deletion-confirm`, `DELETE /delete-account`. |
| **Directory Service** (`db_directory`) | Prisma PG + Redis + RabbitMQ Consumer | **READY (`PASS`*)** | Customer/Provider/Lab/Clinic/Team/Employee CRUD, Haversine search, `/users/search` + `/users/:id`, verifications ready. *Minor:* Legacy `GET /admin/users/:carePulseId/bookings|complaints` aliases absent (unused by current UI). |
| **Catalog & Pricing Service** (`db_catalog`) | Prisma PG + Redis Cache + Outbox | **READY (`PASS`)** | 166 services, 6 categories, exact `₹350` charged vs `₹351` FREE, Admin commission & dynamic pricing rules ready. |
| **Booking & Dispatch Service** (`db_booking`) | Prisma PG + RabbitMQ Consumer + Outbox | **PARTIAL (`FAIL`)** | Single/Cart/Diagnostic/Clinic Manual booking, ₹350 Cart rule, concurrency `409`, OTP verification, live tracking, reviews ready. **Gap:** `WEEKLY`/`MONTHLY` plans store header enum without generating recurring child visit sessions (`backend/src/services/recurringEngine.ts`). |
| **Payment & Ledger Service** (`db_payment`) | Prisma PG + Razorpay REST/HMAC + 60s Sweeper + Outbox | **PARTIAL (`FAIL`)** | `api.razorpay.com/v1/orders`, HMAC verify, webhook (`/payments/webhook`), refunds + retry, `payment.paidAt + 24h` sweeper (`60s`), cash payouts ready. **Missing:** `POST /api/v1/settlements/webhook` in `buildSettlementRoutes` (`401`), Legacy `POST /refunds/cancel-with-refund/:id` alias. |
| **Media & Document Service** (`db_media`) | Prisma PG + S3/RustFS Private Buckets + Outbox | **PARTIAL (`FAIL`)** | Magic-byte checks, private upload, presigned URLs, IDOR `403`, `/reports/my-reports`, `/reports/booking/:bookingId`, `PUT/POST /reports/:id/replace`, `/reports/:id/signed-url` ready. **Missing:** `GET /reports/:id/download` & `GET /reports/:id/preview` routes; JSON vs multipart mismatch with Web `LabDashboard`. |
| **Notification & Realtime Service** (`db_notification`) | Prisma PG + BullMQ + Redis Adapter + Socket.IO | **FAIL** | In-app notifications, device tokens, Socket.IO, Admin broadcasts, Expo Push, BlackSMS ready. **Gaps:** `PATCH /notifications/preferences` missing (`PUT` only -> `404`), preferences stored in volatile in-memory `Map`, `GET /admin/notifications/history/:id` missing (`404`), `AMAZON_SES` email is synthetic stub, native `FCM` tokens skipped. |
| **Compliance & Support Service** (`db_compliance`) | Prisma PG + RabbitMQ Consumers + Outbox | **READY (`PASS`)** | Strict Patient/Provider/Lab 48 policies, versioning, acceptances, deterministic AI chatbot, booking-verified complaints, and live `AuditEventConsumer` (`q.audit.events` -> `compliance_audit_logs`) ready. |
| **API Gateway** | Express Proxy + JWT + Redis Rate Limit | **READY (`PASS`)** | Clean proxy, CORS, `X-Request-ID`, `/internal/*` `403`, multipart streaming, WebSocket upgrade proxy ready. *(Routes already forward `/settlements/webhook` & `/reports`; downstream services need missing handlers).* |
| **Customer & Provider Web** (`frontend`) | React + Vite | **PARTIAL (`FAIL`)** | 209/213 calls covered cleanly. **Broken under PG-only:** `CustomerSettingsPage` & `ProviderSettingsPage` (`PATCH /notifications/preferences`), `DeleteAccountPage`, `MyLabReportsPage` (`/reports/:id/download|preview` w/o auth token), `LabDashboard` (`POST /reports/upload` JSON payload). |
| **Admin Portal** (`admin`) | React + Vite | **PARTIAL (`FAIL`)** | 82/84 calls covered cleanly. **Broken under PG-only:** `NotificationManagementPage` (`GET /admin/notifications/history/:id` -> `404`), `DiagnosticBookingsPage` (`<a href=.../reports/:id/download>` -> `404` & unauthenticated), plus cosmetic `MongoDB _id:` copy in `GlobalUserSearchPage`. |
| **Mobile App** (`mobile` Android & iOS) | React Native + Expo | **PARTIAL (`FAIL`)** | 147/147 route patterns exist on Gateway except `MyLabReportsScreen` (`Linking.openURL` hits missing `/reports/:id/download` using `FALLBACK_SERVER_IP:5000` without Bearer token or `/signed-url` resolution); native `FCM` push tokens skipped by notification worker. |

---

## 4. Exact Missing Functionality & Compatibility Bugs Observed

1. **[P0 CRITICAL — FAIL] Settings Notification Preferences (`PATCH` 404 + Volatile RAM Storage):**
   - `frontend/src/pages/CustomerSettingsPage.tsx:190` and `ProviderSettingsPage.tsx:222` invoke `PATCH /api/v1/notifications/preferences`.
   - [notificationRoutes.ts](file:///d:/Healthcare/services/notification-realtime-service/src/routes/notificationRoutes.ts#L23-L25) only defines `PUT /preferences`.
   - [notificationController.ts](file:///d:/Healthcare/services/notification-realtime-service/src/controllers/notificationController.ts#L10,L158-L180) stores preferences in `private readonly prefsFallback = new Map(...)`, discarding saved preferences whenever containers restart or scale horizontally.

2. **[P0 CRITICAL — FAIL] Lab Reports Download / Preview & Lab Upload Contract Broken Across Web, Admin, and Mobile:**
   - [mediaRoutes.ts](file:///d:/Healthcare/services/media-document-service/src/routes/mediaRoutes.ts#L37-L61) exposes `/reports/:id/signed-url`, **omitting** `GET /reports/:id/download` and `GET /reports/:id/preview` invoked by [MyLabReportsPage.tsx](file:///d:/Healthcare/frontend/src/pages/MyLabReportsPage.tsx#L115-L125), [DiagnosticBookingsPage.tsx](file:///d:/Healthcare/admin/src/pages/DiagnosticBookingsPage.tsx#L245), and [MyLabReportsScreen.tsx](file:///d:/Healthcare/mobile/src/screens/customer/MyLabReportsScreen.tsx#L47-L50).
   - Opening `/reports/:id/download` directly via HTML `<a>` or React Native `Linking.openURL` cannot send an `Authorization: Bearer` header (unlike calling `api.get('/reports/:id/signed-url')` and opening the short-lived signed URL).
   - [MyLabReportsScreen.tsx](file:///d:/Healthcare/mobile/src/screens/customer/MyLabReportsScreen.tsx#L47-L50) still builds links using `CLOUD_TUNNEL_URL` / `http://${FALLBACK_SERVER_IP}:5000` rather than `getApiBaseUrl()`.
   - [LabDashboard.tsx](file:///d:/Healthcare/frontend/src/pages/LabDashboard.tsx#L269-L274) posts JSON `{ bookingId, title, fileUrl, notes }` to `/reports/upload`, whereas `media-document-service` requires `multipart/form-data` (`report` file upload).

3. **[P1 HIGH — FAIL] Cash Settlement Razorpay Webhook Returns `401 Unauthorized`:**
   - [gateway/src/app.ts](file:///d:/Healthcare/gateway/src/app.ts#L157) forwards `POST /api/v1/settlements/webhook` unauthenticated (HMAC-protected upstream) to `payment-ledger-service`.
   - [paymentRoutes.ts](file:///d:/Healthcare/services/payment-ledger-service/src/routes/paymentRoutes.ts#L57-L83) (`buildSettlementRoutes`) omits `router.post('/webhook', ...)` before `router.use(authenticatePaymentRequest)`, rejecting webhooks with `401`.

4. **[P1 HIGH — FAIL] Admin Broadcast History Detail 404:**
   - [NotificationManagementPage.tsx](file:///d:/Healthcare/admin/src/pages/NotificationManagementPage.tsx#L367) calls `GET /api/v1/admin/notifications/history/:broadcastId`.
   - [notificationRoutes.ts](file:///d:/Healthcare/services/notification-realtime-service/src/routes/notificationRoutes.ts#L34-L38) mounts `/history` and `/:id` (NOT `/history/:id`), causing HTTP `404`.

5. **[P1 HIGH — FAIL] Public & Self Account Deletion Endpoints Missing:**
   - [DeleteAccountPage.tsx](file:///d:/Healthcare/frontend/src/pages/DeleteAccountPage.tsx#L30,L57) (store compliance `/delete-account` flow) calls `POST /auth/public-deletion-request` and `POST /auth/public-deletion-confirm` (`404` on [authRoutes.ts](file:///d:/Healthcare/services/identity-service/src/routes/authRoutes.ts)). `DELETE /auth/delete-account` is also absent.

6. **[P1 HIGH — FAIL] Amazon SES Email Dispatch Is Stubbed (`notification-realtime-service`):**
   - [deliveryProviders.ts](file:///d:/Healthcare/services/notification-realtime-service/src/services/deliveryProviders.ts#L131-L137) returns a synthetic `ses-${Date.now()}` ID without calling `@aws-sdk/client-ses`, leaving real transactional email unimplemented in `notification-realtime-service`.

7. **[P2 MEDIUM — INCOMPLETE] Recurring `WEEKLY` / `MONTHLY` Booking Visit Engine & Native FCM Push:**
   - `booking-dispatch-service` stores `BookingPlan` (`WEEKLY`/`MONTHLY`) on the booking record without Legacy's child recurring session generation (`backend/src/services/recurringEngine.ts`).
   - `deliveryProviders.ts:139` marks native `FCM` push tokens (`PushTokenType.FCM`) as `SKIPPED` because `firebase-admin` messaging is not wired (`ExpoPushToken` only).
   - `GET /api/v1/admin/users/:carePulseId/bookings` & `/complaints` and `POST /api/v1/refunds/cancel-with-refund/:id` exist in Legacy routes only (not currently called by UI screens, but needed for 100% Legacy HTTP compatibility).

---

## 5. Prioritized Remediation Plan (Required Before Phase 6 Sign-Off)

1. **P0 — Fix Client & Service Report Flows + Notification Preferences (`db_notification` + `media-document-service` + Web/Admin/Mobile):**
   - Persist notification preferences in `db_notification` (Prisma model + migration) and mount `PATCH /preferences` in `notificationRoutes.ts`.
   - Implement `GET /reports/:id/download` & `GET /reports/:id/preview` in `mediaRoutes.ts` and switch Web (`MyLabReportsPage.tsx`), Admin (`DiagnosticBookingsPage.tsx`), and Mobile (`MyLabReportsScreen.tsx`) report buttons to fetch short-lived `/reports/:id/signed-url` with Bearer JWT via `getApiBaseUrl()` / `api` / `adminApi`; update `LabDashboard.tsx` report upload UI to multipart file upload matching `media-document-service`.
2. **P1 — Mount Missing Webhook, Admin History Detail, Public Account Deletion & Real AWS SES:**
   - Mount `POST /api/v1/settlements/webhook` cleanly in `payment-ledger-service` before JWT middleware.
   - Mount `GET /history/:id` in `notification-realtime-service` admin routes.
   - Implement `/auth/public-deletion-request`, `/auth/public-deletion-confirm`, and `/auth/delete-account` in `identity-service` (preserving SMS OTP & `tokenVersion` revocation).
   - Wire real `@aws-sdk/client-ses` into `notification-realtime-service/src/services/deliveryProviders.ts` (never synthetic `ses-${Date.now()}`).
3. **P2 — Parity Polish:**
   - Add `firebase-admin` FCM dispatch fallback alongside Expo Push in `deliveryProviders.ts`.
   - Port recurring `WEEKLY`/`MONTHLY` child visit schedule generation into `booking-dispatch-service`, add Legacy alias routes (`/refunds/cancel-with-refund/:id`, `/admin/users/:carePulseId/bookings|complaints`), and update `GlobalUserSearchPage.tsx` `MongoDB _id:` text copy to `User ID`.
4. **Re-Verify E2E Across Staging:**
   - Run automated route-parity diff (`0` uncovered UI calls), Gateway + all `8` microservice tests, and Web/Admin/Mobile Android/iOS E2E smoke tests exclusively against PostgreSQL **with Legacy MongoDB backend stopped**.

---

## 6. Final Phase 6 Recommendation: **NO-GO (FOR POSTGRESQL-ONLY CUTOVER AS-IS)**

- **Architecture & Data Decision:** PostgreSQL schema isolation, financial parity (`₹0.00`), security hardening, and zero runtime MongoDB imports are **fully proven (`PASS`)**.
- **Operational Verdict:** **`NO-GO` until Items 1–2 (`P0` & `P1` route/SES/multipart gaps) are fixed and re-verified.** Turning off the legacy backend today would break Settings notification updates (`CustomerSettingsPage`, `ProviderSettingsPage`), Patient/Admin/Mobile lab report viewing & uploading, Admin notification detail drilldown, Google Play account deletion requests, and Razorpay cash settlement webhooks.

**STOPPING AS INSTRUCTED:** No code was modified and no remediation started. Awaiting explicit approval to execute a focused Phase 6.1 remediation sprint for these exact findings.

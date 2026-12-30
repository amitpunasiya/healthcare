# VITLOJAS Phase 0 — Complete System Map & Baseline Audit

**Branch:** `qa/audit` (branched from `main` cleanly)  
**Environment:** Local Docker Compose (`docker-compose.yml` + `docker-compose.dev.yml`)  
**Generated:** 2026-12-30  
**Scope:** Full read-only inventory + live baseline verification of every app, service, DB, queue, route, screen, build, typecheck, and existing test suite. Zero production systems touched; zero `.env*` secrets or PII printed.

---

## 1. Applications, Services, Stores & Infrastructure Inventory

| Component | Path / Container | Port(s) | Data Store / Backing | Status in Local Stack |
| :--- | :--- | :--- | :--- | :--- |
| **Customer / Provider / Lab / Clinic Web** | `frontend/` (`vitlojas-frontend`) | Nginx `80`, `5173` (dev Vite `5173`) | Browser `localStorage`, Service Worker (`vitlojas-shell-v5`) | Up |
| **Admin Portal Web** | `admin/` (`vitlojas-admin`) | `5174` (dev) | Browser `localStorage` | Up |
| **Mobile App (Expo SDK 58 / RN 0.88)** | `mobile/` (`carepulse-mobile`) | Expo `8081` (host) | `AsyncStorage`, `expo-file-system`, Socket.IO | Host CLI only (not running daemon yet) |
| **Reverse Proxy (Nginx)** | `infra/nginx/nginx.conf` (`vitlojas-nginx`) | `80`, `5173` | Static SPA + proxy to `api-gateway:5000` | Up (healthy) |
| **API Gateway** | `gateway/` (`vitlojas-api-gateway`) | `5000` | Redis 7 (`vitlojas:rl:*`, JWT blacklist & tokenVersion cache) | Up (healthy) |
| **Identity Service** | `services/identity-service/` (`vitlojas-identity-service`) | `4001` | PostgreSQL `db_identity` + Redis 7 | Up (healthy) |
| **Directory Service** | `services/directory-service/` (`vitlojas-directory-service`) | `4002` | PostgreSQL `db_directory` + Redis 7 | Up (healthy) |
| **Catalog & Pricing Service** | `services/catalog-pricing-service/` (`vitlojas-catalog-pricing-service`) | `4003` | PostgreSQL `db_catalog` + Redis 7 | Up (healthy) |
| **Booking & Dispatch Service** | `services/booking-dispatch-service/` (`vitlojas-booking-dispatch-service`) | `4004` | PostgreSQL `db_booking` + Redis 7 | Up (healthy) |
| **Payment & Ledger Service** | `services/payment-ledger-service/` (`vitlojas-payment-ledger-service`) | `4005` | PostgreSQL `db_payment` + Redis 7 | Up (healthy) |
| **Media & Document Service** | `services/media-document-service/` (`vitlojas-media-document-service`) | `4006` | PostgreSQL `db_media` (`documents.file_data` / RustFS S3) | Up (healthy) |
| **Notification & Realtime Service** | `services/notification-realtime-service/` (`vitlojas-notification-realtime-service`) | `4007` | PostgreSQL `db_notification` + Redis 7 (BullMQ & Socket.IO adapter) | Up (healthy) |
| **Compliance & Support Service** | `services/compliance-support-service/` (`vitlojas-compliance-support-service`) | `4008` | PostgreSQL `db_compliance` + Redis 7 | Up (healthy) |
| **PostgreSQL 16 (8 logical DBs)** | `infra/postgres/` (`vitlojas-postgres`) | `5432` | `db_identity`, `db_directory`, `db_catalog`, `db_booking`, `db_payment`, `db_media`, `db_notification`, `db_compliance` | Up (healthy) |
| **Redis 7** | `vitlojas-redis` | `6379` | OTP TTL/attempts, lockouts, rate limits, auth cache, idempotency, BullMQ, Socket.IO pub/sub | Up (healthy) |
| **RabbitMQ 3.13 + Definitions Init** | `infra/rabbitmq/definitions.json` (`vitlojas-rabbitmq`) | `5672`, `15672` | Exchanges `vitlojas.events`, `vitlojas.retry`, `vitlojas.dlx`; 6 main/retry/DLQ trios | Up (healthy); `q.media.events` has **0 consumers**; `dlq.q.directory.events` non-empty |
| **RustFS (S3-Compatible Object Storage)** | `infra/storage/` (`vitlojas-rustfs`) | `9000`, `9001` | Private versioned buckets `vitlojas-documents`, `vitlojas-reports` | Up (healthy) |
| **Shared Messaging Package** | `packages/shared-messaging/` | — | `OutboxRelay`, `RabbitMqClient`, `RedisIdempotencyStore` | Compiled (`dist/`) |
| **Monitoring / Infra Scripts** | `infra/monitoring/`, `infra/scripts/`, `scripts/` | — | Prometheus config, alert rules, health monitor, env validator, backup/restore | Files present |
| **Migration ETL (`infra/migrations/`)** | `infra/migrations/` | — | Offline one-time MongoDB -> PG ETL scripts & tests | Retired / offline only |
| **Legacy Monolith (`backend/`)** | `backend/` | — | Retired Express/MongoDB stub (`process.exit(1)`) | Permanently retired |

---

## 2. Local Environment, Runtime Config & Setup Observations

1. **Missing root `.env` and `mobile/.env`:** Neither `.env` nor `mobile/.env` exists locally (`README.md:72` instructs copying `.env.docker.example` to `.env`). Docker runs on inline defaults from `docker-compose.yml` + `docker-compose.dev.yml`, while `mobile/.env.local` points Expo to a local LAN IP on port `5000`.
2. **External sandbox/mock status inside containers:**
   - `identity-service`: `NODE_ENV=development`, `DEV_OTP_BYPASS=true`, `BLACKSMS_API_KEY=EMPTY`, `FCM_ENABLED=false`. OTPs can be tested deterministically in dev without sending real SMS (`devOtp`), while real BlackSMS delivery cannot run locally without API credentials.
   - `payment-ledger-service`: `RAZORPAY_KEY_ID=EMPTY` (no Razorpay test keys configured; webhook secret also empty). Live Razorpay Order creation & Checkout cannot run without sandbox test keys (`rzp_test_*`).
   - `notification-realtime-service`: `BLACKSMS_API_KEY=EMPTY`, `FCM_ENABLED=false`, `SES_ENABLED=false`, `EXPO_ACCESS_TOKEN=EMPTY`. Real push/email/SMS delivery is disabled/unset; in-app notifications & Socket.IO run locally.
   - `compliance-support-service`: `GEMINI_API_KEY=EMPTY` (deterministic fallback chat only).
   - `media-document-service`: `S3_ENDPOINT=http://rustfs:9000` (`MEDIA_STORAGE_MODE` unset in `docker-compose.yml` -> defaults to `s3`/RustFS locally rather than `postgres`, whereas `README.md:36` highlights `postgres` mode for self-hosted production).
3. **Broken Inter-Service URLs in `docker-compose.yml` (`127.0.0.1` inside containers):**
   - `directory-service` lacks `BOOKING_SERVICE_URL`, `PAYMENT_SERVICE_URL`, `COMPLIANCE_SERVICE_URL` (falls back to `127.0.0.1:4004/4005/4008` in code -> fails cross-container calls like `/owner/financials` and `/providers/earnings/monthly` inside Docker!).
   - `booking-dispatch-service` lacks `PAYMENT_SERVICE_URL` (falls back to `127.0.0.1:4005` -> breaks settlement restriction check inside Docker!).
   - `identity-service` lacks `BOOKING_SERVICE_URL` (falls back to `127.0.0.1:4004` -> breaks active-booking deletion guard!).
   - `payment-ledger-service` lacks `COMPLIANCE_SERVICE_URL`; `notification-realtime-service` lacks `IDENTITY_SERVICE_URL`.
4. **Database & Queue Anomalies Observed at Startup / Seeding:**
   - `db_catalog.service_categories` contains **6 rows**: 4 active (`Physiotherapy`, `Occupational Therapy`, `Elder Care`, `Laboratory Test`) plus **2 inactive legacy rows** (`Child Care` slug `child-care`, `Lab Tests` slug `lab-tests`). Phase 3 requires zero `Child Care` / `Adult Care` exposure anywhere.
   - `q.media.events` has **0 consumers** (`vitlojas-media-document-service` never starts a RabbitMQ consumer, so `identity.user.deleted` events accumulate unconsumed).
   - `dlq.q.directory.events` held **6 messages initially**, growing to **18 messages** when `seed.mjs` first ran because orphaned rows in `db_directory.directory_user_refs` (`CP-CUS-000012`, `CP-CUS-000013`, `CP-PRV-000014`, `CP-PRV-000015`, `CP-LAB-000003` from prior test resets in `db_identity`) collided with `db_identity.id_counters` on `unique(care_pulse_id)` at `identitySyncService.ts:96`.
   - Historical Postgres `ECONNRESET` crash in `directory-service` (`node:events:502 Error: read ECONNRESET` on unhandled `pg` Client error event).

---

## 3. Complete Web Routes, Mobile Screens & Navigation Inventory

### 3.1 `frontend/` Routes (`frontend/src/App.tsx:113-636`)
- **Public / Discovery:** `/` (`RoleHomeRoute`), `/services`, `/services/:categorySlug`, `/providers`, `/providers/:providerId`, `/clinics`, `/clinics/:clinicId`, `/labs`, `/labs/:labId`, `/book`, `/book/*`, `/book/:serviceId`, `/booking-success/:bookingId` *(missing `ProtectedRoute`!)*, `/booking-live/:bookingId`, `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/reset-password/:token`, `/privacy`, `/privacy-policy`, `/delete-account`, `/account-deletion`.
- **Authenticated Generic:** `/cart`, `/my-reports`, `/auth/change-password` -> `/settings`, `/change-password` -> `/settings`, `/bookings`, `/my-bookings`, `/bookings/:bookingId`, `/profile` (`RoleProfileRedirect`), `/settings` (`RoleSettingsRedirect`).
- **Customer (`CUSTOMER`, `ADMIN`):** `/customer/dashboard`, `/customer/profile`, `/customer/menu`, `/customer/ratings`, `/refer-earn`, `/customer/bookings/current`, `/bookings/current`, `/customer/bookings/history`, `/bookings/history`, `/help-support`, `/support`, `/safety`, `/complaints`, `/customer/policies`, `/notifications`, `/payments`.
- **Provider (`PROVIDER`, `ADMIN`):** `/provider`, `/provider/dashboard`, `/provider/profile`, `/provider/bookings`, `/provider/earnings`, `/earnings`, `/provider/complaints`, `/provider/help-support`, `/provider/safety`, `/provider/notifications`, `/provider/policies`, `/provider/settings`, `/provider/complete-registration`, `/provider/registration-dashboard`, `/provider/menu`, `/provider/ratings`, `/provider/team` *(also allows `CLINIC`)*.
- **Clinic (`CLINIC`, `ADMIN`):** `/clinic/dashboard`, `/clinic/bookings` *(note: no link in UI to `/provider/team` for Clinic roster!)*.
- **Lab Owner (`LAB`, `ADMIN`):** `/lab/dashboard`, `/lab/menu`, `/lab/profile`, `/lab/bookings`, `/lab/reports`, `/lab/ratings`, `/lab/help-support`, `/lab/notifications`, `/lab/complaints`, `/lab/settings`, `/lab/policies`.
- **Lab Employee (`LAB_EMPLOYEE`, `ADMIN`):** `/employee/portal` *(also allows `LAB`)*, `/employee/menu`, `/employee/profile`, `/employee/notifications`, `/employee/help-support`, `/employee/safety`.
- **Missing Catch-All:** No `*` 404 fallback route in `frontend/src/App.tsx`.

### 3.2 `admin/` Routes (`admin/src/App.tsx:261-399`)
- **Auth Gate:** `!localStorage.admin_token` renders `<AdminLoginPage />` across all paths.
- **Authenticated (`ADMIN`):** `/` (`AdminDashboard`), `/search-users`, `/user-search` (`GlobalUserSearchPage`), `/verifications` (`VerificationQueuePage`), `/customers` (`CustomerManagementPage`), `/providers` (`ProviderManagementPage`), `/labs` (`LabManagementPage`), `/lab-employees` (`LabEmployeeManagementPage`), `/physiotherapy`, `/occupational-therapy`, `/elder-care`, `/adult-care` *(legacy route alias in `App.tsx:371`!)*, `/services` (`ServiceManagementPage`), `/smart-pricing` (`SmartPricingPage`), `/policies` (`PolicyManagementPage`), `/diagnostic-bookings` (`DiagnosticBookingsPage`), `/lab-reports` (`LabReportsManagementPage`), `/bookings` (`BookingLedgerPage`), `/manual-booking` (`ManualBookingDeskPage`), `/payments` (`AdminPaymentLedgerPage`), `/refunds` (`AdminRefundManagementPage`), `/settlements` (`AdminSettlementManagementPage`), `/complaints-support` (`ComplaintsSupportPage`), `/notifications` (`NotificationManagementPage`).
- **Missing Catch-All:** No `*` 404 fallback route in `admin/src/App.tsx`.

### 3.3 `mobile/` Screens & Navigators (`mobile/src/navigation/RootNavigator.tsx`)
- **Supported Roles (`RootNavigator.tsx:497-532`):** `CUSTOMER`, `PROVIDER`, `LAB`, `LAB_EMPLOYEE` (`CLINIC` and `ADMIN` see a web-portal redirect blocker screen).
- **`AuthStack`:** `Login` (`LoginScreen`), `Register` (`RegisterScreen` — `CUSTOMER | PROVIDER | LAB`), `RegistrationCompletionDashboard`.
- **`CustomerTab` (`CustomerStack` + nested stacks):**
  - Tabs: `HomeTab` (`CustomerHomeStack`: `Home`, `BookService`, `FindingProvider`, `Notifications`, `Cart`, `MyLabReports`, `CustomerProfileMenu`, `CustomerProfileEdit`, `CustomerPolicies`, `CustomerProfile`, `MyRatings`, `CustomerPayments`), `BookTab` (`BookService`), `MyBookingsTab` (`CustomerBookingsStack`: `BookingsList`, `FindingProvider`, `BookingDetail`), `ProfileTab` (`CustomerProfileMenuScreen`).
  - Root `CustomerStack` adds: `HelpCenter`, `SupportChat`, `ReportIssue`, `MySupportRequests`, `ShareInvite`, plus profile/cart/reports aliases.
  - **Known Mobile Route Gaps:** `CartScreen.tsx:606,617` navigates to `'BookingDetail'` which isn't in `CustomerHomeStack`/`CustomerStack`; `FindingProviderScreen.tsx:721` navigates to `'HomeScreen'` instead of `'Home'`; `mobile/app.json` declares `scheme: "vitlojas"`, but `<NavigationContainer>` has no `linking` config; unmounted `common/ProfileScreen.tsx` still exists.
- **`ProviderStack`:** `ProviderHome` (`ProviderDashboardScreen`), `ProviderProfileMenu`, `ProviderProfile`, `ProviderTeam`, `ProviderPolicies`, `MyRatings`, `ProviderBookings`, `ProviderBookingDetails`, `ProviderEarnings`, `ProviderPendingBookings`, `ProviderSettings`, `RegistrationCompletionDashboard`, `Notifications`, `HelpCenter`, `SupportChat`, `ReportIssue`, `MySupportRequests`, `ShareInvite`, plus customer booking/cart/report screens.
- **`LabStack`:** `LabOwnerHome` (`LabOwnerDashboardScreen`), `LabOwnerProfileMenu`, `LabOwnerProfile`, `LabOwnerPolicies`, `ProviderPolicies`, `MyRatings`, `Notifications`, `HelpCenter`, `SupportChat`, `ReportIssue`, `MySupportRequests`, `ProviderSettings`, plus customer booking/cart/report screens *(omits `ShareInvite`, omits Lab Report Upload UI)*.
- **`LabEmployeeStack`:** `LabEmployeeHome` (`LabEmployeePortalScreen`), `EmployeeProfileMenu`, `EmployeeProfile`, `Notifications`, `HelpCenter`, `SupportChat`, `BookService`, `FindingProvider`, `BookingDetail`, `Cart`.

---

## 4. API Endpoint Matrix, Auth Guards & Route Mismatches

### 4.1 Critical Route / Auth Mismatches Found Between Gateway & Services
| Severity | Route | Gateway (`gateway/src/app.ts`) | Target Service Handler | Impact |
| :--- | :--- | :--- | :--- | :--- |
| **CRITICAL** | `GET /api/v1/support/internal/user-complaints/:userId` | **NOT in internal blocklist** (`app.ts:107-134`); requires `authenticate`, then `httpProxy.ts:37` injects `x-internal-service-secret` | `supportController.getInternalUserComplaints` (`complianceRoutes.ts:44`) | Any authenticated user can query any user's complaints via Gateway |
| **HIGH** | `GET /api/v1/labs/me` | Routed with `authenticate` (`app.ts:190`) | Only `PUT /me` exists (`directoryRoutes.ts:60`); `GET /me` hits `GET /:id` -> 404 | Authenticated lab owner `/labs/me` GET fails |
| **MEDIUM** | `POST /api/v1/bookings/pricing-quote` | Requires `authenticate` (`app.ts:205`) | Service expects `optionalBookingAuth` (`bookingRoutes.ts:47`) | Guest booking quote calls fail 401 |
| **MEDIUM** | `POST/GET /api/v1/provider/{team,*registration*}` | Singular paths fall into `discovery_read` (`optionalAuthenticate`, `app.ts:187`) | Service requires `PROVIDER` auth | Gateway relies purely on downstream service auth on singular aliases |
| **MEDIUM** | `PATCH /api/v1/bookings/:id/status` (called by `CustomerDashboard.tsx:64`) | Allowed on `/api/v1/bookings*` | Service `bookingRoutes.ts:87` allows only `PROVIDER`/`LAB`/`CLINIC`/`ADMIN` | Customer dashboard cancel fails 403 |
| **LOW** | `POST /api/v1/auth/{reset-password,change-password,register/*-email-otp}` | Proxied publicly (`app.ts:159`) | Retired (`400 EMAIL_OTP_DISABLED` / `410 PASSWORD_AUTH_RETIRED`) | Web still has callers (`AuthPages.tsx`, `EmployeeProfileMenuPage.tsx`) |

### 4.2 Service Endpoint Summary (All Mounted via Gateway `/api/v1/*`)
- **Health:** `GET /api/health`, `/api/v1/health` (Public, `health_ip`).
- **Gateway Internal Blocks (403):** `/api/v1/webhooks/auth-events`, `/api/v1/{auth,directory,documents,reports,labs,services,pricing,coupons,bookings,payments,refunds,settlements,notifications,policies}/internal*`.
- **Identity (`:4001`):**
  - Public (`auth_ip`): `POST /auth/register/{send-phone-otp,verify-phone-otp,customer,provider,clinic,lab}`, `POST /auth/login/{send-otp,verify-otp}`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/public-deletion-{request,confirm}`, retired email-OTP (`400`) & password routes (`410`).
  - Authenticated (`auth_user`): `POST /auth/logout`, `/auth/logout-all`, `GET /auth/sessions`, `GET /auth/me`, `POST /auth/change-phone/{send-otp,verify-otp}`, `POST /auth/deactivate-account`, `DELETE|POST /auth/delete-account` (non-ADMIN), `POST /auth/verify-self` (`PROVIDER`/`CLINIC`/`LAB` dev-only).
  - Admin: `PATCH /auth/admin/users/:id/{block,unblock}`.
  - Invites: `GET /invites/validate/:code` (Public); `GET /invites/my-info`, `POST /invites/track-share` (Authenticated).
- **Directory (`:4002`):**
  - Customer (`CUSTOMER`, `ADMIN`): `GET|PUT|PATCH /auth/customer-profile`, `/customers/me`.
  - Provider (`PROVIDER` / `CLINIC` / `ADMIN`): `GET|PATCH|PUT /provider{s}/availability`, `GET|PUT|PATCH /provider{s}/{profile,me}`, `GET /providers/registration-progress`, `POST /providers/{save-registration-progress,submit-registration}`, `GET|POST|PUT|PATCH /providers/team*`, `GET /provider{s}/earnings/monthly`. Public: `GET /provider{s}`, `/provider{s}/:id`.
  - Clinic: `GET|PUT /clinics/me` (`CLINIC`); Public `GET /clinics`, `/clinics/:id`.
  - Lab Owner (`LAB`, `ADMIN`): `GET|PUT /owner/profile`, `GET /owner/registration-progress`, `GET /owner/{catalogue,tests}`, `PUT /owner/catalogue/pricing`, `POST|PUT /owner/tests/:serviceId/pricing`, `GET|POST /owner/employees`, `PUT|PATCH /owner/employees/:id{/status}`, `GET /owner/{earnings,financials}`, `PUT /labs/me`. Public: `GET /labs`, `/labs/:id`, `GET /availability/slots`.
  - Lab Employee (`LAB_EMPLOYEE`, `ADMIN`): `GET|PUT|PATCH /employee/profile`.
  - Admin: `GET /verifications/pending`, `PATCH /verifications/:userId`, `/admin/{users/*,customers*,providers*,labs*,lab-employees*,team-members/:id/verify}`, `/users/{search,:carePulseId,:carePulseId/status}`.
- **Catalog & Pricing (`:4003`):**
  - Public: `GET /services/categories{/:slug}`, `GET /services`, `POST /pricing/preview`, `POST /coupons/{validate,apply}`.
  - Admin: `GET|PUT /services/category-pricing{/:categoryId}`, `GET /services/audit-logs`, `POST|PUT|PATCH /services/{bulk-visit-charges,categories,:,:id,:id/toggle}`, `GET|PUT /pricing/{global,categories,services/:id,history}`, `GET|POST|PUT|PATCH|DELETE /coupons*`.
- **Booking & Dispatch (`:4004`):**
  - Cart (`CUSTOMER`/`PROVIDER`/`LAB`/`ADMIN`): `GET /cart`, `POST /cart/{add,items,batch,apply-coupon,checkout}`, `DELETE /cart{/clear,/item/:serviceId,/items/:serviceId}`.
  - Reviews: Public `GET /reviews/provider/:providerId`; Authenticated `GET /reviews/{my-reviews,booking/:bookingId}`, `POST /reviews`.
  - Bookings: `POST /bookings` (`CUSTOMER`/`PROVIDER`/`LAB`/`ADMIN`), `POST /bookings/manual` (`ADMIN`/`CLINIC`), `GET /bookings{/active,/previously-booked-providers,/:id,/:id/live-status,/:id/contact,/:id/live-location}`, `GET /bookings/provider{/analytics}`, `GET /provider{s}/pending-count`, `GET /bookings/clinic`, `GET /bookings/lab`, `POST|PATCH /bookings/:id/{location,accept,reject,arrived,start,complete,cancel,reschedule,assign-team-member,status}`.
  - Diagnostic Portals: `GET /owner/bookings`, `POST /owner/bookings/:id/assign` (`LAB`/`ADMIN`); `GET /employee/bookings`, `POST|PUT|PATCH /employee/bookings/:id/{accept,reject,status}` (`LAB_EMPLOYEE`/`ADMIN`).
- **Payment & Ledger (`:4005`):**
  - Webhooks (HMAC): `POST /payments/webhook`, `POST /settlements/webhook`.
  - Payments (`CUSTOMER`/`PROVIDER`/`LAB`/`ADMIN`): `POST /payments/{initiate,create-order,verify,cash,cash-payment,cancellations/:id/cancel}`, `GET /payments{/history,/booking/:bookingId,/cancellations/:id/preview}`. Admin: `PATCH /payments/manual/:bookingId`, `GET /payments/admin/stats`.
  - Refunds: `GET /refunds{/history,/cancellation-preview/:id,/booking/:bookingId}`, `POST /refunds/initiate` (`ADMIN`/`CUSTOMER`), `POST /refunds/:refundId/retry` (`ADMIN`, **simulated `rfnd_*`**), `POST /refunds/{cancel-booking,cancel-with-refund}/:id`.
  - Settlements: `GET /settlements/{my-earnings,cash-payables,provider/monthly,summary,}` (`PROVIDER`/`CLINIC`/`LAB`/`ADMIN`), `POST /settlements/{pay-platform,pay-platform-fee,create-order}` (**`create-order` simulated `order_stl_*`**); Admin: `GET /settlements/{admin/all,admin-ledger,admin/cash-overview,admin-cash-payables}`, `POST|PATCH /settlements/{process/:settlementId,admin-verify-cash/:id,:id/verify}`.
- **Media & Documents (`:4006`):**
  - Docs: `POST /documents/upload` (Optional auth), `GET /documents/profile-photo/:docId` (Public for photo types only), `GET /documents/{view/:docId,:docId/signed-url}` (Owner/`ADMIN`), `GET /documents/audit/:resourceId` (`ADMIN`), `POST /admin/verify-document/:docId` (`ADMIN`).
  - Reports: `POST /reports/upload`, `PUT|POST /reports/:id/replace` (`LAB`/`ADMIN`); `GET /reports/my-reports` (`CUSTOMER`/`ADMIN`); `GET /reports/owner` (`LAB`/`ADMIN`); `GET /reports/admin` (`ADMIN`); `PATCH /reports/:id/viewed` (`CUSTOMER`/`ADMIN`); `GET /reports/{booking/:bookingId,:id/history,:id/download,:id/preview,:id/signed-url}` (Owner Lab/Patient/`ADMIN`).
- **Notifications & Socket.IO (`:4007`):**
  - `GET|POST|PUT|PATCH|DELETE /notifications{/unread-count,/read-all,/:id/read,/web-push-config,/device-token,/preferences}` (Authenticated); `POST /notifications/test-push` (`ADMIN`); `GET|POST /admin/notifications/{recipients,send,history,history/:id,:id}` (`ADMIN`); WebSocket `/socket.io/*` (JWT handshake required).
- **Compliance & Support (`:4008`):**
  - Policies: `GET|POST|PUT|PATCH|DELETE /policies/admin*` (`ADMIN`); `GET|POST /policies{/my,/patient,/provider,/lab,/pending-updates,/booking-rules/:audience,/booking/:bookingId/cancellation-preview,/accept,/accept-all,/:id/accept}`.
  - Support: `GET /support/config` (Public); `GET|POST|DELETE /support/{chat*,targets,complaints*}` (Authenticated); `GET|PATCH /support/admin/complaints*` (`ADMIN`); *(unblocked internal route bug `/support/internal/user-complaints/:userId`)*.

---

## 5. Database Tables, Enums & RabbitMQ Event Map

### 5.1 PostgreSQL Tables & Status Enums
- **`db_identity`:** Tables `users`, `id_counters`, `invites`, `audit_logs`, `outbox_events`. Enums: `UserRole` (`CUSTOMER | PROVIDER | CLINIC | LAB | LAB_EMPLOYEE | ADMIN`), `VerificationStatus` (`NOT_REQUIRED | PENDING_VERIFICATION | VERIFIED | REJECTED`), `InviteStatus`, `AuditActionType`.
- **`db_directory`:** Tables `customer_profiles`, `customer_addresses`, `provider_profiles`, `provider_working_hours`, `provider_workplace_experiences`, `provider_team_members`, `lab_profiles`, `lab_opening_hours`, `lab_custom_pricing`, `diagnostic_employees`, `clinic_profiles`, `clinic_opening_hours`, `directory_user_refs`, `directory_audit_logs`, `outbox_events`. Enums: `GenderType`, `ExperienceType`, `CourseStatus`, `AvailabilityStatus` (`available | offline`), `StaffVerificationStatus`, `EmployeeLifecycleStage` (`CREATED | PHONE_VERIFICATION_PENDING | DOCUMENTS_PENDING | UNDER_REVIEW | VERIFIED | ACTIVE | REJECTED | INACTIVE | SUSPENDED`), `DiagnosticEmployeeRole` (`PHLEBOTOMIST | LAB_TECHNICIAN | SAMPLE_COLLECTOR | COORDINATOR`).
- **`db_catalog`:** Tables `service_categories`, `services`, `service_plan_pricing`, `global_pricing_rules`, `category_pricing_configs`, `category_pricing_plan_defaults`, `pricing_audit_logs`, `coupons`, `coupon_redemptions`, `outbox_events`. Enums: `ServiceMode` (`HOME_VISIT | CLINIC_VISIT | LAB_VISIT`), `EngagementType`, `BookingPlan` (`SINGLE | WEEKLY | MONTHLY`), `VisitChargeType`, `CommissionType` (`PERCENTAGE | FIXED | MANUAL_COMMISSION | MANUAL_PROVIDER | INDEPENDENT`), `DiscountType`, `CouponAllocation` (`CAREPULSE | PROVIDER | PROPORTIONAL`), `PricingAuditTargetType`.
- **`db_booking`:** Tables `diagnostic_carts`, `diagnostic_cart_items`, `bookings`, `booking_items`, `booking_provider_responses`, `booking_status_history`, `booking_assignment_history`, `booking_live_tracking`, `reviews`, `outbox_events`. Enums: `BookingSource`, `ServiceMode`, `EngagementType`, `BookingPlan`, `PlanStatus`, `BookingStatus` (`REQUESTED | SEARCHING | PENDING | ACCEPTED | ASSIGNED | ON_THE_WAY | SAMPLE_COLLECTED | REPORTS_PENDING | REJECTED | IN_PROGRESS | COMPLETED | PAYMENT_PENDING | PAID | NO_PROVIDER_FOUND | CANCELLED | NO_SHOW`), `ProviderResponseStatus`, `AssignmentAction`, `EmployeeAcceptanceStatus`, `PatientType` (`MALE | FEMALE | CHILD`), `BookingFor`, `PreferredProviderGender`, `CancelledByRole`.
- **`db_payment`:** Tables `payments`, `refunds`, `settlements`, `cancellation_policies`, `outbox_events`, `payment_audit_logs`. Enums: `PaymentStatus`, `PaymentMethod`, `PaymentSource`, `RefundStatus`, `RefundInitiator`, `SettlementStatus` (`PENDING | SETTLED`), `PlatformSettlementStatus` (`DUE | OVERDUE | SUBMITTED | VERIFIED | PAID | DISPUTED | NOT_APPLICABLE`), `EntityRole`, `BookingPlan`.
- **`db_media`:** Tables `documents`, `diagnostic_reports`, `report_correction_history`, `media_access_audit_logs`, `outbox_events`. Enums: `DocumentType` (21 types), `DocumentStatus`, `ReportStatus` (`ACTIVE | SUPERSEDED | ARCHIVED`), `MediaAccessAction`.
- **`db_notification`:** Tables `notifications`, `device_tokens`, `admin_broadcasts`, `admin_broadcast_recipients`, `notification_delivery_logs`, `notification_preferences`, `outbox_events`. Enums: `UserRole`, `PushTokenType`, `DevicePlatform`, `BroadcastAudience`, `BroadcastSelectionType`, `BroadcastDeliveryStatus`, `DeliveryChannel`, `DeliveryStatus`.
- **`db_compliance`:** Tables `policies`, `policy_acceptances`, `complaints`, `support_chat_sessions`, `support_chat_messages`, `compliance_audit_logs`, `outbox_events`. Enums: `PolicyAudience`, `ComplaintType`, `ComplaintStatus`, `ComplaintPriority`, `ChatSender`.

### 5.2 RabbitMQ Events (`vitlojas.events` -> Queues)
- **Published (`OutboxRelay`):** `identity.user.{registered,logged_out_all,phone_changed,blocked,unblocked,status_updated,deleted,verification_updated}`, `directory.user.{verified,rejected}`, `directory.team_member.{created,verified}`, `directory.employee.{created,verified,status_updated}`, `directory.{customer,lab,provider}.updated`, `directory.provider.{availability_updated,registration_submitted}`, `catalog.{category.created,service.{created,updated,toggled},pricing.{bulk_visit_charges_updated,category_updated,global_updated,service_updated},coupon.{created,updated,toggled,deleted}}`, `booking.{created,accepted,rejected,provider_arrived,started,completed,cancelled,status_changed,employee_assigned,team_member_assigned,location_updated,review.created}`, `payment.verified`, `refund.processed`, `settlement.{recorded,cash.submitted,cash.status_changed}`, `report.{uploaded,replaced}`, `notification.broadcast.sent`, `compliance.{policy.updated,complaint.{created,updated}}`.
- **Consumers:** `q.directory.events` (`prefetch=1`), `q.booking.events` (`prefetch=10`), `q.payment.events` (`prefetch=10`), `q.notification.events` (`prefetch=10`), `q.audit.events` (`prefetch=20`), **`q.media.events` (NO consumer)**.

---

## 6. Baseline Build, Lint, Typecheck & Test Results

| Package / Suite | Check Command | Result | Observed Notes |
| :--- | :--- | :--- | :--- |
| `packages/shared-messaging` | `npm --prefix packages/shared-messaging run build` | **PASS** | `tsc` exited 0 |
| `packages/shared-messaging` | `npm --prefix packages/shared-messaging test` | **PASS** | Live Postgres outbox + RabbitMQ + Redis idempotency + DLQ verified |
| `gateway` | `npm --prefix gateway run build` | **PASS** | `tsc` exited 0 |
| `gateway` | `npm --prefix gateway test` | **PASS** | 7/7 gateway unit/auth/rate-limit checks passed |
| `gateway` | `npm --prefix gateway run test:security` | **PASS** | Production secret/CORS/external guard checks passed |
| `gateway` | `npm --prefix gateway run test:e2e` (`e2eMilestone3.test.ts`) | **FAIL (EXIT 1)** | Failed at `L135: ok(flushed >= 2)` — live container `vitlojas-identity-service` `OutboxRelay` flushed outbox rows concurrently before in-test relay |
| `gateway` | `npm --prefix gateway run test:e2e:m4` (`e2eMilestone4.test.ts`) | **FAIL (EXIT 1)** | Failed at `L212: 400 !== 201` on `register/lab` (test omits mandatory `profilePhotoDocId`/`ownerPhotoDocId`) |
| `gateway` | `npm --prefix gateway run test:e2e:remaining` | **FAIL (EXIT 1)** | Failed at `L322: 400 !== 201` on `register/provider` (test omits mandatory `profilePhotoDocId`) |
| All 8 `services/*` | `npm --prefix services/<svc> run build` + `tsc --noEmit` | **PASS (8/8)** | All Prisma clients generated + TypeScript compiled cleanly |
| `identity-service` | `npm test` + `optionalConfig.test.ts` | **PASS** | All checks + 6 extra assertions passed |
| `directory-service` | `npm test` + `providerDocSyncUnit.test.ts` | **PASS** | All checks + unit sync passed |
| `catalog-pricing-service` | `npm test` + `serviceSorting.test.ts` | **PASS** | All checks + ascending price sort tests passed |
| `booking-dispatch-service` | `npm test` + `bookingUuidResolution.test.ts` | **PASS** | 10/10 checks + 3/3 UUID assertions passed |
| `payment-ledger-service` | `npm test` (`paymentLedgerService.test.ts`) | **FAIL (EXIT 1)** | Step 9 (`L379`) failed `Prisma P2002` unique constraint on `Settlement.booking_id` (Step 3 already created settlement on `bookingWebhookId`) |
| `media-document-service` | `npm test` + `documentClaimUnit.test.ts` | **PASS** | S3/RustFS mode, Postgres binary mode, Lab Reports Phase 2 & claim unit passed |
| `notification-realtime-service` | `npm test` + `optionalConfig.test.ts` + `verificationRealtimeUnit.test.ts` | **PASS (w/ flag)** | `npm test` & `optionalConfig` passed; `verificationRealtimeUnit.test.ts` hit V8 Zone OOM under full `ts-node`, **PASS** with `ts-node --transpile-only` |
| `compliance-support-service` | `npm test` | **PASS** | 6/6 checks passed |
| `frontend` | `npm --prefix frontend run build` + 5 `tests/*.test.ts` | **PASS** | `tsc -b && vite build` + 5/5 esbuild CJS tests passed |
| `admin` | `npm --prefix admin run build` + 2 `tests/*.test.ts` | **PASS** | `tsc -b && vite build` + 2/2 esbuild CJS tests passed |
| `mobile` | `tsc --noEmit` + 5 `tests/*.test.ts` | **PASS** | Typecheck + 5/5 esbuild CJS tests passed |
| Infra unit tests | `validate-prod-env.test.mjs`, `healthcheck-monitor.test.mjs`, `infra/storage test` | **PASS** | 5/5 + 2/2 + 5/5 passed |
| **Linting (All workspaces)** | `oxlint` / `eslint` | **MISSING** | `.oxlintrc.json` exists in `frontend/` & `admin/`, but `oxlint` binary & `lint` scripts are absent across all packages |

---

## 7. Seeded Test Accounts (`qa/scripts/seed.mjs`, Manifest in `qa/seed-manifest.json`)

Created cleanly via Gateway APIs + Docker container DB updates (without modifying or deleting pre-existing data). Reference center: Indore Rajwada (`22.7196, 75.8577`, 5 km radius).

| Key | Role | Verification / State | Category / Scope | Location / Radius Bucket | Seed Check |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `qa-admin` | `ADMIN` | Active (`NOT_REQUIRED`) | Platform Admin | N/A | Logged in via `POST /auth/login` |
| `qa-patient-1` | `CUSTOMER` | Active | 2 saved Indore addresses | Rajwada (`22.7196, 75.8577`, Center) | Seeded |
| `qa-patient-2` | `CUSTOMER` | Active (cross-account IDOR target) | 1 saved Indore address | Palasia (`INSIDE_5KM`) | Seeded |
| `qa-provider-1` | `PROVIDER` | `VERIFIED`, `isAvailable: true` | `Physiotherapy` (5 services) | `22.7244, 75.8839` (`INSIDE_5KM` ~2.7 km) | Listed in `GET /providers` |
| `qa-provider-2` | `PROVIDER` | `VERIFIED`, `isAvailable: true` | `Physiotherapy` (5 services) | `22.7900, 75.9200` (`OUTSIDE_5KM` ~10.1 km) | Listed in `GET /providers` (`radius` ignored by provider API) |
| `qa-provider-3` | `PROVIDER` | `PENDING_VERIFICATION`, offline | `Elder Care` | `22.7050, 75.8700` (`INSIDE_5KM` ~2.0 km) | Excluded from public `/providers` |
| `qa-lab-1` | `LAB` | `VERIFIED`, active | 10 `Laboratory Test` items enabled | `22.7244, 75.8839` (`INSIDE_5KM` ~2.7 km) | Included in `radius=5` (`distKm=2.7`, 10 tests) |
| `qa-lab-2` | `LAB` | `VERIFIED`, active | 6 `Laboratory Test` items enabled | `22.6250, 75.8050` (`OUTSIDE_5KM` ~11.8 km) | Excluded in `radius=5`; included in `radius=all` (`distKm=11.8`) |
| `qa-emp-1` | `LAB_EMPLOYEE` | `VERIFIED`, Active (`VIT-LAB-000002`) | Assigned to `qa-lab-1` | `INSIDE_5KM` (`qa-lab-1`) | Seeded (**Note: 6-digit ID bug vs `VIT-LAB-0001`!**) |
| `qa-emp-2` | `LAB_EMPLOYEE` | `PENDING_VERIFICATION` (`VIT-LAB-000003`) | Assigned to `qa-lab-1` | `INSIDE_5KM` (`qa-lab-1`) | Seeded |
| `qa-emp-3` | `LAB_EMPLOYEE` | `VERIFIED`, `SUSPENDED` / `isActive: false` (`VIT-LAB-000004`) | Assigned to `qa-lab-1` | `INSIDE_5KM` (`qa-lab-1`) | Seeded |

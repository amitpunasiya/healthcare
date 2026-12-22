# VITLOJAS – Phase 2 Remaining Domain Services Implementation Report

**Repository:** `D:\Healthcare`  
**Report Path:** `D:\Healthcare\vitlojas-phase2-remaining-services-implementation-report.md`  
**Completed Scope:**
1. `booking-dispatch-service` (port `4004`, database `db_booking`)
2. `payment-ledger-service` (port `4005`, database `db_payment`)
3. `notification-realtime-service` (port `4007`, database `db_notification`)
4. `compliance-support-service` (port `4008`, database `db_compliance`)
5. Cross-service integration hooks in `directory-service` (port `4002`, database `db_directory`) and routing/security alignment in `gateway` (port `5000`)

**Preservation & Non-Destructive Guarantees:**
- Preserved all existing Docker volumes (`healthcare_vitlojas_pg_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_rustfs_logs`) and running containers (`vitlojas-postgres`, `vitlojas-redis`, `vitlojas-rabbitmq`, `vitlojas-rustfs`).
- MongoDB Atlas, `backend/` legacy server routes, uploaded documents/reports, and production traffic cutover were NOT modified or executed.
- Milestone 5 staging/production ETL was NOT executed.

---

## 1. Implemented Microservices & Changed Files

### 1.1 `booking-dispatch-service` (`services/booking-dispatch-service`, `db_booking`)
- **Files Created / Updated:**
  - `src/config.ts`, `src/middlewares/contextAuth.ts`, `src/utils/bookingUtils.ts`
  - `src/controllers/cartController.ts`, `src/controllers/bookingController.ts`, `src/controllers/reviewController.ts`
  - `src/services/eventConsumerService.ts`
  - `src/routes/bookingRoutes.ts`, `src/app.ts`, `src/server.ts`
  - `package.json`, `Dockerfile`, `.dockerignore`
  - `tests/bookingDispatchService.test.ts`
- **Implemented Behaviour:**
  - **Diagnostic Multi-Test Cart & ₹350 Rule:** Enforces `409 DIFFERENT_CENTRE` across centres, fetches authoritative prices from `catalog-pricing-service`, applies ₹75 visiting charge when subtotal < ₹350 and waives visiting charge (₹0) at/above ₹350, supports coupons, and emits `booking.created` via Transactional Outbox upon checkout.
  - **Atomic Accept Guard:** Verifies provider cash-settlement restrictions via `payment-ledger-service` (`/api/v1/settlements/internal/restriction/:providerUserId`) and uses a conditional `updateMany` compare-and-swap on `REQUESTED | SEARCHING | PENDING`, returning `409 BOOKING_ALREADY_CLAIMED` on concurrent double-accept attempts.
  - **Single 4-Digit Start OTP & No Second Completion OTP:** Generates a 4-digit `serviceOtp`, verifies it on `/start` (`ACCEPTED | ASSIGNED | ON_THE_WAY` → `IN_PROGRESS`), and completes via `/complete` (`IN_PROGRESS` → `PAYMENT_PENDING` or `COMPLETED`) without requiring a second completion OTP, emitting `booking.completed`.
  - **Arrival-Locked Cancellation:** Once `markProviderArrived` sets `providerArrivedAt` (or service reaches `IN_PROGRESS`), customer `/cancel` is blocked (`PROVIDER_ARRIVED_USE_DISPUTE` / `SERVICE_ALREADY_STARTED`) without blocking complaint/dispute filings.
  - **Live GPS Tracking & Contact Privacy:** `BookingLiveTracking` upserts provider coordinates and Haversine distance (`booking.location_updated` Outbox event); `/contact` is accessible only to participants while `ACCEPTED | ON_THE_WAY | IN_PROGRESS` (or `ADMIN`).
  - **Staff Assignment & Employee Isolation:** Lab owners assign active verified phlebotomists (`/api/v1/owner/bookings/:id/assign`), Providers/Clinics assign verified team members (`/:id/assign-team-member`), and `/api/v1/employee/bookings` strips customer OTPs and financial/commission fields.
  - **Reviews & Event Consumer:** Enforces one review per completed booking (`409` on duplicate), emits `booking.review.created`, and consumes `payment.verified` & `refund.processed` from `q.booking.events` with Redis idempotency.

### 1.2 `payment-ledger-service` (`services/payment-ledger-service`, `db_payment`)
- **Schema & Migration:** Added `PaymentAuditLog` (`prisma/migrations/20261216000000_payment_audit_logs/migration.sql`) to `db_payment`.
- **Files Created / Updated:**
  - `src/config.ts`, `src/middlewares/contextAuth.ts`, `src/utils/paymentUtils.ts`
  - `src/services/cashSettlementService.ts`, `src/services/paymentEventConsumer.ts`
  - `src/controllers/paymentController.ts`, `src/controllers/settlementController.ts`, `src/controllers/refundController.ts`, `src/controllers/cancellationController.ts`
  - `src/routes/paymentRoutes.ts`, `src/app.ts`, `src/server.ts`
  - `package.json`, `Dockerfile`, `.dockerignore`
  - `tests/paymentLedgerService.test.ts`
- **Implemented Behaviour:**
  - **Post-Service Home-Visit Gate:** Blocks premature home-visit payment initiation (`HOME_VISIT_POST_SERVICE_PAYMENT`) unless pre-pay or non-home visit.
  - **Razorpay HMAC & Webhook Idempotency:** Verifies `razorpay_order_id|razorpay_payment_id` via `crypto.timingSafeEqual` (`400 INVALID_PAYMENT_SIGNATURE` on mismatch), prevents duplicate settlements per `bookingId`, logs `PaymentAuditLog`, emits `payment.verified` via Outbox, and tracks `rawWebhookEvents` for webhook replay safety.
  - **24-Hour Cash Settlement & Restriction:** Consumes `booking.completed` on `q.payment.events` with `RedisIdempotencyStore` to record a single `Settlement` per `bookingId` (`paymentDeadline = +24h` on `CASH`), enforces overdue restriction via `/api/v1/settlements/internal/restriction/:providerUserId`, handles idempotent `pay-platform` (`platformPaymentTxnId`), and emits `settlement.cash.status_changed` upon admin verification (`/api/v1/settlements/:id/verify`).
  - **Cancellation Quotes, Refunds & Reconciliation:** Evaluates refund tiers using `CancellationPolicy`, blocks duplicate/excess refunds (`409 DUPLICATE_REFUND_BLOCKED`), and provides `/api/v1/payments/admin/stats` reconciliation totals.

### 1.3 `notification-realtime-service` (`services/notification-realtime-service`, `db_notification`)
- **Schema & Migration:** Added `OutboxEvent` (`prisma/migrations/20261216000000_notification_outbox/migration.sql`) to `db_notification`.
- **Files Created / Updated:**
  - `src/config.ts`, `src/middlewares/contextAuth.ts`
  - `src/services/deliveryProviders.ts`, `src/services/realtimeSocketService.ts`, `src/services/notificationEventConsumer.ts`
  - `src/controllers/notificationController.ts`, `src/controllers/adminNotificationController.ts`
  - `src/routes/notificationRoutes.ts`, `src/app.ts`, `src/server.ts`
  - `package.json`, `Dockerfile`, `.dockerignore`
  - `tests/notificationRealtimeService.test.ts`
- **Implemented Behaviour:**
  - **Socket.IO + Redis Adapter:** JWT handshake authentication joins `user:${userId}` and `role:${role}` rooms with `join_booking` / `leave_booking` support.
  - **BullMQ Dispatch & Idempotency:** Logs `NotificationDeliveryLog` keyed by `idempotencyKey` for BlackSMS, Amazon SES, Expo Push (`https://exp.host/--/api/v2/push/send`), Socket.IO, and In-App channels with exponential retry/backoff (`attempts: 3`) and sanitized BullMQ job IDs.
  - **RabbitMQ Consumer & Admin Broadcasts:** Consumes `q.notification.events` with `RedisIdempotencyStore` and supports idempotent Admin broadcasts (`idempotencyKey`) emitting `notification.broadcast.sent`.

### 1.4 `compliance-support-service` (`services/compliance-support-service`, `db_compliance`)
- **Schema & Migration:** Added `ComplianceAuditLog` and `OutboxEvent` (`prisma/migrations/20261216000000_compliance_audit_outbox/migration.sql`) to `db_compliance`.
- **Files Created / Updated:**
  - `src/config.ts`, `src/middlewares/contextAuth.ts`
  - `src/services/policySeedService.ts`
  - `src/controllers/policyController.ts`, `src/controllers/supportController.ts`
  - `src/routes/complianceRoutes.ts`, `src/app.ts`, `src/server.ts`
  - `package.json`, `Dockerfile`, `.dockerignore`
  - `tests/complianceSupportService.test.ts`
- **Implemented Behaviour:**
  - **Role-Isolated Policies:** Isolates `CUSTOMER`/`PATIENT`, `PROVIDER`, and `LAB` policies (`403 POLICY_ROLE_ISOLATION` on cross-role requests), tracks versioned `PolicyAcceptance`, exposes `/api/v1/policies/internal/booking-snapshot`, and provides Admin CRUD + `compliance.policy.updated` Outbox events.
  - **Vitlojas AI Chatbot (+ Optional Gemini Fallback):** Preserves deterministic role-aware intents (`CUSTOMER`, `PROVIDER`, `LAB`/`LAB_EMPLOYEE`, Emergency `112`), supports optional Gemini API enhancement when `GEMINI_API_KEY` is provided, and enforces per-user chat session isolation (`403 CHAT_SESSION_ISOLATION`).
  - **Booking-Verified Complaints:** Allows Customers and Providers/Labs to file complaints against bookings they participated in (`403 COMPLAINT_BOOKING_OWNERSHIP_DENIED` otherwise) and emits `compliance.complaint.created` / `compliance.complaint.updated`.

### 1.5 Cross-Service Integration (`directory-service`, `gateway`, `docker-compose.yml`)
- `services/directory-service/src/services/identitySyncService.ts`: handles `settlement.cash.status_changed` (`isCashSettlementOverdue`) and `booking.review.created` (`ProviderProfile` `rating` / `reviewCount`).
- `services/directory-service/src/app.ts`: added `requireInternalServiceSecret`-guarded `/api/v1/directory/internal/actor-summary/:userId` and `/api/v1/directory/internal/team-member/:memberId`.
- `gateway/src/app.ts`: routes `/api/v1/owner/bookings` and `/api/v1/employee/bookings` to `booking-dispatch-service`, and blocks external requests to `/api/v1/directory/internal`, `/api/v1/bookings/internal`, `/api/v1/payments/internal`, `/api/v1/refunds/internal`, `/api/v1/settlements/internal`, `/api/v1/notifications/internal`, and `/api/v1/policies/internal` (`403 FORBIDDEN`).
- `gateway/tests/e2eRemainingServices.test.ts` & `gateway/package.json`: full 7-service + API Gateway E2E suite (`test:e2e:remaining`).
- `docker-compose.yml`: updated service build context & cross-service environment wiring.

---

## 2. Verified Test, Build & Docker Evidence (From Recorded Task Logs)

| Check / Task | Recorded Evidence & Result |
|---|---|
| `booking-dispatch-service` (`npm --prefix d:\Healthcare\services\booking-dispatch-service test`) | **PASSED (`exit 0`, `task-11515`)** — 7/7 checks passed (`ALL CHECKS PASSED`). *(Also re-run in `task-11730` after `contextAuth.ts` edit and printed all 7 `[booking-test]` passes before `task-11730` reached the pre-fix notification hang.)* |
| `payment-ledger-service` (`npm --prefix d:\Healthcare\services\payment-ledger-service test`) | **PASSED (`exit 0`, `task-11543`)** — `build` + 6/6 test checks passed (`ALL CHECKS PASSED`). *(Also printed all 6 `[payment-test]` passes inside `task-11730`.)* |
| `notification-realtime-service` (`npm --prefix d:\Healthcare\services\notification-realtime-service test`) | **PASSED (`exit 0`, `task-11740`)** — all 6 checks passed (`[notif-test] ALL CHECKS PASSED`), including Socket.IO push, BullMQ `SENT` delivery log, broadcast `idempotencyKey`, and RabbitMQ DLQ routing. |
| `compliance-support-service` (`npm --prefix d:\Healthcare\services\compliance-support-service test`) | **PASSED (`exit 0`, `task-11740`)** — all 5 checks passed (`[compliance-test] ALL CHECKS PASSED`). |
| `directory-service` (`npm --prefix d:\Healthcare\services\directory-service run build && test`) | **PASSED (`exit 0`, `task-11638`)** — `DIRECTORY SERVICE TEST SUMMARY: ALL TESTS PASSED`. |
| `api-gateway` (`test`, `test:e2e`, `test:e2e:m4`) | **PASSED (`exit 0`, `task-11712`, `1m42s`)** — Gateway integration (`6/6`), Milestone 3 E2E (`3/3`), and Milestone 4 E2E (`3/3`) all passed. |
| `api-gateway` (`test:e2e:remaining`) & `docker compose -f d:\Healthcare\docker-compose.yml config -q` | **PASSED (`exit 0`, `task-11701`, `30s`)** — `FULL CROSS-SERVICE E2E SUMMARY: ALL 7 SERVICES + GATEWAY PASSED` (6/6 cross-service scenarios) + valid Compose configuration (`exit 0`). |
| `infra/migrations` (`npm --prefix d:\Healthcare\infra\migrations run test`) | **PASSED (`exit 0`, `task-11721`, `1m26s`)** — `TEST SUMMARY: 41 PASSED, 0 FAILED` (including `validateAllSchemas` passing all 8 Prisma schemas). |
| Non-regression application builds (`backend`, `frontend`, `admin`, `mobile`) | **`backend` (`tsc`), `frontend` (`tsc -b && vite build`, 1678 modules), `admin` (`tsc -b && vite build`, 1591 modules):** passed in `task-11670` (whose final `npx --prefix ... tsc` shell command for `mobile` failed syntax). **`mobile` (`d:\Healthcare\mobile\node_modules\.bin\tsc -p d:\Healthcare\mobile\tsconfig.json --noEmit`):** passed separately with `exit 0`. |
| Docker image builds (`docker compose -f d:\Healthcare\docker-compose.yml build booking-dispatch-service payment-ledger-service notification-realtime-service compliance-support-service directory-service api-gateway`) | **PASSED (`exit 0`, `task-11706`, `12m28s`)** — all 6 images built cleanly (`healthcare-booking-dispatch-service` `1.2GB`, `healthcare-payment-ledger-service` `1.19GB`, `healthcare-notification-realtime-service` `1.23GB`, `healthcare-compliance-support-service` `1.19GB`, `healthcare-directory-service` `1.2GB`, `healthcare-api-gateway` `218MB` confirmed via `docker images` in `task-11740`). |

---

## 3. Next Milestone Readiness

All 8 Phase 2 domain microservices (`identity-service`, `directory-service`, `catalog-pricing-service`, `booking-dispatch-service`, `payment-ledger-service`, `media-document-service`, `notification-realtime-service`, `compliance-support-service`) and `api-gateway` are implemented, tested, and Docker-packaged.

**Milestone 5 (Staged MongoDB & Uploads ETL) has NOT been started and remains pending separate user approval.**

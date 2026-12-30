# VITLOJAS QA Audit Progress Tracker

**Active Branch:** `qa/audit`  
**Latest Commit Anchor:** `42d4544` (plus QA Phase 0 files in `qa/`)  
**Reference Doc:** `qa/SYSTEM_MAP.md`, `qa/TRACEABILITY.md`

---

## Module Status Board

| Phase / Module | Status | Notes |
| :--- | :--- | :--- |
| **Phase 0: Map the Project** | **DONE** | System map, 8-DB/API/screen inventories, build/test baseline, 11 seed accounts, `TRACEABILITY.md` complete |
| **Phase 1: Patient (Web & Mobile)** | PENDING | Next up |
| **Phase 1: Provider (Web & Mobile)** | PENDING | — |
| **Phase 1: Lab Owner (Web & Mobile)** | PENDING | — |
| **Phase 1: Lab Employee (Web & Mobile)** | PENDING | — |
| **Phase 1: Clinic & Admin Portals** | PENDING | — |
| **Phase 2: E2E Flows Across Roles (Playwright + Mobile)** | PENDING | Home visit (3 categories), Lab, Onboarding, Cash settlement, Failure paths |
| **Phase 3: Business Rules Automated Suite** | PENDING | ₹349/₹350/₹351 threshold, rule precedence, tampering, concurrency, OTP/IST/rounding |
| **Phase 4: Security (Direct API Matrix & IDOR)** | PENDING | Role x Endpoint matrix, IDOR, upload validation, rate limits, Socket/channel auth |
| **Phase 5: Reliability & Fault Injection** | PENDING | Concurrency races, double-clicks, webhook replay, Redis/RabbitMQ/storage/service stop tests |
| **Report: `qa/QA_REPORT.md` (STOP Gate)** | PENDING | Consolidate findings + questions and await explicit user approval before Phase 6 fixes |
| **Phase 6: Fixes & Regression** | BLOCKED (Awaiting Approval) | Do not fix production code until Phase 5 + `qa/QA_REPORT.md` approval |

---

## Phase 0 Key Baseline Findings (Needs Investigation / Tracking Through Phases 1–5)

### Immediate Architecture / Bug Signals Observed Live or in Code Map
1. **[CRITICAL Security Gap] `/api/v1/support/internal/*` Exposed Through API Gateway:** `gateway/src/app.ts:107-134` omits `/api/v1/support/internal`, while `httpProxy.ts:37` injects `x-internal-service-secret` on proxied calls.
2. **[CRITICAL Docker Networking Bug] Missing `*_SERVICE_URL` Env Vars in `docker-compose.yml`:** `directory-service` lacks `BOOKING_SERVICE_URL`/`PAYMENT_SERVICE_URL`/`COMPLIANCE_SERVICE_URL`; `booking-dispatch-service` lacks `PAYMENT_SERVICE_URL`; `identity-service` lacks `BOOKING_SERVICE_URL`; `payment-ledger-service` lacks `COMPLIANCE_SERVICE_URL`. In containers they fall back to `127.0.0.1:400x`.
3. **[HIGH Reliability Bug] Unconsumed RabbitMQ Queue & Directory DLQ Poisoning:** `q.media.events` (`identity.user.deleted`) has **0 consumers**. `dlq.q.directory.events` holds **18 dead-lettered messages** from `P2002 (care_pulse_id)` conflicts caused by prior tests deleting `db_identity.users` / rolling back `id_counters` without clearing `db_directory.directory_user_refs` + `identitySyncService.ts:96` lacking stale `carePulseId` handling.
4. **[HIGH Lab Employee ID Format & Race]:** Live employee provisioning via `POST /api/v1/owner/employees` created `VIT-LAB-000002..000004` (**6 digits**) via `nextCarePulseId` (`padStart(6, '0')`), violating the `VIT-LAB-0001` **4-digit** format; `diagnosticPortalController.ts:432` also builds a racy `count()+1` string before discarding it.
5. **[HIGH Baseline Test Failures]:**
   - `gateway:test:e2e` (`e2eMilestone3.test.ts:135`): fails against live Docker `OutboxRelay` race (`flushed >= 2`).
   - `gateway:test:e2e:m4` (`e2eMilestone4.test.ts:212`) & `gateway:test:e2e:remaining` (`e2eRemainingServices.test.ts:322`): fail `400 !== 201` on partner registration (tests omit mandatory photo field).
   - `service:payment-ledger-service` (`paymentLedgerService.test.ts:379`): fails `Prisma P2002` duplicate `Settlement.booking_id` on Step 9.
   - `verificationRealtimeUnit.test.ts`: OOM (`EXIT 134`) under full `ts-node` (passes under `ts-node --transpile-only`).
6. **[HIGH Gateway / Route Mismatches]:** `GET /api/v1/labs/me` 404; `POST /api/v1/bookings/pricing-quote` forces 401 at Gateway despite `optionalBookingAuth`; `CustomerDashboard.tsx:64` sends `PATCH /bookings/:id/status` (403 for `CUSTOMER`).
7. **[HIGH README vs Code Gaps]:**
   - Provider discovery (`GET /providers`) and booking dispatch (`createOnlineBooking`, `getProviderPendingCount`) have **zero 5 km Haversine / nearest-provider filtering** (only `/labs` filters by 5 km).
   - Mobile Razorpay checkout (`BookingDetailScreen.tsx:189`) fakes `pay_*`/`sig_*` without Razorpay SDK/WebView; Mobile Lab portal has no report upload UI and lab doc viewer reads wrong AsyncStorage key `'token'`.
   - `payment-ledger-service` refunds (`rfnd_*`) and platform settlement orders (`order_stl_*`) are simulated rather than calling Razorpay APIs.
   - Web omits customer review submission (`POST /reviews`) UI and Wizard coupon UI; Clinic UI omits link to `/provider/team`.
   - Inactive `Child Care` row remains in `db_catalog.service_categories`; `/adult-care` alias route remains in `admin/src/App.tsx:371`.

### External Integration Sandboxes Unavailable Locally (Will Mark External Delivery Checks `BLOCKED` Where Appropriate)
- **BlackSMS:** `BLACKSMS_API_KEY` empty (dev uses `DEV_OTP_BYPASS=true`).
- **Razorpay:** `RAZORPAY_KEY_ID` / `KEY_SECRET` / `WEBHOOK_SECRET` empty locally (no `rzp_test_*` sandbox configured in `.env`).
- **Firebase FCM / Expo Push / AWS SES / Gemini AI:** Disabled or keys empty locally.

---

## Next Action
Begin **Phase 1 — Module 1: Patient Role (Web & Mobile)** testing, checking browser Playwright/Chrome availability and executing every Patient screen, validation, cart, booking, tracking, payment, history, review, notification, and report flow against live Docker services.

# VITLOJAS QA Audit Progress Tracker

**Active Branch:** `qa/audit`  
**Latest Commit Anchor:** `42d4544` (plus QA Phase 0 files in `qa/`)  
**Reference Doc:** `qa/SYSTEM_MAP.md`, `qa/TRACEABILITY.md`

---

## Module Status Board

| Phase / Module | Status | Notes |
| :--- | :--- | :--- |
| **Phase 0: Map the Project** | **DONE** | System map, 8-DB/API/screen inventories, build/test baseline, 11 seed accounts, `TRACEABILITY.md` complete |
| **Phase 1: Patient (Web & Mobile)** | **DONE (Web/API)** | API (11 PASS, 5 FAIL, 1 BLOCKED) & live Web recheck complete; Mobile device render `BLOCKED` |
| **Phase 1: Provider (Web & Mobile)** | **DONE (Web/API)** | Found unverified ONLINE bug (`C-03`) & `/provider/earnings` `502` (`C-02`) |
| **Phase 1: Lab Owner (Web & Mobile)** | **DONE (Web/API)** | Found `/owner/earnings` & `/owner/financials` `502` (`C-02`), `GET /labs/me` `500` (`H-01`), 6-digit ID (`H-07`) |
| **Phase 1: Lab Employee (Web & Mobile)** | **DONE (Web/API)** | 3/3 web routes clean; suspended blocked (`403`); unverified allowed (`M-01`) |
| **Phase 1: Clinic & Admin Portals** | **DONE (Web/API)** | 19/19 Admin API routes `200`; 15/15 Admin Web routes `0` errors (`/adult-care` alias live); cross-service user detail `502`/`500` |
| **Phase 2: E2E Flows Across Roles (Playwright + Mobile)** | **DONE (API Core)** | Atomic double-claim race (`200`/`409`), OT/Elder Care, Lab cart→assign→collect PASS; OTP completion & PDF upload script re-verify in Phase 6 |
| **Phase 3: Business Rules Automated Suite** | **DONE** | Tampering guard (`₹450`), Lab ascending sort (`146`), `₹351` cart notice PASS; past `bookingDate` `201` FAIL (`H-05`) |
| **Phase 4: Security (Direct API Matrix & IDOR)** | **DONE** | **CRITICAL:** `/api/v1/support/internal/*` returned `200` as `CUSTOMER` (`C-01`); RBAC 11/11, IDOR, `.exe` upload, HMAC webhook, Socket.IO auth PASS |
| **Phase 5: Reliability & Fault Injection** | **DONE** | 6 missing `*_SERVICE_URL` vars (`C-02`); `q.media.events` `0` consumers (`H-08`); DLQs `0`, Outbox `0` |
| **Report: `qa/QA_REPORT.md` (STOP Gate)** | **DONE** | Consolidated findings & fix batches awaiting explicit user approval |
| **Phase 6: Fixes & Regression** | **DONE (Batch 1+2+M-01)** | `16/16` live verification checks PASS, `4/4` Chrome UI rechecks PASS, `istDateTimeValidation.test.ts` PASS, `frontend` build PASS, 13/13 containers healthy |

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

### Scope Decisions Confirmed by Product Owner (2026-12-30)
- **Razorpay Live Checkout:** Deferred / out of fix scope (owner will integrate a different payment gateway later). Live Razorpay checkout UI/orders marked **`BLOCKED` (Deferred by owner)**; Cash-on-visit, booking payment state, settlement ledger, and webhook/tamper security checks remain in audit scope.
- **Coupons:** Plan cancelled by owner (`BLOCKED` / out of scope). Non-coupon pricing (₹349/₹350/₹351 threshold, rule precedence, tampering guards) remains in audit scope.

### External Integration Sandboxes Unavailable Locally (Will Mark External Delivery Checks `BLOCKED` Where Appropriate)
- **BlackSMS:** `BLACKSMS_API_KEY` empty (dev uses `DEV_OTP_BYPASS=true`).
- **Razorpay:** `RAZORPAY_KEY_ID` / `KEY_SECRET` / `WEBHOOK_SECRET` empty locally (no `rzp_test_*` sandbox configured in `.env`).
- **Firebase FCM / Expo Push / AWS SES / Gemini AI:** Disabled or keys empty locally.

---

## Next Action
**STOP Gate reached:** Present [qa/QA_REPORT.md](file:///d:/Healthcare/qa/QA_REPORT.md) to the product owner and await explicit approval before applying **Phase 6** fixes (Batch 1: Critical `C-01`..`C-03`, Batch 2: High `H-01`..`H-09`, plus decisions on `H-04`, `H-07`, and `M-01`).

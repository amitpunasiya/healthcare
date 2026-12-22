# VITLOJAS – PHASE 8.7: PRODUCTION ENVIRONMENT CONFIGURATION & DEPENDENCY AUDIT

**Date:** 2026-12-18  
**Baseline:** `main @ 3659be7cec6164044bb9075c6a5703530fac6d69`  
**Mode:** Strictly Read-Only Audit (Zero code edits, zero `.env` creation, zero credential generation/activation)

---

## 1. Executive Summary

An exhaustive read-only inspection of `docker-compose.yml`, `docker-compose.prod.yml`, `.env.production.example`, `infra/scripts/validate-prod-env.mjs`, `gateway/src/config.ts`, all `8` microservice `src/config.ts` modules, `frontend/src`, `admin/src`, and `mobile/src` confirms:

1. **Core Secrets & Fail-Fast Guards (`PASS`):** `JWT_SECRET` (`>= 32` chars), `INTERNAL_SERVICE_SECRET` (`>= 16` chars), `9` distinct PostgreSQL passwords, `REDIS_PASSWORD`, `RABBITMQ_DEFAULT_PASS`, `CORS_ORIGIN`, `AWS_S3_*`, `RAZORPAY_*`, and `BLACKSMS_*` are strictly enforced across `docker-compose.prod.yml`, service startup validators, and `validate-prod-env.mjs`.
2. **Optional Integration Runtime Fallbacks vs. Startup Fail-Fast (`CONDITIONAL / CODE-CHANGE IDENTIFIED`):**
   - `GEMINI_API_KEY`: Cleanly optional at both Compose and runtime (`supportController.ts:134` falls back to the deterministic support chatbot).
   - `EXPO_ACCESS_TOKEN`: Cleanly optional (`deliveryProviders.ts:175` omits `Authorization` header if unset).
   - **`AWS_SES_*` Fail-Fast Mismatch:** Runtime transport (`AwsSesEmailTransport.sendEmail` in `deliveryProviders.ts:72`) cleanly returns `DeliveryStatus.SKIPPED` when `SES_ENABLED !== 'true'`. However, **3 layers still fail-fast unconditionally in `NODE_ENV=production`**: `docker-compose.prod.yml` (`:?` lines 165–168), `services/notification-realtime-service/src/config.ts` (lines 46–52), and `infra/scripts/validate-prod-env.mjs` (lines 38–41).
   - **`FIREBASE_*` Fail-Fast Mismatch:** Runtime push transport (`deliveryProviders.ts:103`) and `frontend/src/config/firebase.ts` (`lines 16–20`) degrade safely when unconfigured, yet **4 layers enforce `FIREBASE_*` unconditionally in production**: `docker-compose.prod.yml` (lines 85–87, 170–172), `identity-service/src/config.ts` (lines 25–27), `notification-realtime-service/src/config.ts` (lines 54–59), and `validate-prod-env.mjs` (lines 42–44).
3. **Validation Script Security (`PASS`):** `node --test infra/scripts/validate-prod-env.test.mjs` passed `2/2` tests, confirming `41` production checks (live `rzp_live_` key prefix, unique DB passwords, `ADMIN_BIND_IP !== 0.0.0.0`, HTTPS origins, placeholder rejection) without printing any secret value.

---

## 2. Detailed Integration & Secret Audit

### A. Mandatory Core & Financial/Auth Integrations
- **JWT & Internal Service Secrets (`JWT_SECRET`, `INTERNAL_SERVICE_SECRET`):** Enforced in `gateway/src/config.ts` (`>= 32` / `>= 16` chars, placeholder regex) and all `8` microservices. `JWT_EXPIRES_IN` defaults to `1d`; `REFRESH_TOKEN_TTL_SECONDS` defaults to `604800` (`7` days).
- **BlackSMS (`BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID`, `BLACKSMS_BASE_URL`):** Mandatory for Mobile + OTP login, registration, and account deletion (`identity-service/src/config.ts:19-24`, `smsService.ts:18`) and SMS notifications (`notification-realtime-service/src/config.ts:40-44`).
- **Razorpay Live (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`):** Mandatory in `payment-ledger-service/src/config.ts:22-27` and `validate-prod-env.mjs:32-34` (enforces `rzp_live_` prefix in production).
- **AWS S3 Mumbai (`S3_REGION=ap-south-1`, `S3_ENDPOINT=https://s3.ap-south-1.amazonaws.com`, `S3_FORCE_PATH_STYLE=false`, `AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`):** Mandatory in `media-document-service/src/config.ts:18-29` (requires `https://` endpoint and non-placeholder credentials) and `docker-compose.prod.yml:58-65`.

### B. Optional / Conditional Integrations
- **`AWS_SES_*` (`AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `SES_FROM_EMAIL`, `SES_ENABLED`):**
  - Core booking, OTP, payment, settlement, and in-app/Socket/SMS notifications work cleanly with `SES_ENABLED=false`.
  - **Recommended Future Fix (Do Not Implement Yet):** Gate `AWS_SES_*` assertions in `notification-realtime-service/src/config.ts`, `validate-prod-env.mjs`, and `docker-compose.prod.yml` on `SES_ENABLED === 'true'` if email delivery is deferred past T-0.
- **`FIREBASE_*` (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`):**
  - Core booking, OTP, payment, Socket.IO realtime updates, and in-app notifications work cleanly without FCM push.
  - **Recommended Future Fix (Do Not Implement Yet):** Either provision a free Firebase Spark project service account before T-0 (zero cost, satisfies all current validators with zero code edits) OR gate `FIREBASE_*` assertions behind an explicit `FCM_ENABLED=true` flag in `identity-service`, `notification-realtime-service`, `docker-compose.prod.yml`, and `validate-prod-env.mjs`.
- **Minor Default Drift Noted (Non-Blocking):** `docker-compose.yml:440` defaults `GEMINI_MODEL` to `gemini-1.5-flash`, whereas `.env.production.example:80` and `compliance-support-service/src/config.ts:37` use `gemini-2.0-flash`. `.env` overrides the Compose default cleanly when set.

---

## 3. Validation Script Verification

- **Executed Command:** `node --test infra/scripts/validate-prod-env.test.mjs`
- **Result:** `2/2` tests passed (`0` failed, `0` skipped).
- **Verified Behaviors:**
  - Enforces `41` production rules (`REQUIRED_PROD_RULES`).
  - Rejects `rzp_test_` keys, reused DB passwords across the `9` PostgreSQL credentials, `ADMIN_BIND_IP=0.0.0.0`, HTTP/wildcard `CORS_ORIGIN`, and placeholder strings.
  - JSON output contains only `{ key, ok, reason }` — zero secret values exposed.

---

## 4. Companion Deliverables

- [vitlojas-production-environment-variable-matrix.md](file:///d:/Healthcare/vitlojas-production-environment-variable-matrix.md)
- [vitlojas-production-env-template-guide.md](file:///d:/Healthcare/vitlojas-production-env-template-guide.md)
# VITLOJAS – PRODUCTION ENVIRONMENT TEMPLATE GUIDE

**Date:** 2026-12-18  
**Reference Template:** `.env.production.example`  
**Security Rule:** Variable names and descriptions only — **zero real credentials**. On the production VPS, copy `.env.production.example` to `.env`, set `chmod 600 .env`, and validate with `node infra/scripts/validate-prod-env.mjs --env-file .env`.

---

## 1. Deployment Environment Variable Reference

### PostgreSQL 16 (10 variables)
- `POSTGRES_USER`: Cluster superuser name (`vitlojas_postgres_admin`).
- `POSTGRES_PASSWORD`: Unique `>= 16` char master password (generated at deploy).
- `IDENTITY_DB_PASSWORD`, `DIRECTORY_DB_PASSWORD`, `CATALOG_DB_PASSWORD`, `BOOKING_DB_PASSWORD`, `PAYMENT_DB_PASSWORD`, `MEDIA_DB_PASSWORD`, `NOTIFICATION_DB_PASSWORD`, `COMPLIANCE_DB_PASSWORD`: Eight **distinct** `>= 16` char passwords for least-privilege `svc_*` roles.

### Redis 7 & RabbitMQ 3.13 (6 variables)
- `REDIS_PASSWORD`: `>= 16` char Redis `requirepass` secret.
- `RABBITMQ_DEFAULT_USER`: Broker service username (`vitlojas_rmq`).
- `RABBITMQ_DEFAULT_PASS`: `>= 16` char broker password.
- `RABBITMQ_EXCHANGE`, `RABBITMQ_RETRY_EXCHANGE`, `RABBITMQ_DLX`: Topology exchanges (`vitlojas.events`, `vitlojas.retry`, `vitlojas.dlx`).

### Auth, Gateway & Network Hardening (7 variables)
- `NODE_ENV`: Must be `production`.
- `JWT_SECRET`: `>= 32` char random hex (`openssl rand -hex 48`).
- `INTERNAL_SERVICE_SECRET`: `>= 16` char random hex (`openssl rand -hex 32`) for internal service auth.
- `CORS_ORIGIN`: Comma-separated `https://` web origins (`https://vitlojas.com,https://www.vitlojas.com,https://admin.vitlojas.com`).
- `TLS_CERTS_DIR`: Host TLS cert path (`/etc/letsencrypt/live/vitlojas.com`).
- `ADMIN_BIND_IP`: `127.0.0.1` or private VPN IP for `:8443` (never `0.0.0.0`).
- `JWT_EXPIRES_IN` *(optional, default `1d`)*, `REFRESH_TOKEN_TTL_SECONDS` *(optional, default `604800`)*.

### AWS S3 Mumbai Private Storage (8 variables)
- `S3_REGION`: `ap-south-1`
- `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`: `https://s3.ap-south-1.amazonaws.com`
- `S3_FORCE_PATH_STYLE`: `false`
- `AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`: Scoped S3 IAM credentials.
- `S3_BUCKET_DOCUMENTS`, `S3_BUCKET_REPORTS`: `vitlojas-documents`, `vitlojas-reports`.
- `S3_SIGNED_URL_TTL_SECONDS` *(optional, default `300`)*.

### Client Build Targets (2 mandatory, 7 optional web Firebase)
- `VITE_API_BASE_URL`: `https://vitlojas.com/api/v1` (Website & Admin Vite build arg).
- `EXPO_PUBLIC_API_URL`: `https://vitlojas.com/api/v1` (EAS Android & iOS production build).
- `VITE_FIREBASE_*` *(optional)*: Leave blank if not using Web Firebase SDK.

### External Messaging, Payments & Optional Services
- **Razorpay Live (`REQUIRED`):** `RAZORPAY_KEY_ID` (`rzp_live_*`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **BlackSMS (`REQUIRED`):** `BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID` (`VITLJS`), `BLACKSMS_BASE_URL` (`https://blacksms.in/api`).
- **Amazon SES (`CURRENTLY FAIL-FAST`):** `AWS_SES_REGION` (`ap-south-1`), `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `SES_FROM_EMAIL`, `SES_ENABLED` (`true`/`false`).
- **Firebase Admin (`CURRENTLY FAIL-FAST`):** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (escaped `\n` PEM string).
- **Optional Runtime Flags:** `EXPO_ACCESS_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-2.0-flash`), `ALERT_WEBHOOK_URL`.
- **Cutover Delta ETL Only:** `MONGODB_URI` (read-only Atlas URI, remove/revoke after 7-day gate).

---

## 2. Configuration Adjustments Required Only If Deferring SES / Firebase

*(Do NOT edit while under technical freeze unless explicitly approved)*:
1. **If launching with `SES_ENABLED=false` without SES IAM keys:** Gate `AWS_SES_*` assertions in `docker-compose.prod.yml` (lines 165–168), `services/notification-realtime-service/src/config.ts` (lines 46–52), and `infra/scripts/validate-prod-env.mjs` (lines 38–41) on `SES_ENABLED === 'true'`.
2. **If launching without Firebase Spark FCM keys:** Gate `FIREBASE_*` assertions behind `FCM_ENABLED === 'true'` in `docker-compose.prod.yml`, `identity-service/src/config.ts`, `notification-realtime-service/src/config.ts`, and `infra/scripts/validate-prod-env.mjs` (alternatively, provisioning a free Spark Firebase service account requires zero code changes).

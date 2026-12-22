# VITLOJAS – PRODUCTION ENVIRONMENT VARIABLE MATRIX

**Date:** 2026-12-18  
**Classification Legend:** `REQUIRED` | `OPTIONAL` | `DEVELOPMENT ONLY` | `GENERATED AT DEPLOYMENT`

---

## 1. Core Platform, Database, Cache & Messaging

| Variable | Classification | Scope | Production Requirement / Notes |
|---|---|---|---|
| `NODE_ENV` | `REQUIRED` | Gateway + All 8 Services | Must be `production` |
| `POSTGRES_USER` | `REQUIRED` | `postgres` | Admin username (`vitlojas_postgres_admin`) |
| `POSTGRES_PASSWORD` | `GENERATED AT DEPLOYMENT` | `postgres` | Unique `>= 16` char secret (must differ from all 8 service DB passwords) |
| `IDENTITY_DB_PASSWORD` .. `COMPLIANCE_DB_PASSWORD` (8 vars) | `GENERATED AT DEPLOYMENT` | `postgres` + 8 Services | 8 distinct `>= 16` char passwords injected into `DATABASE_URL` |
| `REDIS_PASSWORD` | `GENERATED AT DEPLOYMENT` | `redis`, Gateway, 8 Services | `>= 16` char secret injected into `REDIS_URL` |
| `RABBITMQ_DEFAULT_USER` | `REQUIRED` | `rabbitmq`, `rabbitmq-init`, 8 Services | Default `vitlojas_rmq` |
| `RABBITMQ_DEFAULT_PASS` | `GENERATED AT DEPLOYMENT` | `rabbitmq`, `rabbitmq-init`, Gateway, 8 Services | `>= 16` char secret injected into `RABBITMQ_URL` |
| `RABBITMQ_EXCHANGE` / `_RETRY_EXCHANGE` / `_DLX` | `OPTIONAL` | `rabbitmq` / Messaging | Defaults: `vitlojas.events`, `vitlojas.retry`, `vitlojas.dlx` |
| `DATABASE_URL` / `REDIS_URL` / `RABBITMQ_URL` | `GENERATED AT DEPLOYMENT` | Gateway + Services | Composed automatically in `docker-compose.prod.yml` from DB/Redis/RMQ credentials |

---

## 2. Security, Gateway, Proxy & TLS

| Variable | Classification | Scope | Production Requirement / Notes |
|---|---|---|---|
| `JWT_SECRET` | `GENERATED AT DEPLOYMENT` | Gateway + All 8 Services | `>= 32` chars (`openssl rand -hex 48`), non-placeholder |
| `INTERNAL_SERVICE_SECRET` | `GENERATED AT DEPLOYMENT` | Gateway + All 8 Services | `>= 16` chars (`openssl rand -hex 32`), HMAC/internal header auth |
| `JWT_EXPIRES_IN` | `OPTIONAL` | `identity-service` | Default `1d` |
| `REFRESH_TOKEN_TTL_SECONDS` | `OPTIONAL` | `identity-service` | Default `604800` (7 days) |
| `CORS_ORIGIN` | `REQUIRED` | `api-gateway`, `notification-realtime-service` | Explicit `https://` comma-separated origins (no `*` or `localhost`) |
| `TLS_CERTS_DIR` | `REQUIRED` | `nginx` | Host directory containing `fullchain.pem` & `privkey.pem` |
| `ADMIN_BIND_IP` | `REQUIRED` | `nginx` (`:8443`) | Must be `127.0.0.1` or private VPN/bastion IP (never `0.0.0.0`) |
| `RATE_LIMIT_ENABLED` / `PROXY_TIMEOUT_MS` | `OPTIONAL` | `api-gateway` | Defaults `true` / `25000` |

---

## 3. Object Storage (AWS S3 Mumbai vs. Dev RustFS)

| Variable | Classification | Scope | Production Requirement / Notes |
|---|---|---|---|
| `S3_REGION` | `REQUIRED` | `media-document-service` | `ap-south-1` |
| `S3_ENDPOINT` / `S3_PUBLIC_ENDPOINT` | `REQUIRED` | `media-document-service` | `https://s3.ap-south-1.amazonaws.com` |
| `S3_FORCE_PATH_STYLE` | `REQUIRED` | `media-document-service` | `false` for AWS S3 (`true` is dev RustFS only) |
| `AWS_S3_ACCESS_KEY_ID` / `AWS_S3_SECRET_ACCESS_KEY` | `REQUIRED` | `media-document-service` | Mapped to `S3_ACCESS_KEY` / `S3_SECRET_KEY` in `docker-compose.prod.yml` |
| `S3_BUCKET_DOCUMENTS` / `S3_BUCKET_REPORTS` | `REQUIRED` | `media-document-service` | `vitlojas-documents`, `vitlojas-reports` |
| `S3_SIGNED_URL_TTL_SECONDS` | `OPTIONAL` | `media-document-service` | Default `300` (clamped `30..900`) |
| `RUSTFS_OBS_LOGGER_LEVEL` | `DEVELOPMENT ONLY` | `rustfs` (`dev-only` profile) | Disabled in production |

---

## 4. External Providers & Optional Integrations

| Variable | Classification | Scope | Production Requirement / Notes |
|---|---|---|---|
| `RAZORPAY_KEY_ID` / `_KEY_SECRET` / `_WEBHOOK_SECRET` | `REQUIRED` | `payment-ledger-service` | Live `rzp_live_*` key + secrets required |
| `BLACKSMS_API_KEY` / `_SENDER_ID` / `_BASE_URL` | `REQUIRED` | `identity-service`, `notification-realtime-service` | Live BlackSMS key, DLT sender `VITLJS`, `https://` URL |
| `AWS_SES_REGION` / `_ACCESS_KEY_ID` / `_SECRET_ACCESS_KEY` / `SES_FROM_EMAIL` | `OPTIONAL` *(Required only if `SES_ENABLED=true`)* | `notification-realtime-service` | Conditionally validated when `SES_ENABLED=true`; runtime skips email cleanly when disabled |
| `SES_ENABLED` | `OPTIONAL` | `notification-realtime-service` | `true` or `false` (default `false` in dev, `prod.yml`, and `.env.production.example`) |
| `FCM_ENABLED` | `OPTIONAL` | `identity-service`, `notification-realtime-service` | `true` or `false` (default `false`; gates Firebase Admin credential checks) |
| `FIREBASE_PROJECT_ID` / `_CLIENT_EMAIL` / `_PRIVATE_KEY` | `OPTIONAL` *(Required only if `FCM_ENABLED=true`)* | `identity-service`, `notification-realtime-service` | Conditionally validated when `FCM_ENABLED=true`; runtime skips FCM push cleanly when disabled |
| `EXPO_ACCESS_TOKEN` | `OPTIONAL` | `notification-realtime-service` | Optional Bearer token for Expo Push API |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | `OPTIONAL` | `compliance-support-service` | Empty falls back to deterministic chatbot; model `gemini-2.0-flash` |
| `ALERT_WEBHOOK_URL` | `OPTIONAL` | `infra/monitoring` | Slack/PagerDuty/Discord alert receiver |
| `MONGODB_URI` | `REQUIRED` *(Cutover Only)* | `infra/migrations` | Read-only MongoDB Atlas URI for T+2m delta ETL only |

---

## 5. Frontend, Admin & Mobile Build Variables

| Variable | Classification | Scope | Production Requirement / Notes |
|---|---|---|---|
| `VITE_API_BASE_URL` | `REQUIRED` | `frontend`, `admin` | `https://vitlojas.com/api/v1` (baked at Vite build time) |
| `VITE_FIREBASE_*` (7 vars) | `OPTIONAL` | `frontend` | Web Firebase social/analytics; safely `null` if omitted |
| `EXPO_PUBLIC_API_URL` | `REQUIRED` | `mobile` (Android/iOS) | `https://vitlojas.com/api/v1` (`https://` required in EAS prod build) |
| `REACT_NATIVE_PACKAGER_HOSTNAME`, `EXPO_PUBLIC_SERVER_IP`, `EXPO_PUBLIC_API_PORT`, `EXPO_PUBLIC_TUNNEL_URL`, `EXPO_NO_TELEMETRY` | `DEVELOPMENT ONLY` | `mobile` | Local Metro/LAN/tunnel debugging only |

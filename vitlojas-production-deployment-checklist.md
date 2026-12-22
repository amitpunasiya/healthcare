# VITLOJAS – PRODUCTION DEPLOYMENT & ENVIRONMENT CHECKLIST

**Date:** 2026-12-18  
**Compose Stack:** `docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml` (`COMPOSE_PROD_EXIT=0` verified against `.env.production.example`)

---

## 1. Required Production Environment Variables (Names Only — Never Commit Values)

- **Core Database & Broker Secrets (All 8 Services + Infra):**
  - `NODE_ENV=production`
  - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `IDENTITY_DB_PASSWORD`, `DIRECTORY_DB_PASSWORD`, `CATALOG_DB_PASSWORD`, `BOOKING_DB_PASSWORD`, `PAYMENT_DB_PASSWORD`, `MEDIA_DB_PASSWORD`, `NOTIFICATION_DB_PASSWORD`, `COMPLIANCE_DB_PASSWORD`
  - `REDIS_PASSWORD`
  - `RABBITMQ_DEFAULT_USER`, `RABBITMQ_DEFAULT_PASS`, `RABBITMQ_EXCHANGE`, `RABBITMQ_RETRY_EXCHANGE`, `RABBITMQ_DLX`
- **Gateway & Cross-Service Auth:**
  - `JWT_SECRET` (min 32+ chars, `openssl rand -hex 48`), `JWT_EXPIRES_IN=1d`
  - `INTERNAL_SERVICE_SECRET` (min 16+ chars, `openssl rand -hex 32`)
  - `CORS_ORIGIN` (`https://vitlojas.com,https://www.vitlojas.com,https://admin.vitlojas.com` — no `*`)
- **Edge, TLS & Admin Restriction:**
  - `TLS_CERTS_DIR`, `ADMIN_BIND_IP` (`127.0.0.1` or private VPN IP)
  - `VITE_API_BASE_URL=https://vitlojas.com/api/v1` (Web) / `/api/v1` (Admin)
  - `EXPO_PUBLIC_API_URL=https://vitlojas.com/api/v1` (Mobile)
- **Private AWS S3 Mumbai (`media-document-service`):**
  - `S3_REGION=ap-south-1`, `S3_ENDPOINT=https://s3.ap-south-1.amazonaws.com`, `S3_PUBLIC_ENDPOINT`, `S3_FORCE_PATH_STYLE=false`, `AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`, `S3_BUCKET_DOCUMENTS`, `S3_BUCKET_REPORTS`, `S3_SIGNED_URL_TTL_SECONDS=300`
- **Mandatory External Integrations:**
  - `BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID`, `BLACKSMS_BASE_URL=https://blacksms.in/api` (`identity` & `notification`)
  - `RAZORPAY_KEY_ID` (`rzp_live_*`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (`payment`)
  - `MONGODB_URI` (Read-only Atlas URI for T+2m final delta ETL only)
- **Optional / Deferrable Integrations:**
  - `SES_ENABLED` (`false` by default; `AWS_SES_REGION=ap-south-1`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `SES_FROM_EMAIL` required only when `SES_ENABLED=true`) (`notification`)
  - `FCM_ENABLED` (`false` by default; `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` required only when `FCM_ENABLED=true`), `EXPO_ACCESS_TOKEN` (`identity` & `notification`)
  - `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALERT_WEBHOOK_URL`

---

## 2. External Provisioning, DNS, TLS & Mobile Release Checklist

- [ ] **VPS / Cloud Host:** Provision Mumbai Linux host (4 vCPU, 16 GB RAM, 160+ GB NVMe SSD, Docker `24+`, Compose `v2+`).
- [ ] **Domain & DNS:** Configure `vitlojas.com`, `www.vitlojas.com`, and `admin.vitlojas.com` (`A`/`CNAME`) pointing to production Nginx load balancer/IP.
- [ ] **TLS Certificates & Admin Allowlist:** Issue CA TLS certs via `infra/nginx/setup-tls.sh` (`fullchain.pem`/`privkey.pem`); add corporate VPN static CIDR to `infra/nginx/admin-allowlist.conf` (`deny all;` preserved on `:8443`).
- [ ] **Env Validation:** Populate `.env` (`chmod 600`) and verify `node infra/scripts/validate-prod-env.mjs --env-file .env` exits `0`.
- [ ] **AWS S3 Mumbai Sync:** Provision private buckets via `infra/storage/init-buckets.mjs`, apply `infra/storage/aws-s3-mumbai-policy.json`, and sync the `43` DB-linked documents (`migrate:files -- --verify-db-linked`).
- [ ] **Native Mobile Releases:** Run `eas build --platform android --profile production` (Hermes `.aab`/`.apk`) and `eas build --platform ios --profile production` (Xcode `.ipa`) targeting `https://vitlojas.com/api/v1`.
- [ ] **Maintenance Window Execution:** Legacy `503` freeze → Atlas + PG backups → purge `q.audit.events` `43` staging test msgs → `migrate:etl -- --all --reset-checkpoint` → Phase E2 `GREATEST` sync → `reconcile` (`₹0.00`) → `docker compose ... up -d` → `healthcheck-monitor.mjs --full-stack` → DNS switch.

# VITLOJAS – PRODUCTION CUTOVER & MONGODB RETIREMENT RUNBOOK

**Date:** 2026-12-18  
**Target Stack:** PostgreSQL 16 (`8` Isolated `svc_*` DBs) + Prisma + Redis 7 + RabbitMQ 3.13 + AWS S3 Mumbai (`ap-south-1`) + `8` Microservices + API Gateway + TLS Nginx  
**Rollback Standby:** Legacy Express Backend + MongoDB Atlas (warm read-only standby)  
**Estimated Maintenance Window:** `5–10 Minutes` | **Emergency Rollback RTO:** `< 2 Minutes`

---

## 1. T-24h Pre-Cutover Preparation (Zero Downtime)
1. Copy `.env.production.example` to `.env` (`chmod 600 .env`) with `9` unique PostgreSQL passwords, `REDIS_PASSWORD`, `RABBITMQ_DEFAULT_PASS`, `JWT_SECRET`, `INTERNAL_SERVICE_SECRET`, `CORS_ORIGIN`, `AWS_S3_*`, `BLACKSMS_*`, `RAZORPAY_*`, `VITE_API_BASE_URL`, `EXPO_PUBLIC_API_URL`, and optional `SES_ENABLED`/`FCM_ENABLED` flags.
2. Validate environment without exposing secrets:
   `node infra/scripts/validate-prod-env.mjs --env-file .env` (must exit `0`).
3. Create private AWS S3 Mumbai (`ap-south-1`) buckets (`node infra/storage/init-buckets.mjs`, `aws-s3-mumbai-policy.json`) and sync the `43` DB-linked documents (`npm --prefix infra/migrations run migrate:files -- --verify-db-linked`).
4. Mount TLS certs at `${TLS_CERTS_DIR}` (`infra/nginx/setup-tls.sh`), restrict `infra/nginx/admin-allowlist.conf` (`deny all;`), verify `docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml config -q`, and complete EAS Android/iOS production builds.

---

## 2. T-0 Maintenance Freeze & Backups
1. Put Legacy Monolith into `HTTP 503` maintenance/read-only mode so **zero new writes** enter MongoDB Atlas.
2. Take a fresh MongoDB Atlas backup (`mongodump`) and a pre-cutover 8-DB PostgreSQL backup (`infra/postgres/backup-all.sh` or `backup-all.ps1`) with `8/8` SHA-256 checksums verified.

---

## 3. T+2m Final Delta ETL, Counter Sync & Reconciliation
1. Ensure the `8` domain microservices are stopped while `postgres`, `redis`, and `rabbitmq` remain healthy.
2. Purge the staging synthetic test messages in `q.audit.events` (`12` at Phase 8.19 baseline; `24` post-Phase 8.21 verification, `0` DLQs — cleanup reserved strictly for this **T+2m** production cutover step) and re-apply `infra/rabbitmq/definitions.json`.
3. Run final idempotent delta ETL (MongoDB Atlas **READ-ONLY**):
   `npm --prefix infra/migrations run migrate:etl -- --all --reset-checkpoint`
4. Run transactional Phase E2 counter sync (`GREATEST` upsert) in `db_identity` for `carepulse_id_LAB_EMPLOYEE` and verify `COUNT(*) = 6`.
5. Run mandatory 33-collection & financial parity gate:
   `npm --prefix infra/migrations run reconcile`
   - **HARD GATE:** Must return `[RECONCILIATION PASSED]`, `33/33 [MATCH]`, `6/6` counters, and **`₹0.00` variance**. Stop immediately on any mismatch.

---

## 4. T+5m Staged Service Startup & Smoke Tests
1. Boot production stack (`rustfs` disabled via `dev-only` profile):
   `docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml up -d`
2. Verify `/health` (`200`) across `identity`, `directory`, `catalog-pricing`, `media-document`, `booking-dispatch`, `payment-ledger`, `notification-realtime`, `compliance-support` (with `AuditEventConsumer` active), `api-gateway`, and `nginx`.
3. Run smoke tests:
   - `GET https://vitlojas.com/health` (`200`), `GET https://vitlojas.com/api/v1/services/categories` (`200`).
   - `POST https://vitlojas.com/api/v1/pricing/preview` (`₹350` charged vs. `₹351` FREE).
   - Port `80` → `301 https://`; external Admin access → `403` outside VPN allowlist.
   - `node infra/monitoring/healthcheck-monitor.mjs --full-stack` (exit `0`).

---

## 5. T+8m Traffic Switch & Emergency Rollback (`< 2m` RTO)
- **Traffic Switch:** Point DNS / Load Balancer to Nginx `443` HTTPS while retaining Legacy Monolith + MongoDB Atlas in **warm read-only standby**.
- **Rollback Triggers (Immediate `< 2m` Revert):** API `5xx > 2%`, Razorpay HMAC/payment mismatch, AWS S3 signed URL failures (`403`/`500`), or RabbitMQ `dlq.* > 0`.
- **Rollback Action:** Switch DNS/LB back to Legacy + MongoDB Atlas, lift `503`, stop Gateway + `8` microservices to halt PostgreSQL writes cleanly, and restore pre-cutover PG snapshot via `infra/postgres/restore-all.sh` if needed.

---

## 6. Post-Cutover 7-Day MongoDB Retirement Gate
MongoDB Atlas and Legacy Monolith may be retired **only after**:
1. `>= 7` consecutive days of stable PostgreSQL production operation (`dlq.* = 0`, `₹0.00` reconciliation).
2. `7` daily verified `pg_dump` backups with `8/8` SHA-256 parity stored offsite in AWS S3.
3. Final cold `mongodump` archived to encrypted S3 Glacier/cold storage.
4. **Explicit written user approval** before terminating MongoDB Atlas or removing `MONGODB_URI`.

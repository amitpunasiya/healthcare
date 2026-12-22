# VITLOJAS – PRODUCTION CUTOVER, DELTA ETL & ROLLBACK RUNBOOK

**Target Architecture:** PostgreSQL 16 (8 Isolated Databases) + Prisma + RabbitMQ 3.13 + Redis 7 + AWS S3 Mumbai (`ap-south-1`) + 8 Microservices + API Gateway + TLS Nginx  
**Legacy Fallback Retained:** MongoDB Atlas + Legacy Express Monolith (`standby read-only` for 48–72 hours post-cutover)  
**Estimated Maintenance Window:** `5–10 Minutes`  
**Rollback Time Objective:** `< 2 Minutes`

---

## PHASE 0 — T-24h PRE-CUTOVER PREPARATION (NO TRAFFIC IMPACT)

1. **Provision Production Environment File (`.env`, `chmod 600`):**
   - Copy `.env.production.example` to `.env` on the production host (never commit `.env`).
   - Fill distinct 24+ char passwords for `POSTGRES_PASSWORD`, all 8 `*_DB_PASSWORD`, `REDIS_PASSWORD`, `RABBITMQ_DEFAULT_PASS`.
   - Generate 64+ char secrets for `JWT_SECRET` and `INTERNAL_SERVICE_SECRET`.
   - Configure explicit `CORS_ORIGIN=https://vitlojas.com,https://www.vitlojas.com,https://admin.vitlojas.com`.
   - Configure live `BLACKSMS_*`, `AWS_SES_*`, `FIREBASE_*`, `RAZORPAY_*`, and AWS S3 Mumbai (`AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`).

2. **Provision AWS S3 Mumbai (`ap-south-1`) Private Buckets & Verify Files:**
   - Apply IAM policy & bucket policy (`BlockPublicAccess = true`, `SSEAlgorithm = AES256`, `Versioning = Enabled`, `ObjectOwnership = BucketOwnerEnforced`, Deny non-SSL) from `infra/storage/aws-s3-mumbai-policy.json`.
   - Initialize buckets via:
     ```bash
     S3_ENDPOINT=https://s3.ap-south-1.amazonaws.com S3_FORCE_PATH_STYLE=false node infra/storage/init-buckets.mjs
     ```
   - Sync existing `43` DB-linked documents from disk/RustFS to AWS S3 (`vitlojas-documents`) preserving metadata & SHA-256 without touching local originals or unmatched files.
   - Verify DB-linked S3 parity:
     ```bash
     npm --prefix infra/migrations run migrate:files -- --verify-db-linked
     ```

3. **TLS Certificates, Admin Allowlist & Production Client Builds:**
   - Mount valid TLS certs (`fullchain.pem`, `privkey.pem`) at `${TLS_CERTS_DIR}` for Nginx port `443` and `:8443`.
   - Verify `infra/nginx/admin-allowlist.conf` allows ONLY approved corporate VPN / bastion CIDRs and retains `deny all;`.
   - Ensure `ADMIN_BIND_IP` is set to loopback (`127.0.0.1`) or private VPN interface IP.
   - Build Web (`VITE_API_BASE_URL=https://vitlojas.com/api/v1`) and Admin (`VITE_API_BASE_URL=/api/v1`), and build Mobile Android/iOS via `eas build --profile production`.

4. **Compose Pre-Flight Validation:**
   ```bash
   docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml config -q
   ```

---

## PHASE 1 — MAINTENANCE WINDOW & DATA FREEZE (T-0)

1. Put Legacy Monolith into read-only maintenance mode (`HTTP 503 Maintenance` or upstream drain) so **zero new writes** enter MongoDB Atlas.
2. Verify active writes stopped cleanly on MongoDB Atlas and take a fresh MongoDB Atlas backup snapshot (`mongodump`).
3. Take a verified PostgreSQL snapshot before final delta ETL:
   ```powershell
   powershell -File infra/postgres/backup-all.ps1 -BackupRoot backups/postgres/pre-cutover
   ```
   Confirm `8/8` `.dump` SHA-256 checksums in `manifest.sha256`.

---

## PHASE 2 — FINAL DELTA MONGODB → POSTGRESQL ETL & PHASE E2 SYNC (T+2m)

1. **Ensure Domain Microservices Are Stopped** before ETL writes (keep Postgres, Redis, RabbitMQ running healthy).
2. **Purge Staging Synthetic Test Messages in `q.audit.events` (Reserved Strictly for This T+2m Step):** Staging `q.audit.events` contains `12` synthetic test messages from the Phase 8.19 baseline (`24` test messages post-Phase 8.21 verification, `0` DLQs). Purge only at this **T+2m** cutover step via RabbitMQ Management API and re-apply `infra/rabbitmq/definitions.json` policies.
3. **Run Idempotent Delta ETL (MongoDB Atlas READ-ONLY):**
   ```bash
   npm --prefix infra/migrations run migrate:etl -- --all --reset-checkpoint
   ```
   *(Imports Wave 1, Wave 2, and Wave 3 sequentially using deterministic UUIDv5 IDs & `ON CONFLICT` idempotency, preserving orphan settlement `payment_id = NULL` and quarantine rules for deleted-policy acceptances.)*
4. **Execute Transactional Phase E2 Counter Synchronization (`db_identity`):**
   ```sql
   BEGIN;
   INSERT INTO public.id_counters (key, seq, updated_at)
   SELECT 'carepulse_id_LAB_EMPLOYEE',
          COALESCE((SELECT seq FROM public.id_counters WHERE key = 'vitlojas_lab_employee_id'), 0),
          NOW()
   ON CONFLICT (key) DO UPDATE
   SET seq = GREATEST(public.id_counters.seq, EXCLUDED.seq),
       updated_at = NOW()
   RETURNING key, seq, updated_at;
   COMMIT;
   ```
   Verify `SELECT COUNT(*)::int FROM public.id_counters;` equals `6` and `carepulse_id_LAB_EMPLOYEE = vitlojas_lab_employee_id`.
5. **Run Mandatory 33-Collection & Financial Parity Gate (`₹0.00` variance required):**
   ```bash
   npm --prefix infra/migrations run reconcile
   ```
   - **STOP IMMEDIATELY** if exit code `!= 0`, any row count mismatch exists, or financial variance `!= ₹0.00`.

---

## PHASE 3 — STAGED PRODUCTION DEPLOYMENT SEQUENCE (T+5m)

Start services in dependency order using `docker-compose.prod.yml` (so `rustfs` & `storage-init` remain disabled via `dev-only` profile):
1. Verify core infra healthy: `postgres`, `redis`, `rabbitmq`, `rabbitmq-init`.
2. Start independent domain services & verify `/health` `200`:
   - `identity-service`, `directory-service`, `catalog-pricing-service`, `media-document-service`
3. Start dependent domain services & verify `/health` `200`:
   - `booking-dispatch-service`, `payment-ledger-service`, `notification-realtime-service`, `compliance-support-service` (with active `AuditEventConsumer` bound to `q.audit.events`)
4. Start edge services:
   - `api-gateway` -> `frontend` -> `admin` -> `nginx`
5. Run read-only smoke verification through Nginx HTTPS:
   - `GET https://vitlojas.com/health` (`200`, `redis=connected`)
   - `GET https://vitlojas.com/api/v1/services/categories` (`200`)
   - `POST https://vitlojas.com/api/v1/pricing/preview` (`₹350` -> visiting charge applied, `₹351` -> visiting charge `0`)
   - Verify HTTP port `80` returns `301 https://...` and public Admin check returns `403` outside VPN allowlist.
   - Run full monitor check:
     ```bash
     node infra/monitoring/healthcheck-monitor.mjs --full-stack
     ```

---

## PHASE 4 — TRAFFIC CUTOVER & HYPERCARE (T+8m)

1. Switch DNS / Load Balancer to Nginx (`443` HTTPS). Keep Admin `:8443` bound to VPN/bastion only.
2. Keep Legacy Express Monolith + MongoDB Atlas warm in **read-only standby** for `48–72 hours`.
3. Watch Prometheus / `healthcheck-monitor.mjs` continuously for `dlq.q.* > 0`, `5xx > 2%`, Razorpay webhook failures, or S3 signed URL errors.

---

## PHASE 5 — EMERGENCY ROLLBACK PROCEDURE (`< 2 MINUTES`)

**Immediate Trigger Conditions (Within 30 Minutes of Cutover):**
- API Gateway / microservice `5xx` rate `> 2%`
- Any Razorpay HMAC/payment capture or settlement mismatch
- AWS S3 signed URL failures (`403`/`500`) blocking documents or diagnostic reports
- Unrecoverable RabbitMQ DLQ growth (`dlq.* > 0`) or Outbox saturation

**Rollback Steps:**
1. Switch Load Balancer / DNS upstream immediately back to **Legacy Backend + MongoDB Atlas** and lift maintenance `503`.
2. Stop Gateway & microservices (`docker compose -f docker-compose.yml -f docker-compose.prod.yml stop nginx api-gateway identity-service directory-service catalog-pricing-service booking-dispatch-service payment-ledger-service media-document-service notification-realtime-service compliance-support-service`) to halt PostgreSQL writes cleanly while preserving forensic logs.
3. Verify Legacy `/api/v1/health` returns `HTTP 200` and customer/provider web & mobile flows operate normally.
4. If restoring PostgreSQL staging/prod back to the pre-cutover verified snapshot is required:
   ```powershell
   powershell -File infra/postgres/restore-all.ps1 -BackupDir backups/postgres/pre-cutover/<TIMESTAMP> -ConfirmFullRestore
   ```

# VITLOJAS – PHASE 8.17: UNIVERSAL PRODUCTION DEPLOYMENT READINESS REPORT

**Date:** 2026-12-21  
**Baseline:** Phase 8.3 Freeze + Phase 8.16 Dependency Audit (`41` advisories, `0 CRITICAL`, `0` Web/Admin runtime prod advisories)  
**Safety Compliance:** Zero hosting purchased, zero production deployment executed, zero prod/MongoDB writes, zero Docker volumes deleted, zero Git mutations.  
**Phase 8.13 Physical Android Device Testing:** Preserved **PAUSED** (**`5 PASS / 0 FAIL / 8 PENDING`**; `:8081` & `:5000` live).

---

## 1. Summary Counts (`PASS`, `FAIL`, `BLOCKED`, `PENDING`)

| Assessment Area | PASS | FAIL | BLOCKED *(External Prod)* | PENDING *(Device Manual)* | Evidence |
|---|---:|---:|---:|---:|---|
| **1. Provider-Independent Deployment Scripts & Linux Fixes** (`deploy-universal.sh`, `backup-all.sh`, `restore-all.sh`, `setup-tls.sh`, `01-init-databases.sh`) | **7** *(5 syntax/LF + help + config)* | **0** | 0 | 0 | `BASH_SYNTAX_EXIT=0`, `UNIVERSAL_CONFIG_EXIT=0`, portable paths + SHA-256 verification |
| **2. Production Security, Env Validator & Storage/Monitor Tests** (`validate-prod-env.test.mjs`, `healthcheck-monitor.test.mjs`, `init-buckets.test.mjs`) | **11** | **0** | 0 | 0 | `11/11` `node --test` assertions passed |
| **3. Staging Data, Queue & Continuity Verification** (`reconcile`, RMQ queues, Docker volumes, client API alignment, live `:8081`/`:5000`) | **5** | **0** | 0 | 0 | `33/33 [MATCH]`, `₹0.00` variance, `18/18` RMQ = `0`, `5/5` volumes intact |
| **4. Phase 8.13 Android Physical-Device Checklist** | **5** | **0** | 0 | **8** | Preserved paused as instructed |
| **5. External Provisioning & Cutover Gates** *(Hosting, DNS/TLS/VPN, S3, Live SMS/Razorpay, App Stores, T+2m Delta Cutover)* | 0 | 0 | **6** | 0 | Externally blocked until purchases/cutover window |

---

## 2. Production Audit & Infrastructure Portability Fixes Applied

Inspection of the Linux/host-agnostic production toolkit surfaced two Windows/portability bugs and one host-tooling gap — all resolved safely without altering application business logic:

1. **Fixed Hardcoded Windows Path in [backup-all.sh](file:///d:/Healthcare/infra/postgres/backup-all.sh):**
   - Previously defaulted `BACKUP_ROOT` to `"d:/Healthcare/backups/postgres"` and recorded full path prefixes in `manifest.sha256`.
   - Updated to resolve repo-relative `${REPO_ROOT}/backups/postgres` portably across Linux VPS/cloud hosts, safely read `POSTGRES_USER` from `.env` if unset, write portable relative `*.dump` lines into `manifest.sha256`, and self-verify `sha256sum -c manifest.sha256` on completion.
2. **Hardened Integrity Verification in [restore-all.sh](file:///d:/Healthcare/infra/postgres/restore-all.sh):**
   - Added automatic `sha256sum -c manifest.sha256` pre-verification (when present) and missing-dump guards prior to executing `pg_restore --clean`, preventing corrupted backup restoration while retaining `--confirm-full-restore` and `--single <src_db> <target_db>`.
3. **Created Provider-Independent [deploy-universal.sh](file:///d:/Healthcare/infra/scripts/deploy-universal.sh):**
   - Works identically on any Docker-capable Linux host (Ubuntu `22.04/24.04`, Debian `12`, Alma/Rocky Linux `9`, Amazon Linux `2023`) across any VPS, Cloud VPS, or Managed VM provider.
   - Commands:
     - `--config-check [env-file]` — non-destructive Compose `dev`/`prod` manifest check (verified **`exit 0`** against `.env.production.example`).
     - `--preflight` — checks `docker`, `docker compose`, `openssl`, runs `validate-prod-env.mjs`, verifies `deny all;` inside `admin-allowlist.conf`, inspects TLS cert validity (>7 days), and validates Compose manifest.
     - `--backup [target-dir]` — wraps `backup-all.sh`.
     - `--health` — probes internal container `/health` endpoints (`4001–4008`, `5000`, `nginx`) and RabbitMQ queue depth inside `vitlojas-internal` (solving host-vs-bridge port isolation noted during audit: in production, `infra/monitoring/healthcheck-monitor.mjs` only sees `127.0.0.1` ports if executed inside the `vitlojas-internal` Docker network or via SSH tunnel, whereas `deploy-universal.sh --health` probes every container directly via `docker exec`).
     - `--deploy --confirm-production` — guarded production build & startup (`rustfs` excluded via `dev-only` profile).

---

## 3. Production Environment Variable Checklist

All required keys are verified automatically (without printing secret values) by [validate-prod-env.mjs](file:///d:/Healthcare/infra/scripts/validate-prod-env.mjs) using [`.env.production.example`](file:///d:/Healthcare/.env.production.example):

- **Core Database & Brokers (`13` vars):** `NODE_ENV=production`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `IDENTITY_DB_PASSWORD`, `DIRECTORY_DB_PASSWORD`, `CATALOG_DB_PASSWORD`, `BOOKING_DB_PASSWORD`, `PAYMENT_DB_PASSWORD`, `MEDIA_DB_PASSWORD`, `NOTIFICATION_DB_PASSWORD`, `COMPLIANCE_DB_PASSWORD`, `REDIS_PASSWORD`, `RABBITMQ_DEFAULT_USER`, `RABBITMQ_DEFAULT_PASS` *(validator strictly blocks password reuse across the 9 PG accounts and rejects any dev/placeholder tokens)*.
- **Gateway Auth & Network Security (`5` vars):** `JWT_SECRET` (min `32+` chars), `INTERNAL_SERVICE_SECRET` (min `16+` chars), `CORS_ORIGIN` (`https://` origins only, no `*` or `localhost`), `TLS_CERTS_DIR`, `ADMIN_BIND_IP` (never `0.0.0.0` — use `127.0.0.1` or private WireGuard/Tailscale interface IP).
- **AWS S3 Mumbai Private Storage (`7` vars):** `S3_REGION=ap-south-1`, `S3_ENDPOINT=https://s3.ap-south-1.amazonaws.com`, `S3_PUBLIC_ENDPOINT=https://s3.ap-south-1.amazonaws.com`, `S3_FORCE_PATH_STYLE=false`, `AWS_S3_ACCESS_KEY_ID`, `AWS_S3_SECRET_ACCESS_KEY`, `S3_BUCKET_DOCUMENTS`, `S3_BUCKET_REPORTS`.
- **Mandatory External Integrations (`6` vars):** `RAZORPAY_KEY_ID` (`rzp_live_*`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID`, `BLACKSMS_BASE_URL`.
- **Client Build Targets (`2` vars):** `VITE_API_BASE_URL`, `EXPO_PUBLIC_API_URL`.
- **Optional Feature-Gated Integrations:** `SES_ENABLED` (`false` default; enables `AWS_SES_*` + `SES_FROM_EMAIL` checks when `true`), `FCM_ENABLED` (`false` default; enables `FIREBASE_*` PEM key checks when `true`), `EXPO_ACCESS_TOKEN`, `GEMINI_API_KEY`, `ALERT_WEBHOOK_URL`, `MONGODB_URI` (cutover window only).

---

## 4. Client & Multi-Portal Production API Configuration

| Client / Portal | Config Mechanism | Verified Production Value | Build Isolation & Notes |
|---|---|---|---|
| **Customer & Provider Website (`frontend/`)** *(incl. Clinic & Lab Owner / Employee Portals)* | `VITE_API_BASE_URL` build arg in [client.ts](file:///d:/Healthcare/frontend/src/api/client.ts) + [frontend/Dockerfile](file:///d:/Healthcare/frontend/Dockerfile) | `https://vitlojas.com/api/v1` *(falls back to `/api/v1` in PROD)* | Root + `frontend/.dockerignore` block local `.env` leakage during `docker build` |
| **Admin Command Center (`admin/`)** | `VITE_API_BASE_URL` in [adminClient.ts](file:///d:/Healthcare/admin/src/api/adminClient.ts) + [admin/.env.production.example](file:///d:/Healthcare/admin/.env.production.example) | `/api/v1` *(same-origin via `:8443`)* or `https://vitlojas.com/api/v1` | **Critical Audit Note:** `:8443` in `nginx.prod.conf` already proxies `/api/` to `api_gateway`; keeping `admin` on `/api/v1` works even over SSH tunnel (`https://127.0.0.1:8443`) without triggering CORS rejections; if built with `https://vitlojas.com/api/v1`, ensure the exact Admin URL origin (`https://admin.vitlojas.com:8443`) is listed in `CORS_ORIGIN` |
| **Android & iOS Mobile (`mobile/`)** | `EXPO_PUBLIC_API_URL` in [mobile/eas.json](file:///d:/Healthcare/mobile/eas.json) (`production` profile) & [mobile/src/api/client.ts](file:///d:/Healthcare/mobile/src/api/client.ts) | `https://vitlojas.com/api/v1` | Health check `/api/health` is handled cleanly by `gateway/src/app.ts`; Socket.IO connects via `https://vitlojas.com/socket.io/` |

---

## 5. Final MongoDB Delta ETL, Cutover, Rollback & Companion Reports

1. **Final T-0 / T+2m Cutover Gate:** Freeze Legacy API (`HTTP 503`) → run fresh `mongodump` + `bash infra/postgres/backup-all.sh` → confirm `18/18` RabbitMQ queues = `0` (`rabbitmq/definitions.json`) → execute read-only MongoDB delta load `npm --prefix infra/migrations run migrate:etl -- --all --reset-checkpoint` + Phase E2 `GREATEST` counter sync → enforce `npm --prefix infra/migrations run reconcile` (**must return `33/33 [MATCH]` and `₹0.00` variance**) → sync `43` DB-linked docs to S3 (`migrate:files -- --verify-db-linked`) → run `bash infra/scripts/deploy-universal.sh --deploy --confirm-production`.
2. **Rollback (`< 2m` RTO):** Keep Legacy + MongoDB Atlas in warm read-only standby; on any critical alert (`5xx > 2%`, `dlq.* > 0`, S3/payment failure), switch DNS/LB back to Legacy, stop Postgres microservice writers cleanly, and restore pre-cutover snapshot if needed via `bash infra/postgres/restore-all.sh <backup_dir> --confirm-full-restore`.
3. **MongoDB Retirement Gate:** Keep warm standby >= 7 stable production days (`dlq.* = 0`, `₹0.00` reconciliation, verified daily offsite S3 backups + encrypted `mongodump` cold archive) and obtain explicit written user approval before retiring MongoDB Atlas.
4. **Companion Deliverables:**
   - [vitlojas-hosting-provider-comparison.md](file:///d:/Healthcare/vitlojas-hosting-provider-comparison.md)
   - [vitlojas-production-deployment-architecture.md](file:///d:/Healthcare/vitlojas-production-deployment-architecture.md)

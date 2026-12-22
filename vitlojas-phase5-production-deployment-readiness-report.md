# VITLOJAS – PHASE 5: PRODUCTION DEPLOYMENT PREPARATION & CUTOVER READINESS REPORT

**Date:** 2026-12-18  
**Deployment Prep Scope:** 10-Point Production Deployment Verification (Host, Environment Validation, Secrets Guard, TLS Setup, Admin IP/VPN Allowlist, AWS S3 Mumbai Policy, Production Docker Compose, Database Backup/Restore, Health Monitoring/Alerting, Final Cutover Checklist)  
**Strict Restrictions Honored:** Zero MongoDB writes, zero PostgreSQL production writes, zero final delta ETL executed, zero traffic switches, zero legacy backend disruption, zero deleted backups or Docker volumes, and **zero secret values logged or committed**.  
**Overall Phase 5 Verdict:** **DEPLOYMENT INFRASTRUCTURE READY — HOLD LIVE CUTOVER (`7` EXTERNAL HOST/CREDENTIAL GATES BLOCKED UNTIL CUTOVER APPROVAL)**

---

## 1. Executive Summary & Exact PASS / FAIL / BLOCKED Tally

All deployment automation, configuration validators, TLS setup scripts, Admin VPN/IP allowlist controls, AWS S3 Mumbai policy validators, backup integrity/TOC verification, production Docker Compose hardening, and monitoring webhook alerts have been prepared and verified. Live production secrets, external cloud CA certificates, AWS S3 IAM bucket creation, production host Web/Admin/Mobile rebuilds, and maintenance-window execution remain **intentionally BLOCKED** awaiting explicit final cutover authorization.

| Scope Item | Total Checks | PASS | FAIL | BLOCKED *(External Prod/Host Ops)* | Verified Evidence / Finding |
|---|---:|---:|---:|---:|---|
| **1. Production Server & Host Readiness** | `4` | **`3`** | `0` | **`1`** | Node `v24.19.0`, Docker `29.10.1`, Compose `v5.8.1`, `openssl.exe`, `D:` `~12.33 GiB` / `C:` `~3.05 GiB` free; `4/4` staging infra containers `healthy`; **Blocked:** `certbot`, `aws` CLI, `mongodump` absent locally + `frontend`/`admin` & patched service images must be built on target prod host (`D:`/`C:` disk headroom tight for multi-image rebuilds without cloud host) |
| **2. Secure Production Env Config** | `3` | **`2`** | `0` | **`1`** | Sanitized [`.env.production.example`](file:///d:/Healthcare/.env.production.example), `frontend/.env.production.example`, `admin/.env.production.example`, `mobile/.env.production.example` present; `.gitignore` blocks `.env.*`; **Blocked:** live production `d:\Healthcare\.env` (`MISSING` by design until cutover) |
| **3. Environment Variable Validator (`41` Rules)** | `3` | **`3`** | `0` | `0` | Created zero-secret [validate-prod-env.mjs](file:///d:/Healthcare/infra/scripts/validate-prod-env.mjs) & [validate-prod-env.test.mjs](file:///d:/Healthcare/infra/scripts/validate-prod-env.test.mjs) (`2/2` tests **PASS**); template check accurately flagged all `24` placeholder fields (`TEMPLATE_EXIT=1`) without printing any secret value |
| **4. SSL/TLS Certificate Installation Prep** | `3` | **`2`** | `0` | **`1`** | Created [setup-tls.ps1](file:///d:/Healthcare/infra/nginx/setup-tls.ps1) & [setup-tls.sh](file:///d:/Healthcare/infra/nginx/setup-tls.sh) (x509 expiry >= 30d + pubkey modulus check + `chmod 600` / Certbot webroot); ephemeral TLS Nginx test **PASS** (`HTTP_REDIRECT=301`, `HTTPS_HEALTH=200`); **Blocked:** live CA `fullchain.pem`/`privkey.pem` certs |
| **5. Admin VPN/IP Allowlist Verification** | `3` | **`3`** | `0` | `0` | [docker-compose.prod.yml](file:///d:/Healthcare/docker-compose.prod.yml) binds `${ADMIN_BIND_IP:-127.0.0.1}:8443:8443`; live Nginx TLS container test proved local allowed request passes (`ADMIN_ALLOW_LOCAL=301` upstream forward) while non-allowlisted client receives **`HTTP 403` (`ADMIN_NON_ALLOWLIST_BLOCKED=403`)** |
| **6. AWS S3 Mumbai IAM & Private Buckets** | `3` | **`2`** | `0` | **`1`** | Created [validate-aws-s3.mjs](file:///d:/Healthcare/infra/storage/validate-aws-s3.mjs): [aws-s3-mumbai-policy.json](file:///d:/Healthcare/infra/storage/aws-s3-mumbai-policy.json) verified (`policySpecValid: true`, `BlockPublicAccess`, `AES256`, `BucketOwnerEnforced`, `aws:SecureTransport=false` Deny, bucket-scoped IAM); `43/43` DB-linked dry-run & `5/5` storage tests PASS; **Blocked:** live `AWS_S3_*` IAM keys not yet provisioned (`POLICY_VALID_LIVE_CREDS_BLOCKED`) |
| **7. Production Docker Compose Verification** | `4` | **`3`** | `0` | **`1`** | Added `nginx` `:80/nginx-health` prod healthcheck override in [docker-compose.prod.yml](file:///d:/Healthcare/docker-compose.prod.yml); `COMPOSE_PROD_REVALIDATED_OK` (`config --format json` confirmed `0` public DB/Redis/RabbitMQ/RustFS ports, `rustfs`/`storage-init` under `dev-only`, `vitlojas-internal` isolated); **Blocked:** production `docker compose build` & `up -d` held until cutover |
| **8. Production Backup & Restore Procedures** | `3` | **`3`** | `0` | `0` | Inspected `backup-all.ps1/.sh`, `restore-all.ps1/.sh`, `test-backup-restore.ps1`; verified **`24/24`** SHA-256 checksums across `pre-etl`, `pre-phase-e2`, and `post-phase-e2-verified` + read-only `pg_restore --list` TOC check across all `8` `.dump` archives (**`71`** `TABLE DATA` entries verified restorable) |
| **9. Health Monitoring & Failure Alerting** | `3` | **`3`** | `0` | `0` | Verified live [healthcheck-monitor.mjs](file:///d:/Healthcare/infra/monitoring/healthcheck-monitor.mjs) (`postgres: healthy, redis: healthy, storage: healthy, rabbitmq: { dlqMessages: 0, unconsumedAuditLag: 0, queues: 18 }, alerts: []`) + [healthcheck-monitor.test.mjs](file:///d:/Healthcare/infra/monitoring/healthcheck-monitor.test.mjs) (`2/2` webhook `CRITICAL` alert dispatch tests **PASS**) |
| **10. Final Cutover Checklist** | `2` | **`1`** | `0` | **`1`** | Checklist finalized in Section 4 (`VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md` ready); **Blocked:** human sign-off for freeze-window execution |
| **TOTAL** | **`31`** | **`25`** | **`0`** | **`6` *(+1 host image build item)*** | **0 Failures; 25 Verified Staging/Tooling Controls Ready; Live Ops Gates Held cleanly** |

---

## 2. Detailed Inspection Findings (Non-Secret)

### 2.1 Host, Images & Existing `.env` Presence Audit
- **Hardware / Disk / CLI Tools:** Node.js `v24.19.0`, Docker `29.10.1`, Docker Compose `v5.8.1`, OpenSSL `openssl.exe`; `C:` free `~3.05 GiB` (`3,280,351,232` bytes), `D:` free `~12.33 GiB` (`13,237,456,896` bytes). `certbot`, `aws` CLI, and `mongodump` are not installed on the local Windows workstation (production Linux host or Atlas snapshot + AWS CLI should supply `certbot`/`mongodump`/`aws` at cutover; alternatively add >= 25 GB free disk before full container rebuilds if deploying locally).
- **Environment Presence Audit (Zero Values Exposed):**
  - `d:/Healthcare/.env`: `MISSING` (expected until prod provisioning).
  - `d:/Healthcare/backend/.env`: has `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `RAZORPAY_KEY_ID` (monolith only; lacks `AWS_S3_*`, `BLACKSMS_*`, `AWS_SES_*`, `FIREBASE_*`).
  - `d:/Healthcare/frontend/.env`: `VITE_API_BASE_URL` set for dev (`admin/.env` and `mobile/.env` absent; `mobile/.env.local` targets LAN dev IP).
- **Container Images & Port Exposure:**
  - Infra containers (`vitlojas-postgres`, `vitlojas-rabbitmq`, `vitlojas-rustfs`, `vitlojas-redis`) are `Up 31 hours (healthy)` bound exclusively to `127.0.0.1` with all `5` named volumes preserved.
  - `docker compose --env-file .env.production.example -f docker-compose.yml -f docker-compose.prod.yml config --format json` confirmed **zero public ports** on PostgreSQL, Redis, RabbitMQ, or RustFS (`rustfs` + `storage-init` disabled via `dev-only` profile), `nginx` exposing only `80:80`, `443:443`, and `127.0.0.1:8443:8443`, and updated `nginx` healthcheck probing `http://127.0.0.1/nginx-health`.
  - Pre-existing built images (`healthcare-api-gateway:latest` + `8` `healthcare-*-service:latest`) require `docker compose -f docker-compose.yml -f docker-compose.prod.yml build` (along with new `frontend` and `admin` images) during T-24h prep so Phase 4.1 code hardening is baked into running containers.

### 2.2 Live Nginx TLS, Admin Allowlist, Backup TOC & Monitoring Alert Evidence
- **Live Nginx TLS & Admin Allowlist (`nginx:alpine` ephemeral `--rm` verification):**
  - `HTTP_HEALTH=200` (`http://127.0.0.1/nginx-health`)
  - `HTTP_REDIRECT=301` (`http://127.0.0.1/` redirects cleanly to HTTPS)
  - `HTTPS_HEALTH=200` (`https://127.0.0.1/nginx-health` over TLSv1.2/TLSv1.3 HTTP/2)
  - `ADMIN_ALLOW_LOCAL=301` (allowlisted client permitted past `admin-allowlist.conf`)
  - `ADMIN_NON_ALLOWLIST_BLOCKED=403` (`access forbidden by rule` returned over `:8443` TLS for non-allowlisted clients)
- **PostgreSQL Backup Archive Checksums & `pg_restore --list` Read-Only TOC Audit:**
  - Verified **`24 / 24`** `.dump` SHA-256 checksums across `pre-etl\20261217-181908`, `pre-phase-e2\20261217-223803`, and `post-phase-e2-verified\20261217-225202`.
  - Ran read-only `pg_restore --list` across all `8` `.dump` files in `post-phase-e2-verified\20261217-225202`: verified **`71`** restorable `TABLE DATA` entries (`db_booking=11`, `db_catalog=11`, `db_compliance=8`, `db_directory=16`, `db_identity=6`, `db_media=5`, `db_notification=7`, `db_payment=7` — covering all `63` domain tables + `8` `_prisma_migrations` tables) with zero database writes.
- **Health Monitoring & Alert Webhook Tests:**
  - [healthcheck-monitor.test.mjs](file:///d:/Healthcare/infra/monitoring/healthcheck-monitor.test.mjs) (`2/2 PASS`): confirmed `CRITICAL` JSON alert webhook dispatch to live HTTP receiver and safe no-op when `ALERT_WEBHOOK_URL` is unset.

---

## 3. Files Created / Modified in Phase 5

| File | Purpose |
|---|---|
| [infra/scripts/validate-prod-env.mjs](file:///d:/Healthcare/infra/scripts/validate-prod-env.mjs) | Zero-secret 41-rule production `.env` pre-flight validator (checks uniqueness, key length, HTTPS URLs, `rzp_live_`, no placeholders, no `0.0.0.0` admin bind) |
| [infra/scripts/validate-prod-env.test.mjs](file:///d:/Healthcare/infra/scripts/validate-prod-env.test.mjs) | Unit tests verifying pass/rejection rules and non-exposure of secrets (`2/2 PASS`) |
| [infra/nginx/setup-tls.ps1](file:///d:/Healthcare/infra/nginx/setup-tls.ps1) & [setup-tls.sh](file:///d:/Healthcare/infra/nginx/setup-tls.sh) | Production TLS certificate provisioning (Let's Encrypt / CA verification, >= 30-day expiry check, public-key match check) |
| [infra/storage/validate-aws-s3.mjs](file:///d:/Healthcare/infra/storage/validate-aws-s3.mjs) | Validates `aws-s3-mumbai-policy.json` least-privilege IAM & `ap-south-1` private/AES256 bucket controls |
| [infra/monitoring/healthcheck-monitor.test.mjs](file:///d:/Healthcare/infra/monitoring/healthcheck-monitor.test.mjs) | Automated webhook alert dispatch & quiet-pass tests (`2/2 PASS`) |
| [docker-compose.prod.yml](file:///d:/Healthcare/docker-compose.prod.yml) | Added `nginx` `:80/nginx-health` prod healthcheck override (`COMPOSE_PROD_REVALIDATED_OK`) |

---

## 4. Final Production Cutover Sign-Off Checklist (Requires Explicit Approval)

### Pre-Freeze Preparation (T-24h)
- [x] Architecture, Prisma schemas (`8/8`), migration foundation (`96/96`), security guards, Nginx TLS + Admin allowlist, S3 dry-run (`43/43`), RabbitMQ audit consumer/DLQ, backup TOCs (`24/24` checksums + `71` tables), and alerting scripts verified.
- [ ] **Gate 1 (Prod Secrets):** Populate production `.env` (`chmod 600`) from `.env.production.example` and verify exit `0` via `node infra/scripts/validate-prod-env.mjs --env-file .env`.
- [ ] **Gate 2 (TLS & Admin VPN):** Provision domain CA `fullchain.pem` / `privkey.pem`, verify via `infra/nginx/setup-tls.sh` (or `.ps1`), and confirm corporate VPN static CIDRs in `infra/nginx/admin-allowlist.conf`.
- [ ] **Gate 3 (AWS S3 Mumbai):** Provision live IAM credentials in `ap-south-1`, run `init-buckets.mjs` against `https://s3.ap-south-1.amazonaws.com`, upload `43` DB-linked documents, and verify checksums (`node infra/storage/validate-aws-s3.mjs` + `migrate:files -- --verify-db-linked`).
- [ ] **Gate 4 (Image Builds & Client Releases):** Rebuild production Docker images (`docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml build`) and publish Mobile EAS `production` builds targeting `https://vitlojas.com/api/v1`.

### Maintenance Window Execution (`~5–10m`, Blocked Until Separate Approval)
- [ ] **Gate 5 (Data Freeze & Backups):** Put Legacy Express Monolith into `503` maintenance -> capture fresh MongoDB Atlas backup + `backup-all.ps1/.sh` PostgreSQL snapshot.
- [ ] **Gate 6 (Final Delta ETL, Phase E2 & Parity Gate):** Run `migrate:etl -- --all --reset-checkpoint` -> run Phase E2 `GREATEST` counter sync -> run `npm --prefix infra/migrations run reconcile` (**MUST pass `₹0.00` variance**).
- [ ] **Gate 7 (Staged Boot & Cutover):** Boot `docker compose --env-file .env -f docker-compose.yml -f docker-compose.prod.yml up -d` -> confirm `node infra/monitoring/healthcheck-monitor.mjs --full-stack` exits `0` -> run HTTPS read/pricing smoke tests -> cut DNS/LB traffic while keeping Legacy + MongoDB Atlas in read-only standby for 48–72 hours (`<2m` rollback ready).

**STOPPING FOR EXPLICIT CUTOVER APPROVAL:** Phase 5 Production Deployment Preparation is complete. No production database writes, final delta ETL, live credential activation, Docker volume changes, or traffic switches were executed.

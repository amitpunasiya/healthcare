# VITLOJAS – PHASE 8.6: PRODUCTION INFRASTRUCTURE & DEPLOYMENT BLUEPRINT

**Date:** 2026-12-18  
**Repository Baseline:** `main @ 3659be7cec6164044bb9075c6a5703530fac6d69` ([vitlojas-release-manifest.md](file:///d:/Healthcare/vitlojas-release-manifest.md))  
**Mode:** Strictly Analysis & Documentation Only (Zero purchases, zero deployments, zero DB/MongoDB/Git changes)

---

## 1. VPS / Cloud Compute Requirements (Mumbai / India Region)

Analyzing `docker-compose.prod.yml` (`8` microservices capped at `512M / 0.75 CPU` each + `rabbitmq` `512M / 0.75 CPU` + `postgres:16-alpine` + `redis:7-alpine` + `api-gateway` + `frontend` + `admin` + `nginx`, totaling `14` active production containers excluding `dev-only` RustFS):

| Tier | CPU | RAM | NVMe SSD | Bandwidth | Target Workload |
|---|---:|---:|---:|---:|---|
| **Minimum Launch** | `4 vCPU` | `8 GB` *(with 2 GB swap)* | `80 GB` | `4 TB / mo` | Single-node launch (`~4.5–5.5 GB` steady container usage; tight headroom during concurrent Docker rebuilds) |
| **Recommended Launch** | **`4–6 vCPU`** | **`16 GB`** | **`160 GB`** | **`5–10 TB / mo`** | Comfortable `14`-container isolation, PostgreSQL shared buffers (`2–4 GB`), build headroom, & 30-day local backup retention |
| **Future Scaling** | `8+ vCPU` | `32 GB` | `320+ GB` *(or Managed RDS/ElastiCache)* | `10+ TB / mo` | Split stateful PG/Redis/RabbitMQ onto dedicated Managed/HA nodes + horizontally scale `api-gateway` & stateless microservices |

- **Region Requirement:** **Mumbai (`ap-south-1` / India West)** or **Bangalore** for `< 30ms` domestic latency to patients, providers, Razorpay, BlackSMS, and AWS S3 Mumbai (`ap-south-1`).
- **Backup & Disaster Recovery:** Daily automated `infra/postgres/backup-all.sh` + SHA-256 `manifest.sha256` synced off-host to encrypted AWS S3 Mumbai backup bucket (`RPO <= 24h` + WAL archiving optional; `RTO ~15s` per isolated restore drill).

---

## 2. Domain, DNS, TLS & Firewall Requirements

- **Domains:** Primary `vitlojas.com`, `www.vitlojas.com`, and restricted `admin.vitlojas.com` (or port `:8443` behind VPN).
- **DNS Records:** `A` (and optional `AAAA`) records for `@`, `www`, and `admin` pointing to the Mumbai VPS / Load Balancer public IP (`TTL 300s` prior to cutover).
- **HTTPS / TLS Certificates:** Let's Encrypt Certbot (`infra/nginx/setup-tls.sh`) or commercial CA mounted at `${TLS_CERTS_DIR}` (`fullchain.pem`, `privkey.pem`, >= 30d validity, auto-renew). Port `80` serves `/.well-known/acme-challenge/` + `301 https://$host$request_uri`.
- **Firewall & Public vs Private Services:**
  - **Public Ports:** `80/tcp` (ACME/redirect), `443/tcp` (Nginx HTTPS -> `frontend`, `/api/*`, `/socket.io/*`).
  - **VPN / Bastion Restricted:** `8443/tcp` (`${ADMIN_BIND_IP:-127.0.0.1}:8443` -> `admin` via `infra/nginx/admin-allowlist.conf` returning `403` outside allowed CIDRs), `22/tcp` (SSH key-only from bastion IP).
  - **Strictly Private (`vitlojas-internal` Docker network, zero public ports):** PostgreSQL (`5432`), Redis (`6379`), RabbitMQ (`5672` / `15672`), and all `8` microservices (`4001–4008`) + `api-gateway` (`5000`).

---

## 3. Database, Persistence & AWS S3 Mumbai Storage

- **PostgreSQL 16 (`vitlojas-postgres`):** Persistent Docker volume for `8` isolated `svc_*` DBs (`64` tables). Allocate >= `20 GB` DB data + `30 GB` rolling local `pg_dump` retention (offsite copy in S3).
- **Redis 7 (`noeviction`) & RabbitMQ 3.13:** Persistent volumes for OTP TTLs, JWT `tokenVersion` revocation, BullMQ notification queues, `vitlojas.events` / `vitlojas.retry` / `vitlojas.dlx` (`7d` audit TTL, `30d` DLQ TTL).
- **AWS S3 Mumbai (`ap-south-1`):**
  - Two private buckets: `vitlojas-documents` & `vitlojas-reports` (`BlockPublicAccess = true`, `SSEAlgorithm = AES256`, `Versioning = Enabled`, `BucketOwnerEnforced`, SSL-only policy per `infra/storage/aws-s3-mumbai-policy.json`).
  - **Initial Storage Measured:** Total `backend/uploads/documents` on disk is **`9.62 MB`** (`59` files including `.htaccess`/`.gitkeep`, of which **`43`** DB-linked documents upload to S3; `< 10 MB` initial footprint; `50–100 GB` initial S3 budget covers multi-year KYC + PDF growth).
  - Signed URLs issued exclusively after RBAC + ownership checks (`S3_SIGNED_URL_TTL_SECONDS=300`) and logged in `db_media.media_access_audit_logs`.

---

## 4. Cutover, Rollback & 7-Day MongoDB Retirement Requirements

1. **T-24h:** Provision `.env` (`validate-prod-env.mjs` exit `0`), S3 buckets + `43`-doc sync (`migrate:files -- --verify-db-linked`), TLS certs, and EAS Android/iOS production builds.
2. **T-0 Freeze & Backups:** Legacy `503` maintenance freeze → fresh `mongodump` + `backup-all.sh` PG snapshot.
3. **T+2m Delta ETL & Sync:** Purge `q.audit.events` `43` staging test msgs → `migrate:etl -- --all --reset-checkpoint` → Phase E2 `GREATEST` counter sync → `npm --prefix infra/migrations run reconcile` (**`₹0.00` variance mandatory**).
4. **T+5m Boot & T+8m Traffic Switch:** Start `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`, confirm `healthcheck-monitor.mjs --full-stack` exits `0`, switch DNS/LB while keeping Legacy + MongoDB Atlas warm in **read-only standby**.
5. **Emergency Rollback (`< 2m` RTO):** Trigger on `5xx > 2%`, payment/webhook mismatch, S3 `403/500`, or `dlq.* > 0` → revert LB/DNS to Legacy Monolith + stop PG containers cleanly.
6. **7-Day MongoDB Retirement Gate:** Require >= 7 consecutive days of stable PG operation, `dlq.* = 0`, daily `pg_dump` checksum verification, cold `mongodump` S3 Glacier archive, and explicit written user approval.

- **Companion Deliverables:**
  - [vitlojas-production-purchase-checklist.md](file:///d:/Healthcare/vitlojas-production-purchase-checklist.md)
  - [vitlojas-production-cost-estimate.md](file:///d:/Healthcare/vitlojas-production-cost-estimate.md)
  - [vitlojas-production-network-architecture.md](file:///d:/Healthcare/vitlojas-production-network-architecture.md)

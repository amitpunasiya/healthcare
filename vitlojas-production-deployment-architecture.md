# VITLOJAS – UNIVERSAL PRODUCTION DEPLOYMENT ARCHITECTURE & SERVER SIZING

**Date:** 2026-12-21  
**Orchestration:** `docker-compose.yml` + `docker-compose.prod.yml` (`deploy-universal.sh`)  
**Zero Cloud Lock-In:** Runs on any Linux host supporting Docker Engine `24+` & Compose `v2+`.

---

## 1. Audited Production Topology (`14` Active Containers, `0` Public Internal Ports)

```mermaid
flowchart TB
    Clients["Customer Web / Provider & Lab Portals / Mobile App (HTTPS :443)"] --> Nginx["Nginx Edge Proxy (:80->301, :443 TLS1.2/1.3, :8443 Allowlist)"]
    AdminOp["Admin via WireGuard/VPN Static CIDR"] -->|":8443 (admin-allowlist.conf + deny all)"| Nginx

    subgraph EdgeNet["Docker Network: vitlojas-edge"]
        Nginx --> Frontend["frontend (Nginx SPA)"]
        Nginx --> Admin["admin (Nginx SPA)"]
        Nginx -->|"/api/* & /socket.io/*"| Gateway["api-gateway (:5000, JWT/RBAC/RateLimit)"]
    end

    subgraph InternalNet["Docker Network: vitlojas-internal (internal: true — Zero Host Ports)"]
        Gateway --> Id["identity-service (:4001)"]
        Gateway --> Dir["directory-service (:4002)"]
        Gateway --> Cat["catalog-pricing-service (:4003)"]
        Gateway --> Book["booking-dispatch-service (:4004)"]
        Gateway --> Pay["payment-ledger-service (:4005)"]
        Gateway --> Media["media-document-service (:4006)"]
        Gateway --> Notif["notification-realtime-service (:4007)"]
        Gateway --> Comp["compliance-support-service (:4008)"]

        Id & Dir & Cat & Book & Pay & Media & Notif & Comp --> PG["postgres:16-alpine (8 Isolated svc_* DBs, ~73.5 MB Baseline)"]
        Gateway & Id & Dir & Cat & Book & Pay & Notif & Comp --> Redis["redis:7-alpine (AOF + noeviction + auth)"]
        Id & Dir & Cat & Book & Pay & Media & Notif & Comp <--> RMQ["rabbitmq:3.13-management (vitlojas.events/retry/dlx)"]
    end

    Media -->|"AWS SDK v3 HTTPS Signed URLs"| S3["AWS S3 Mumbai (ap-south-1): documents & reports"]
    Id & Notif -->|"HTTPS"| BlackSMS["BlackSMS DLT OTP & Alerts"]
    Pay <-->|"HTTPS HMAC-SHA256"| Razorpay["Razorpay Live Payments"]
```

*(Note: `rustfs` and `storage-init` are tagged `profiles: ["dev-only"]` in `docker-compose.prod.yml` and are NOT started in production.)*

---

## 2. Resource Sizing Calculations (Measured Live Telemetry + Compose Caps)

### 2.1 Measured Baseline & Declared `docker-compose.prod.yml` Limits
- **Measured Stateful Baseline (Docker `stats` + `pg_database_size`):**
  - `postgres:16-alpine`: **`161.4 MiB`** RAM across all `8` isolated databases (`db_directory` `9.99 MB`, `db_booking` `9.55 MB`, `db_catalog` `9.32 MB`, `db_compliance` `9.15 MB`, `db_payment` `9.12 MB`, `db_notification` `8.92 MB`, `db_identity` `8.83 MB`, `db_media` `8.65 MB` → **`~73.5 MB` combined dataset**).
  - `rabbitmq:3.13`: **`93.2 MiB`** RAM (`512M` / `0.75 CPU` limit).
  - `redis:7-alpine`: **`15.0 MiB`** RAM (`noeviction` + AOF).
- **Application Services (`docker-compose.prod.yml` `deploy.resources.limits`):**
  - `booking-dispatch-service`: `768M RAM / 1.0 vCPU` burst cap (~`120–180 MB` steady RSS).
  - `7` other microservices (`identity`, `directory`, `catalog-pricing`, `payment-ledger`, `media-document`, `notification-realtime`, `compliance-support`): `512M RAM / 0.75 vCPU` each (`3,584M / 5.25 vCPU` combined burst cap; ~`110–160 MB` each steady).
  - `api-gateway`: `512M RAM / 1.0 vCPU` cap.
  - `nginx` + `frontend` + `admin`: `< 150 MB` combined steady RSS.
  - **Combined Steady Workload RAM:** `~1.8–2.4 GB` app/proxy + `~0.5–2.0 GB` PostgreSQL + `~0.5 GB` RabbitMQ/Redis + `~1.0 GB` Linux OS = **`~3.8–5.9 GB` steady runtime** (plus `~2–3 GB` temporary headroom during multi-service Docker image builds).

### 2.2 Server Tiers

| Server Tier | vCPU | RAM | Storage (NVMe SSD) | Monthly Transfer | Production Verdict |
|---|---:|---:|---:|---:|---|
| **Minimum Launch** | `4 vCPU` | `8 GB` *(+ 2 GB Linux swap)* | `80 GB` | `4 TB` | Viable for launch; build containers sequentially if RAM tight |
| **Recommended Launch** | **`4–6 vCPU`** | **`16 GB`** | **`160 GB NVMe`** | **`5+ TB`** | **Recommended:** Comfortable concurrent builds, `2–4 GB` PG cache, 30d dump retention (`20 GB` DB + `30 GB` backups + `30 GB` Docker layers + headroom) |
| **Horizontal Scale Target** | `8+ vCPU` *(App tier)* + Managed DB | `32+ GB` | `320+ GB` + Multi-AZ RDS | `10+ TB` | Decouple `db_*` to Managed PostgreSQL 16 & Redis, scale stateless Gateway/microservices behind Cloud LB |

---

## 3. Provider-Independent Setup, Firewall, TLS, DNS & Operations Sequence

### 3.1 Host Firewall & Network Rules (Any Linux Provider)
1. **Host OS (`ufw` / Cloud Security Group):**
   - Allow `22/tcp` *(SSH key-only, restricted to operator/bastion IP)*.
   - Allow `80/tcp` *(ACME HTTP-01 + permanent `301 https://` redirect)*.
   - Allow `443/tcp` *(Public Customer/Provider Web, `/api/*`, `/socket.io/*`)*.
   - Restrict `8443/tcp` *(Admin Command Center)* strictly via VPN / WireGuard interface (`ADMIN_BIND_IP=127.0.0.1` or private VPN IP) AND static CIDR entries in [admin-allowlist.conf](file:///d:/Healthcare/infra/nginx/admin-allowlist.conf) keeping `deny all;`.
   - **Block all direct access** to `5432`, `6379`, `5672`, `15672`, `5000`, `4001–4008`.
2. **DNS Records (`TTL 300s` before cutover):**
   - `A` `@` (`vitlojas.com`) → Public Server/LB IPv4
   - `A` `www` (`www.vitlojas.com`) → Public Server/LB IPv4
   - `A` `admin` (`admin.vitlojas.com`) → VPN/Allowlisted endpoint (or internal VPN DNS)

### 3.2 Deployment & Verification Workflow (Using [deploy-universal.sh](file:///d:/Healthcare/infra/scripts/deploy-universal.sh))
```bash
# 1. Provision host environment & TLS certificates
cp .env.production.example .env && chmod 600 .env
# Populate secrets & add VPN CIDR to infra/nginx/admin-allowlist.conf
sudo bash infra/nginx/setup-tls.sh vitlojas.com ops@vitlojas.com

# 2. Run mandatory non-destructive preflight (validates .env, TLS, allowlist & Compose prod manifest)
bash infra/scripts/deploy-universal.sh --preflight

# 3. Capture fresh pre-cutover backup & run MongoDB -> PostgreSQL final delta ETL (read-only Atlas)
bash infra/scripts/deploy-universal.sh --backup
npm --prefix infra/migrations run migrate:etl -- --all --reset-checkpoint
npm --prefix infra/migrations run reconcile   # MUST report 33/33 [MATCH] and ₹0.00 variance

# 4. Build & boot production stack + verify internal container & queue health
bash infra/scripts/deploy-universal.sh --deploy --confirm-production
bash infra/scripts/deploy-universal.sh --health
```

### 3.3 Backup, Restore & Disaster Recovery Summary
- **Automated Daily Backup (`cron`):** Run `bash /opt/vitlojas/infra/postgres/backup-all.sh` daily, sync timestamped dumps + `manifest.sha256` to a private encrypted AWS S3 Mumbai backup bucket, retain `14–30` days locally.
- **Non-Destructive Restore Drill:** Test single-DB recovery into an isolated temporary DB via `bash infra/postgres/restore-all.sh <backup_dir> --single db_identity db_identity_drill`.
- **Full Verified Restore:** `restore-all.sh` verifies `sha256sum -c manifest.sha256` automatically before running `pg_restore --clean` when invoked with `--confirm-full-restore`.

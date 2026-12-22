# VITLOJAS – PRODUCTION NETWORK & DEPLOYMENT ARCHITECTURE

**Date:** 2026-12-18  
**Compose Reference:** `docker-compose.yml` + `docker-compose.prod.yml`

---

## 1. Production Architecture Diagram

```mermaid
flowchart TB
    Internet["Patients / Providers / Labs / Mobile (HTTPS 443)"] --> Nginx["Nginx TLS Reverse Proxy (:80->301, :443, :8443 VPN-Only)"]
    VPN["Admin Bastion / Corporate VPN (Allowlist CIDR)"] --> Nginx

    subgraph InternalNet["Docker Private Network: vitlojas-internal (Zero Public DB/Broker Ports)"]
        Nginx -->|"/"| Frontend["frontend (Nginx Static)"]
        Nginx -->|":8443 (admin-allowlist.conf)"| Admin["admin (Nginx Static)"]
        Nginx -->|"/api/* & /socket.io/*"| Gateway["api-gateway (:5000, JWT/RBAC/RateLimit)"]

        Gateway --> Identity["identity-service (:4001)"]
        Gateway --> Directory["directory-service (:4002)"]
        Gateway --> Catalog["catalog-pricing-service (:4003)"]
        Gateway --> Booking["booking-dispatch-service (:4004)"]
        Gateway --> Payment["payment-ledger-service (:4005)"]
        Gateway --> Media["media-document-service (:4006)"]
        Gateway --> Notif["notification-realtime-service (:4007)"]
        Gateway --> Compliance["compliance-support-service (:4008)"]

        Identity & Directory & Catalog & Booking & Payment & Media & Notif & Compliance --> PG["postgres:16-alpine (8 Isolated svc_* DBs)"]
        Gateway & Identity & Directory & Catalog & Booking & Payment & Notif & Compliance --> Redis["redis:7-alpine (Auth + noeviction)"]
        Identity & Directory & Catalog & Booking & Payment & Notif & Compliance <--> RMQ["rabbitmq:3.13 (events/retry/dlx)"]
    end

    Media -->|"Private TLS + Signed URLs"| S3["AWS S3 Mumbai (ap-south-1)"]
    Identity & Notif -->|"HTTPS"| BlackSMS["BlackSMS OTP"]
    Payment <-->|"HTTPS / HMAC"| Razorpay["Razorpay Live"]
    Notif -->|"Optional HTTPS"| SES["AWS SES + Firebase FCM"]
```

---

## 2. Container Placement, Monitoring & Single Points of Failure (SPOF)

- **Container Placement (`Single-Node Recommended Launch`):** All `14` production containers run inside `vitlojas-internal` on the Mumbai VPS (`rustfs` & `storage-init` disabled via `dev-only` profile). Only Nginx binds host ports (`80`, `443`, and `${ADMIN_BIND_IP:-127.0.0.1}:8443`).
- **Monitoring & Backups:**
  - `infra/monitoring/healthcheck-monitor.mjs --full-stack` + Prometheus/Alertmanager (`prometheus.yml`, `alerts.yml`) probe `/health` endpoints, RabbitMQ `dlq.* > 0`, `q.audit.events` lag, PG, and Redis, dispatching `ALERT_WEBHOOK_URL` on failure.
  - Automated daily `backup-all.sh` + SHA-256 checksums copied offsite to AWS S3 Mumbai.
- **Single Points of Failure (SPOF) & Mitigations:**
  1. **Single VPS Host SPOF:** Mitigated at launch via offsite S3 backups + `< 2m` rollback to warm MongoDB Atlas / Legacy standby; eliminated in Scaling Phase by moving PostgreSQL/Redis to Managed Multi-AZ instances and running 2+ app nodes behind a cloud Load Balancer.
  2. **External Provider Outage (BlackSMS / Razorpay):** Mitigated by RabbitMQ exponential backoff retries + DLQ (`dlq.*`), webhook replay idempotency, and Redis graceful in-memory fallback (`gateway` rate limiter / `identity` PG auth fallback).

# VITLOJAS – VENDOR-NEUTRAL PRODUCTION PURCHASE & PROVISIONING CHECKLIST

**Date:** 2026-12-18  
**Note:** No services have been purchased or activated. `docker-compose.prod.yml` currently marks `BLACKSMS_*`, `RAZORPAY_*`, `AWS_S3_*`, `AWS_SES_*`, and `FIREBASE_*` as fail-fast (`:?`); if deferring `SES`/`Firebase` past T-0, relax their `:?` Compose requirement explicitly or provision Sandbox/Initial Free Tier keys at launch.

---

## 1. Mandatory Launch Purchases & Accounts

| # | Requirement | Purpose | Verification Gate |
|---:|---|---|---|
| 1 | **India Cloud VPS (Mumbai/Bangalore, 4–6 vCPU, 16 GB RAM, 160 GB NVMe)** | Hosts Docker Compose production stack (`14` containers) | `docker compose version`, `>= 40 GB` free disk, SSH bastion |
| 2 | **Domain Name (`vitlojas.com` / `.in`) + DNS Hosting** | Public routing for Website, Gateway API, and Admin | `A` records resolve to VPS/LB IP (`TTL 300s`) |
| 3 | **TLS / SSL Certificates (Let's Encrypt Certbot / CA)** | Required for HTTPS, Apple ATS, Android TLS, & Razorpay webhooks | `infra/nginx/setup-tls.sh` passes (>= 30d expiry) |
| 4 | **BlackSMS Live Account + DLT Sender ID (`VITLJS`)** | Live Mobile + OTP auth, registration & account deletion | `BLACKSMS_API_KEY` & `BLACKSMS_SENDER_ID` set |
| 5 | **Razorpay Live Merchant Account (`rzp_live_*`)** | Online patient payments, refunds & cash settlement webhooks | `RAZORPAY_KEY_ID`, `KEY_SECRET`, `WEBHOOK_SECRET` set |
| 6 | **AWS Account (Mumbai `ap-south-1`) + S3 Private IAM Keys** | Private encrypted storage for KYC & lab reports + offsite PG backups | `init-buckets.mjs` + `migrate:files -- --verify-db-linked` pass |
| 7 | **Google Play Developer ($25) & Apple Developer ($99/yr)** | Publishing signed Android `.aab` (Hermes) & iOS `.ipa` builds | EAS `production` builds pointing to `https://vitlojas.com/api/v1` |

---

## 2. Optional / Provision-Ready Integrations (`docker-compose.prod.yml` Enforced Unless Relaxed)

| # | Requirement | Purpose | Launch Flexibility |
|---:|---|---|---|
| 1 | **Amazon SES (`ap-south-1`, Verified Domain)** | Transactional email notifications (`@aws-sdk/client-ses`) | Can start with `SES_ENABLED=false` (SMS + In-App + Socket active) if `:?` relaxed, or verify SES identity at T-24h |
| 2 | **Firebase Project (`firebase-admin` Service Account) + Expo Token** | Background native `FCM` & `EXPO` push notifications | Free Spark tier sufficient for FCM (`firebase-admin` keys needed by `docker-compose.prod.yml`) |
| 3 | **Alert Webhook Receiver (Slack / Discord / PagerDuty / Email)** | Receives `healthcheck-monitor.mjs` & Prometheus `CRITICAL` alerts | Set `ALERT_WEBHOOK_URL` in `.env` |
| 4 | **Google Gemini API Key (`GEMINI_API_KEY`)** | Future AI enhancement layer above deterministic support chatbot | Optional (`''` uses deterministic chatbot cleanly) |

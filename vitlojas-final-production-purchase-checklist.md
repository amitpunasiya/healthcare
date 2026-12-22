# VITLOJAS – FINAL PRODUCTION PURCHASE & PROVISIONING CHECKLIST

**Date:** 2026-12-18  
**Purpose:** Exact sequence of external purchases/accounts required before T-0 cutover, why each is needed, and the immediate technical task unlocked by each item.

---

## 1. Mandatory Purchases & Provisioning

| # | Item to Purchase / Provision | Why It Is Needed | Technical Task Immediately Following |
|---:|---|---|---|
| 1 | **Mumbai Cloud VPS** (`4–6 vCPU`, `16 GB RAM`, `160 GB NVMe`, `5–10 TB/mo`) | Hosts all `14` production containers (`postgres`, `redis`, `rabbitmq`, `api-gateway`, `8` services, `frontend`, `admin`, `nginx`) with `< 30ms` India latency | Install Docker `24+` & Compose `v2+`, configure SSH key bastion + firewall (`80`, `443`, VPN-only `8443`), clone/sync release candidate |
| 2 | **Domain (`vitlojas.com` / `.in`) + DNS Hosting** | Public HTTPS routing for Customer/Provider Web (`@`, `www`), Mobile API, and Admin (`admin`) | Point `A` records (`TTL 300s`) to Mumbai VPS/LB IP & verify DNS propagation |
| 3 | **SSL / TLS Certificates (Let's Encrypt / CA)** | Required by HTTPS browsers, Apple ATS, Android TLS, and Razorpay webhooks | Run `infra/nginx/setup-tls.sh`, mount `fullchain.pem`/`privkey.pem` at `${TLS_CERTS_DIR}`, restrict `infra/nginx/admin-allowlist.conf` |
| 4 | **AWS Account (`ap-south-1` Mumbai) + S3 IAM Keys** | Private encrypted storage (`vitlojas-documents`, `vitlojas-reports`) + offsite `pg_dump` backups | Run `infra/storage/init-buckets.mjs`, apply `aws-s3-mumbai-policy.json`, sync `43` DB-linked docs (`migrate:files -- --verify-db-linked`) |
| 5 | **BlackSMS Live API + DLT Sender (`VITLJS`)** | Live Mobile + OTP login/registration/account deletion & SMS notifications | Set `BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID=VITLJS` in host `.env` & test OTP delivery |
| 6 | **Razorpay Live Merchant Account (`rzp_live_*`)** | Live patient online payments, refunds, & cash settlement webhooks | Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` in `.env` & register `https://vitlojas.com/api/v1/payments/webhook` |
| 7 | **Google Play (`$25`) & Apple Developer (`$99/yr`) + Expo EAS** | Signing & distributing production Android (`.aab`) and iOS (`.ipa`) apps | Run `eas build --platform android|ios --profile production` with `EXPO_PUBLIC_API_URL=https://vitlojas.com/api/v1` & submit for review |

---

## 2. Optional Purchases / Integrations (Can Launch Disabled)

| # | Item | Why Optional at Launch | Technical Task When Enabled |
|---:|---|---|---|
| 1 | **Amazon SES (`ap-south-1`)** | `SES_ENABLED=false` launches cleanly using SMS + In-App + Socket notifications | Verify domain DKIM/SPF, set `SES_ENABLED=true` & `AWS_SES_*`, validate with `validate-prod-env.mjs` |
| 2 | **Firebase Spark (`firebase-admin`)** | `FCM_ENABLED=false` launches cleanly using In-App + Socket + Expo Push | Create free Spark service account, set `FCM_ENABLED=true` & `FIREBASE_*`, test physical-device push |
| 3 | **Gemini API Key / Alert Webhook** | Deterministic support chatbot works with empty `GEMINI_API_KEY`; `ALERT_WEBHOOK_URL` routes `healthcheck-monitor.mjs` alerts | Populate keys in `.env` and restart `compliance-support-service` / monitor |

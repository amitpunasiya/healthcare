# VITLOJAS – PRODUCTION COST ESTIMATION (INDIA / INR ESTIMATES)

**Date:** 2026-12-18  
**Disclaimer:** All figures below are **non-binding vendor-neutral market estimates** in INR (`₹`) for planning purposes only. Exact billing depends on chosen cloud provider, SMS volume, Razorpay MDR/GST, and user growth. **Nothing has been purchased.**

---

## 1. Monthly Recurring Cost Categories

| Category | Specification / Assumption | Estimated Monthly Cost (INR) | Notes / Unknowns |
|---|---|---:|---|
| **Compute VPS (Mumbai)** | `4–6 vCPU`, `16 GB RAM`, `160 GB NVMe`, `5 TB` transfer *(Minimum `8 GB` tier: `~₹1,800–₹3,500`)* | **₹2,500 – ₹6,500** | Varies by provider (Hostinger KVM / DigitalOcean / AWS Lightsail / Hetzner+Edge) |
| **AWS S3 Mumbai (`ap-south-1`)** | Initial `43` docs (`< 10 MB`), growing to `50–100 GB` docs + daily `pg_dump` backups | **₹250 – ₹750** | Exact egress & `GET`/`PUT` request volume depends on report traffic |
| **BlackSMS (OTP & Alerts)** | ~1,000–5,000 OTP SMS/month | **₹1,000 – ₹3,000** | Exact per-SMS rate depends on bulk SMS pack purchased |
| **Amazon SES (`ap-south-1`)** | `$0.10 / 1,000` emails (~1,000–10,000 emails/mo) | **₹100 – ₹500** | Negligible at launch; free tier applies on EC2/AWS |
| **Firebase FCM Push** | Native Android/iOS push transport | **₹0** | Free under Firebase Spark/Blaze messaging quota |
| **Expo EAS Build Plan** | Cloud Android/iOS `.aab`/`.ipa` builds | **₹0 – ₹1,600** | Free tier limited monthly builds; Starter ~$19/mo if frequent |
| **SSL / TLS (Let's Encrypt)** | Automated Certbot renewal | **₹0** | Zero cost |
| **Estimated Monthly Total** | **Recommended Launch Configuration** | **~₹3,850 – ₹12,350 / mo** | Excluding per-transaction payment gateway MDR |

---

## 2. One-Time / Annual Fees & Transaction Variables

- **Domain Registration (`.com` / `.in`):** **₹800 – ₹1,500 / year** (DNS via Cloudflare Free `₹0`).
- **DLT Entity & Template Registration (TRAI India SMS Compliance):** **~₹5,000 – ₹5,900 one-time/annual** *(unknown: mark `N/A` if already registered with BlackSMS)*.
- **Google Play Console Account:** **$25 USD (~₹2,100) one-time**.
- **Apple Developer Program:** **$99 USD (~₹8,500) / year**.
- **Razorpay Live Fees:** **₹0 setup**, ~**2% + GST** per captured online UPI/Card transaction (deducted per transaction, not a fixed monthly bill).

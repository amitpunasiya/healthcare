# VITLOJAS – Phase 8.23 Production Handoff Checklist

**Baseline Git Commit (Local — Ready to Tag/Push When Authorized):** `e451827a5624de56ac571df01d984c263cd54746` (`main`)
**Local Technical Status:** **COMPLETE (`VITLOJAS KA TECHNICAL KAAM COMPLETE HO GAYA HAI.`)**
**Companion Audit Report:** [vitlojas-phase8.23-final-technical-completion-report.md](file:///d:/Healthcare/vitlojas-phase8.23-final-technical-completion-report.md)

---

## 1. Local Technical Baseline Checklist (`100% Complete`)

- [x] **T1:** All microservice/gateway/web Docker images current (`stale_count=0`, `14/14` containerized Prisma migrations & `64` tables verified in Phase 8.20)
- [x] **T2:** Checkout concurrency (`P2025` -> `409`) & interactive transaction timeout (`P2028` -> explicit `20000ms` budget) fixed, regression-tested (`10/10`), and rebuilt into `healthcare-booking-dispatch-service:latest` (Phase 8.21)
- [x] **T3:** `.gitignore` hardened (`14` SQL migrations + `5` `.env.*.example` templates tracked; `.etl-checkpoint.json`/secrets/uploads/backups excluded), runbooks aligned, and `525`-file clean local commit `e451827a5624de56ac571df01d984c263cd54746` created (Phase 8.22)
- [x] **8 Databases Live Verified:** `64` tables, `14/14` migrations, `210` indexes, `734` constraints, `6` aligned `id_counters`
- [x] **Automated Builds & Tests:** `12/12` `tsc --noEmit`, `frontend` & `admin` Vite builds, `shared-messaging`, `infra/migrations` `96/96`, `infra` `11/11`, mobile ₹350/₹351 `4/4`, all `8` microservices & all `5` API Gateway suites pass (`0` failures)
- [x] **Parity & Backups:** `33/33 [MATCH]`, `₹0.00` financial variance, `5/5` verified 8-DB dump snapshots (`40/40` SHA-256 intact), `5/5` `healthcare_vitlojas_*` volumes preserved, `17/17` deployment/security/monitoring runbooks ready

---

## 2. External Production Provisioning (`6 BLOCKED` — Requires Account / Purchase / Secret Setup)

- [ ] **EXT-1 — India / Mumbai Linux VPS:** Provision recommended `4–6 vCPU / 16 GB RAM / 160 GB NVMe SSD` server in Mumbai/India region with Docker Engine + Compose v2 and firewall locking `:8443` off public Internet.
- [ ] **EXT-2 — Domain, DNS & TLS Certificates:** Configure DNS `A`/`AAAA` records (`vitlojas.com`, `www.vitlojas.com`, `admin.vitlojas.com`) and issue Let's Encrypt certs (`fullchain.pem`, `privkey.pem`) using [infra/nginx/setup-tls.sh](file:///d:/Healthcare/infra/nginx/setup-tls.sh).
- [ ] **EXT-3 — AWS S3 Mumbai (`ap-south-1`) Private Buckets & IAM:** Provision private `vitlojas-documents` & `vitlojas-reports` buckets using [aws-s3-mumbai-policy.json](file:///d:/Healthcare/infra/storage/aws-s3-mumbai-policy.json), run `node infra/storage/init-buckets.mjs`, and sync the `43` DB-linked objects (`npm --prefix infra/migrations run migrate:files -- --verify-db-linked`).
- [ ] **EXT-4 — Live Credentials & Production `.env`:** Copy [.env.production.example](file:///d:/Healthcare/.env.production.example) to host `.env` (`chmod 600`) with distinct strong PostgreSQL/Redis/RabbitMQ passwords, fresh `JWT_SECRET`/`INTERNAL_SERVICE_SECRET`, live `BLACKSMS_*`, live `RAZORPAY_*` (`rzp_live_*`), and validate (`node infra/scripts/validate-prod-env.mjs --env-file .env`, exit `0`). Keep `SES_ENABLED=false` and `FCM_ENABLED=false` unless activating optional SES/Firebase.
- [ ] **EXT-5 — Admin VPN / IP Allowlist:** Add corporate/VPN `/32` CIDR to [infra/nginx/admin-allowlist.conf](file:///d:/Healthcare/infra/nginx/admin-allowlist.conf) (retaining `deny all;`) and set `ADMIN_BIND_IP` away from `0.0.0.0`.
- [ ] **EXT-6 — Mobile Store Signing & EAS Release Builds:** Complete Google Play (`$25`), Apple Developer (`$99/yr`), and `eas build --platform android|ios --profile production` ([mobile/eas.json](file:///d:/Healthcare/mobile/eas.json) targeting `https://vitlojas.com/api/v1`).

---

## 3. Approved T-0 → T+8m Production Cutover Sequence

Follow [VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md](file:///d:/Healthcare/VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md) & [infra/runbooks/VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md](file:///d:/Healthcare/infra/runbooks/VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md):
1. **T-0 Freeze & Backup:** Switch legacy monolith to `HTTP 503` maintenance/read-only mode, capture fresh `mongodump` + `backup-all.sh|.ps1` (`8/8` SHA-256 verified).
2. **T+2m Delta ETL & Queue Purge:** Keep domain microservices stopped; purge synthetic staging messages from `q.audit.events` (currently `36` messages, `dlq.*=0`), re-apply `infra/rabbitmq/definitions.json`, run final idempotent delta ETL (`--all --reset-checkpoint`), verify Phase E2 `GREATEST` counter sync (`6` rows), and require `reconcile` = **`33/33 [MATCH]` + `₹0.00` variance**.
3. **T+5m Production Stack Boot:** Deploy via `infra/scripts/deploy-universal.sh --deploy --confirm-production` (with `rustfs` excluded by `dev-only` profile) and pass `/health`, pricing threshold (`₹350` charged / `₹351` FREE), TLS `301`, Admin `403` external block, and `healthcheck-monitor.mjs --full-stack`.
4. **T+8m Traffic Switch & 7-Day Standby:** Switch DNS/LB to Nginx `:443`, retain Legacy Backend + MongoDB Atlas warm in read-only standby (`< 2m` rollback RTO) for `>= 7` days (`dlq.*=0`, `₹0.00` daily parity) before any MongoDB retirement.

---

## 4. Remaining Physical Android Device Manual Checklist (`5 PASS / 8 PENDING`)

Expo Go LAN (`http://127.0.0.1:8081/status`) and Legacy Backend (`http://127.0.0.1:5000/api/health`) remain live for manual completion:
- **Passed (`5 PASS`):** `#1` App launch & backend connection, `#2` Customer login & home dashboard, `#3` Customer Physiotherapy booking request, `#4` Lab test cart & `₹350` / `₹351` pricing behavior, `#5` Lab search, lab details & available tests.
- **Remaining Manual Checks (`8 PENDING`):**
  - [ ] `#6` Customer profile and settings
  - [ ] `#7` Provider login and dashboard
  - [ ] `#8` Provider online/offline availability
  - [ ] `#9` Booking acceptance and rejection
  - [ ] `#10` Booking start OTP and completion
  - [ ] `#11` GPS and location permissions
  - [ ] `#12` Camera and image-picker permissions
  - [ ] `#13` Network failure, recovery and app reload

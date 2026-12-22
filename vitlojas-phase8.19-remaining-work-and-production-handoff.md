# VITLOJAS – Phase 8.19 Remaining Work & Production Handoff

**Date:** 2026-12-21T01:45+05:30 (`2026-12-20T20:15Z`)  
**Closure Status:** **`TECHNICAL WORK NOT YET 100% CLOSED`** (3 local technical items identified below before final technical sign-off; 6 external production purchases/credentials; 8 physical Android device checks paused)  
**Environment State Verified Intact:** `5/5` `healthcare_vitlojas_*` Docker volumes, Legacy API (`http://127.0.0.1:5000/api/health` -> `200`), Expo Go LAN server (`http://127.0.0.1:8081/status` -> `200 packager-status:running`)  
**Brand:** VITLOJAS — Your Health, Our Care.

---

## 1. Remaining Technical Work (Must Complete Before Declaring Technical Completion)

These **3 specific technical items** can be completed locally without purchasing any external hosting or accounts:

### T1. Rebuild the 8 Stale Local Docker Images & Re-Verify 14/14 Containerized Migrations
- **Finding:** While disk source files contain all Phase 4.1, Phase 6.1, Phase 8.8, and Phase 8.15/8.16 updates (and a fresh remote `docker compose build` on VPS will build them), `8` local cached images (`healthcare-api-gateway`, `identity-service`, `directory-service`, `catalog-pricing-service`, `booking-dispatch-service`, `payment-ledger-service`, `notification-realtime-service`, `compliance-support-service`) are still from `2026-12-17`.
- **Observed Impact:** Phase 8.18 rehearsal using cached Dec 17 images ran `13/14` migrations (`63` tables) rather than `14/14` (`64` tables, missing `20261218000000_notification_preferences`), and bypassed containerized verification of `notification_preferences` and Phase 8.8 `SES_ENABLED`/`FCM_ENABLED` builds.
- **Required Action (when write/build approval is given):** Run `docker compose --env-file .env.production.example -f docker-compose.yml -f docker-compose.prod.yml build` for those 8 services, re-run isolated rehearsal `prisma migrate deploy` verifying **`14/14` migrations & `64` tables**, and probe `api-gateway` + `notification-realtime-service` `/api/v1/notifications/preferences` in container rehearsal.

### T2. Investigate & Eliminate Intermittent Sequential Failure in `bookingDispatchService.test.ts:200`
- **Finding:** During Phase 8.18 (`task-15822`), running `bookingDispatchService.test.ts` immediately after `catalogPricingService.test.ts` failed once at line 200 (`POST /api/v1/cart/checkout` returned `500 !== 201`), while standalone execution (`task-15865`) passed `exit 0`.
- **Required Action:** Inspect why `cartController.ts` / `bookingDispatchService.test.ts` returned `500` under consecutive test execution (e.g., `fetchPolicySnapshotFromCompliance` unmocked URL timing, connection teardown, or date dependency) and re-run the full sequential all-services runner end-to-end with `0` failures.

### T3. Finalize Git Release Baseline & Minor Runbook/Queue Hygiene
- **Finding:** Working tree on `main @ 3659be7` has `261` uncommitted modified/untracked files (cannot tag/archive reproducible release bundle safely while uncommitted); [PHASE2_BACKUP_ROLLBACK_RUNBOOK.md](file:///d:/Healthcare/docs/PHASE2_BACKUP_ROLLBACK_RUNBOOK.md#L5) lists outdated volume names (`healthcare_vitlojas_postgres_data` / `rustfs_data` vs actual `healthcare_vitlojas_pg_data` / `minio_data` / `rustfs_logs`); [VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md](file:///d:/Healthcare/VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md#L27) cites `43` queued staging messages in `q.audit.events` (currently `12` from test runs). *(Optional cleanup: remove `5` unreferenced legacy files in `frontend/src` noted in Phase 8.14).*
- **Required Action:** Align runbook volume/queue wording, optionally remove unused legacy components, and commit/tag approved release baseline when authorized.

---

## 2. External Production Provisioning Requirements (`6 BLOCKED` — Requires Account/Purchase)

1. **India/Mumbai Linux VPS / Cloud Server:** Recommended `4–6 vCPU / 16 GB RAM / 160 GB NVMe SSD` with Docker Engine + Compose v2 and firewall restricting `:8443`.
2. **Domain, DNS & Trusted TLS Certificates:** `vitlojas.com`, `www.vitlojas.com`, `admin.vitlojas.com` DNS A/AAAA records + Let's Encrypt issuance via [setup-tls.sh](file:///d:/Healthcare/infra/nginx/setup-tls.sh).
3. **AWS S3 Mumbai (`ap-south-1`) Private Buckets & IAM:** Private `vitlojas-documents` & `vitlojas-reports` buckets + IAM keys + `migrate:files` upload of the `43` DB-linked objects.
4. **Live BlackSMS / Razorpay / Production Secrets:** Real DLT `BLACKSMS_API_KEY` + `BLACKSMS_SENDER_ID`, live `RAZORPAY_KEY_ID` (`rzp_live_*`) + `KEY_SECRET` + `WEBHOOK_SECRET`, and freshly generated 256-bit DB/JWT/Redis/RMQ passwords in `.env` (must pass `validate-prod-env.mjs`).
5. **Admin VPN / Bastion Allowlist:** Static office/WireGuard VPN `/32` CIDR added to [admin-allowlist.conf](file:///d:/Healthcare/infra/nginx/admin-allowlist.conf) (keeping `deny all;`) and `ADMIN_BIND_IP` set off `0.0.0.0`.
6. **Mobile App Signing & Store Accounts (+ Optional SES/FCM):** Google Play Console (`$25`), Apple Developer (`$99/yr`), EAS production build (`eas.json` targets `https://vitlojas.com/api/v1`). `SES_ENABLED=false` & `FCM_ENABLED=false` remain safely optional.

---

## 3. Final Manual Testing Remaining (`8 PENDING` / `5 PASS`)

Preserved **PAUSED** per strict safety rules (`Expo Go` LAN `:8081` & legacy backend `:5000` live):
- **Completed (`5 PASS`):** `#1` App launch & backend connection, `#2` Customer login & home dashboard, `#3` Customer Physiotherapy booking request, `#4` Lab cart `₹350` charged vs `₹351` FREE, `#5` Lab search & details.
- **Remaining Manual Tests (`8 PENDING` — Execute Last):** `#6` Customer profile & settings, `#7` Provider login & dashboard, `#8` Provider online/offline toggle, `#9` Booking acceptance & rejection, `#10` Booking start OTP & completion, `#11` GPS & location permissions, `#12` Camera & image-picker permissions, `#13` Network failure, recovery & reload.

---

## 4. Exact Production Go-Live Sequence (After T1–T3, External Items & Final Cutover Gate)

1. Close technical items `T1–T3` locally (`0 FAIL`, `14/14` containerized migrations, clean Git release commit/tag).
2. Complete `6` external provisioning purchases/credentials and validate host `.env` via `validate-prod-env.mjs` (`41/41`).
3. Put Legacy Monolith into `503` maintenance, capture final `mongodump` + 8-DB `backup-all.sh`, purge staging test messages in `q.audit.events`, run idempotent MongoDB delta ETL + Phase E2 `GREATEST` counter sync + AWS S3 Mumbai sync, and verify **`33/33 [MATCH]` + `₹0.00` variance** via `reconcile`.
4. Deploy via `infra/scripts/deploy-universal.sh --deploy --confirm-production`, run `healthcheck-monitor.mjs --full-stack` + HTTPS/Admin smoke checks, finish remaining `8` manual device checks against production/staging as planned, and hold MongoDB Atlas as `< 2m` rollback standby for `>= 7` days before retirement.

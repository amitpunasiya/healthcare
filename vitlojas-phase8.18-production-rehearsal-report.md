# VITLOJAS – Phase 8.18 Final Production Deployment Rehearsal Report

**Date:** 2026-12-21 IST (`2026-12-20 UTC`)  
**Phase:** 8.18 – Provider-Independent Production Deployment Rehearsal  
**Status Summary:** **15 / 15 Core Technical Rehearsal Checks PASSED (`0` FAIL)** | **6 External Production Blockers (`BLOCKED`)** | **8 Physical Android Tests Paused (`PENDING`, 5 `PASS`)**  
**Brand:** VITLOJAS — Your Health, Our Care.

---

## 1. Executive Summary & Rehearsal Scope

An isolated end-to-end production rehearsal was executed under a dedicated Docker Compose project (`vitlojas-rehearsal` with isolated networks, self-signed TLS certificates, ephemeral random 256-bit secrets, and isolated volumes) mirroring `docker-compose.yml` + `docker-compose.prod.yml`. Existing staging databases, `5/5` staging Docker volumes (`healthcare_vitlojas_*`), MongoDB Atlas, the legacy backend (`http://127.0.0.1:5000`), and the live Phase 8.13 Expo Go LAN server (`:8081`) remained untouched throughout.

### Issues Caught & Remediated During Rehearsal
Executing the real 14-container production topology surfaced **3 real deployment defects** that were fixed and re-verified before completing the rehearsal:

1. **Outbound Egress Blocked for External API Services ([docker-compose.yml](file:///d:/Healthcare/docker-compose.yml#L7-L10)):**
   - **Root Cause:** All 8 microservices inherited `x-service-common` (`vitlojas-internal`, marked `internal: true`), preventing DNS resolution and HTTPS egress from inside production containers (`wget: bad address 's3.ap-south-1.amazonaws.com'`, exit `1`). In production, this would block BlackSMS OTPs, Razorpay payments, AWS S3 uploads, and optional SES/FCM/Gemini calls.
   - **Fix:** Added a dedicated `vitlojas-egress` bridge network attached alongside `vitlojas-internal` strictly to the 5 outbound-calling services (`identity-service`, `payment-ledger-service`, `media-document-service`, `notification-realtime-service`, `compliance-support-service`). Kept `postgres`, `redis`, `rabbitmq`, `directory-service`, `catalog-pricing-service`, and `booking-dispatch-service` strictly on `vitlojas-internal` (`postgres_egress_blocked_rc=1`), while verifying live egress from `identity-service` (`identity_egress_reachable_rc=0`). Kept `frontend`, `admin`, and `nginx` on `vitlojas-edge` only.
2. **S3 Healthcheck Timeout Deadlock ([s3StorageService.ts](file:///d:/Healthcare/services/media-document-service/src/services/s3StorageService.ts#L31-L39)):**
   - **Root Cause:** `HeadBucketCommand` inside `/health` had no bounded abort timeout; when external S3 is unprovisioned or unreachable, AWS SDK retries stalled beyond Docker's `5s` healthcheck timeout (`vitlojas-rehearsal-media-document-service-1` marked `unhealthy`, blocking `api-gateway` and `nginx`).
   - **Fix:** Added `{ abortSignal: AbortSignal.timeout(1500) }` to `checkBucketAccessible`, added a bounded-timeout regression test (`mediaService.test.ts`, observed `1513ms < 2500ms`), rebuilt `healthcare-media-document-service:latest`, and verified all 14 rehearsal containers reach `(healthy)` / `Up`.
3. **RabbitMQ First-Boot Healthcheck Race & Git Bash POSIX Path Translation:**
   - Fixed `.erlang.cookie` healthcheck race in [docker-compose.yml](file:///d:/Healthcare/docker-compose.yml#L71-L76) (`test -s /var/lib/rabbitmq/.erlang.cookie && rabbitmq-diagnostics -q ping`, `start_period: 30s`).
   - Added `export MSYS_NO_PATHCONV=1` in [backup-all.sh](file:///d:/Healthcare/infra/postgres/backup-all.sh), [restore-all.sh](file:///d:/Healthcare/infra/postgres/restore-all.sh), and [deploy-universal.sh](file:///d:/Healthcare/infra/scripts/deploy-universal.sh) so Windows Git Bash passes container `/tmp/*` paths verbatim cleanly (`bash -n` passed).

---

## 2. Verification Matrix (15 / 15 Core Checks Passed)

| # | Rehearsal Item | Outcome | Key Evidence Observed |
|---|----------------|---------|-----------------------|
| 1 | Production Docker Compose startup | **PASS** | Validated `docker-compose.prod.yml`, `dev.yml`, and `legacy.yml` (`config --quiet` exit `0`); booted full 14-service (+ 2 init) `vitlojas-rehearsal` stack with all services healthy and `rabbitmq-init` exited `0`. |
| 2 | 8 Microservices & API Gateway health | **PASS** | Direct internal `/health` probes returned `ok`/`up` (`db` + `redis` connected) on `:4001–:4005`, `:4007–:4008`, and `api-gateway:5000`; `:4006` (`media-document-service`) returned `<2s` (`db: connected`, `storageRegion: ap-south-1`, `buckets: false` expected with rehearsal placeholder IAM keys). |
| 3 | PostgreSQL 8-DB connectivity & isolation | **PASS** | Applied all 13 Prisma migrations across `db_identity`..`db_compliance` in isolated `vitlojas-rehearsal-postgres-1` (`63` migrated domain tables; note staging `db_notification` has a 7th runtime-ensured `notification_preferences` table = `64`); verified cross-DB isolation (`svc_identity` -> `db_identity` `rc=0`, `db_booking` `rc=2`) and blocked egress (`postgres_egress_blocked_rc=1`). |
| 4 | Redis, RabbitMQ & object storage | **PASS** (Local/Code) / **BLOCKED** (Live AWS S3 Account) | Redis `NOAUTH` enforced + `PONG` authenticated; RabbitMQ topology (`HTTP 204`), `18/18` queues at `0` messages in rehearsal, live outbox DLQ test passed; RustFS & S3 bucket-init tests passed (`11/11` infra tests); live AWS S3 account provisioning stays an external blocker. |
| 5 | Frontend, Admin & Lab Portal prod builds | **PASS** | `healthcare-frontend:latest` (`1682` modules, 21.33s) & `healthcare-admin:latest` (`1595` modules, 18.47s) built cleanly; `frontend` & `admin` `tsc --noEmit` exit `0`; Frontend asset bundle verified `https://vitlojas.com/api/v1` with `0` `localhost:5000` occurrences (`adminClient.ts` primary `/api/v1`, fallback string literal at line 14). |
| 6 | Android & iOS production API config | **PASS** (Config/Bundle) / **BLOCKED** (Store Signing) | `mobile/eas.json` (`https://vitlojas.com/api/v1`), `mobile/src/api/client.ts:214-222`, `mobile` `tsc --noEmit` exit `0`, and Android (`1133` modules, `3,768,519 B`) + iOS (`1104` modules, `3,766,811 B`) Hermes exports all passed and verified `hasProdApi=true`. Store/EAS signing requires external accounts; Phase 8.13 phone tests remain paused (`5 PASS / 8 PENDING`). |
| 7 | Nginx reverse proxy & HTTPS config | **PASS** | `setup-tls.sh` verified self-signed TLS pair (`[TLS PASS]`); live edge probes passed `18/18` (`80->443` `301`, HSTS, `X-Content-Type-Options: nosniff`, Frontend `/`, `/health`, `/api/v1/health`, Socket.IO polling `200`, Admin allowlisted `:18444` `200` + `X-Frame-Options: DENY`). Confirmed `admin-allowlist.conf` enforces `deny all;`. |
| 8 | Production environment validation | **PASS** | `validate-prod-env.mjs` passed `41/41` checks (`failedCount: 0`) against isolated ephemeral rehearsal env; `validate-prod-env.test.mjs`, `gateway test:security`, Identity `optionalConfig.test.ts` (`5` assertions), and Notification `optionalConfig.test.ts` (`9` assertions) passed. |
| 9 | Database backup & SHA-256 verification | **PASS** | Executed `infra/postgres/backup-all.sh` across all 8 staging DBs with `8/8` SHA-256 checksum verifications (`manifest.sha256` exit `0`). |
| 10 | Full 8-DB restore into isolated temp DBs | **PASS** | Executed `infra/postgres/restore-all.sh --single <db> tmp_reh_<db>` across all 8 DBs with `8/8` pre-restore SHA-256 verification, verified exact restored counts (`users=28`, `provider_profiles=11`, `services=166`, `bookings=6 sum=2085.00`, `settlements=2 gross=800.00 net=320.00`, `documents=43`, `notifications=34`, `policies=48`), and dropped temp DBs cleanly. |
| 11 | Health monitoring & restart recovery | **PASS** | `node infra/monitoring/healthcheck-monitor.mjs` reported `postgres`, `redis`, `storage` healthy, `rabbitmq: { ok: true, dlqMessages: 0, queues: 18 }`, `alerts: []`; live `docker restart` of `identity-service` & `booking-dispatch-service` recovered to `healthy` and `18/18` HTTPS edge probes passed immediately. |
| 12 | Deployment rollback procedure | **PASS** | Executed `docker compose -p vitlojas-rehearsal down -v --remove-orphans` cleanly removing all rehearsal resources while preserving `5/5` `healthcare_vitlojas_*` staging volumes, legacy monolith `:5000` (`200 OK`), and Expo `:8081` (`packager-status:running`). Validated `docker-compose.legacy.yml config --quiet`. |
| 13 | Customer, Provider, Lab & Admin API regression | **PASS** | All 8 microservice test suites passed (`identity`, `directory`, `catalog-pricing`, `booking-dispatch` passed standalone `task-15865` after 1 initial `500` on line 200 in `task-15822`, `payment-ledger`, `media-document`, `notification-realtime`, `compliance-support`) + `shared-messaging` + all 5 Gateway suites (`test`, `test:security`, `test:e2e`, `test:e2e:m4`, `test:e2e:remaining`) + `96/96` `migrationFoundation` tests. |
| 14 | Security & authorization checks | **PASS** | `gateway test:security` & live HTTPS edge verified `/internal/` blocked (`403`), unauthenticated `/auth/me`, `/customers`, `/bookings`, `/payments` blocked (`401`), forged Admin JWT rejected (`401`), Redis rate limiting (`429`), IDOR `403`, polyglot file rejection, and `X-Request-ID` propagation. |
| 15 | Final PostgreSQL reconciliation | **PASS** | Post-test read-only `npm --prefix infra/migrations run reconcile` passed **`33/33 [MATCH]`**, **`EXACT MATCH (₹0.00 variance)`**, **`Orphan refunds=0`**. (Staging `vitlojas-rabbitmq` has `q.audit.events=12` synthetic E2E test messages from test runs and `0` DLQ messages.) |

---

## 3. Environment Safety Verification Post-Rehearsal

- `healthcare_vitlojas_*` volumes preserved (`5/5`): `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_pg_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rustfs_logs`.
- Legacy monolith API: `http://127.0.0.1:5000/api/health` -> `200 OK`.
- Expo Go LAN server: `http://127.0.0.1:8081/status` -> `200 packager-status:running` (Phase 8.13 physical testing preserved at `5 PASS / 8 PENDING`).
- Temporary rehearsal scratch certs, env file, exported `.hbc` test output, and temporary Postgres rehearsal databases/containers cleanly removed.

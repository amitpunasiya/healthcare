# VITLOJAS – PRODUCTION RELEASE CANDIDATE MANIFEST

**Date:** 2026-12-18  
**Git Revision:** `main @ 3659be7cec6164044bb9075c6a5703530fac6d69`  
**Checksum Manifest:** [vitlojas-release-checksums.sha256](file:///d:/Healthcare/vitlojas-release-checksums.sha256) (`90` critical source/infra/schema/migration files)

---

## 1. Release Candidate Build Matrix

| Component | Version / Runtime | Isolated RC Verification | Status |
|---|---|---|---|
| `packages/shared-messaging` | `1.0.0` (`Node v24.19.0` / `node:20-alpine`) | `tsc --noEmit` | **PASS** |
| `gateway` | `1.0.0` (`node:20-alpine`) | `tsc --noEmit`, `test:security` (`5/5`), `test:e2e:remaining` | **PASS** |
| `services/identity-service` | `1.0.0` (`db_identity`, `1` migration) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/directory-service` | `1.0.0` (`db_directory`, `2` migrations) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/catalog-pricing-service` | `1.0.0` (`db_catalog`, `2` migrations) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/booking-dispatch-service` | `1.0.0` (`db_booking`, `1` migration) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/payment-ledger-service` | `1.0.0` (`db_payment`, `2` migrations) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/media-document-service` | `1.0.0` (`db_media`, `1` migration) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/notification-realtime-service` | `1.0.0` (`db_notification`, `3` migrations) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `services/compliance-support-service` | `1.0.0` (`db_compliance`, `2` migrations) | `tsc --noEmit`, `prisma validate` | **PASS** |
| `frontend` (Customer/Provider/Lab Web) | `1.0.0` (`Vite 6.4.3`, `nginx:alpine`) | Isolated `vite build` (`1678 modules`, `1,410.40 kB` JS) | **PASS** |
| `admin` (Admin Portal) | `1.0.0` (`Vite 6.4.3`, `nginx:alpine`) | Isolated `vite build` (`1591 modules`, `619.67 kB` JS) | **PASS** |
| `mobile` (Android & iOS) | `1.0.0` (`Expo SDK 58`, `RN 0.88.1`) | `tsc --noEmit`, `4/4` pricing tests, Metro Android (`1133`) & iOS (`1136`) JS (`--no-bytecode`) | **PASS** *(EAS native `.aab`/`.ipa` pending prod)* |

---

## 2. Database Migration & Backup Reference

- **Applied Migrations:** `14/14` across all `8` databases (`64` domain tables, `210` domain indexes, `734` constraints). Zero pending or destructive migrations.
- **Deployment Command (`T-24h` / New Env):** `npx prisma migrate deploy` per `services/*` targeting its isolated `svc_*` `DATABASE_URL`.
- **Backup & Restore:** `infra/postgres/backup-all.ps1|.sh` & `restore-all.ps1|.sh` (latest verified baseline: `backups/postgres/pre-phase6.1/20261218-010906`, `8/8` SHA-256 `match=True`, `14.89s` isolated restore verified).

---

## 3. Infrastructure Image Digests (From Local Docker Registry)

- `postgres:16-alpine` (`sha256:32d89e53fae4fdd5b1dfc4d5b3bab30ddc63bc11828467ac89f80e4fcb9ae585`)
- `redis:7-alpine` (`sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`)
- `rabbitmq:3.13-management-alpine` (`sha256:606d8c0d6b3c18d1da9afc53bc7cdb2a8d5486df91b5a9830e9e07626c9ae281`)
- `nginx:alpine` (`sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8`)
- `rustfs/rustfs:latest` (`sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c` — **`dev-only` profile; excluded in `docker-compose.prod.yml`**)

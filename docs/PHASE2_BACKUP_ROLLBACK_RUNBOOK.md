# VITLOJAS – Phase 2 Pre-ETL Backup & Rollback Runbook

## 1. Golden Safety Guarantees
- **MongoDB Atlas Source of Truth:** All ETL loaders (`infra/migrations/src/waves/*.ts`) perform **read-only** `find()` / `aggregate()` queries against MongoDB. Never run deletes or schema updates on MongoDB during migration.
- **Docker Volume Preservation:** Persistent volumes (`healthcare_vitlojas_pg_data`, `healthcare_vitlojas_redis_data`, `healthcare_vitlojas_rabbitmq_data`, `healthcare_vitlojas_minio_data`, `healthcare_vitlojas_rustfs_logs`) must never be pruned or deleted during rollout.
- **Staging `q.audit.events` Queue Hygiene:** Staging `vitlojas-rabbitmq` queue `q.audit.events` retains `12` synthetic test messages from the Phase 8.19 baseline (`24` test messages after Phase 8.21 suites, `0` DLQ messages). **Do not purge in staging** — cleanup of these synthetic test messages is reserved strictly for the approved **T+2m production cutover procedure** (see `VITLOJAS-PRODUCTION-CUTOVER-RUNBOOK.md`).
- **Local Uploads Read-Only Preservation:** `infra/migrations/src/migrateUploadsToS3.ts` copies files from `backend/uploads/` into RustFS (`vitlojas-documents`, `vitlojas-reports`) with SHA-256 verification and leaves original disk files untouched.
- **Legacy Monolith Standby:** Keep legacy `backend/` running on its port until staging ETL reconciliation and parallel verification are signed off.

---

## 2. Pre-ETL Mandatory Sequence

1. **Verify Backup/Restore Integrity Non-Destructively (Temporary DBs Only):**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\test-backup-restore.ps1
   ```
2. **Capture Pre-ETL 8-Database Snapshot + MongoDB Baseline:**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\pre-etl-backup.ps1
   ```
   This saves `.dump` archives for all 8 logical databases (`db_identity`, `db_directory`, `db_catalog`, `db_booking`, `db_payment`, `db_media`, `db_notification`, `db_compliance`) plus a `manifest.sha256` checksum file.

---

## 3. Staged & Resumable ETL Execution Order

Run read-only dry-run audit first:
```powershell
npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --dry-run
```

Execute idempotent waves in strict FK dependency order (checkpoint stored in `infra/migrations/.etl-checkpoint.json`):
```powershell
npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=1
npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=2
npm --prefix d:\Healthcare\infra\migrations run migrate:etl -- --wave=3
```
If interrupted, re-run with `--resume` (default behavior) to skip completed collections and safely upsert the interrupted wave. To force a clean re-run of all waves without deleting existing rows, pass `--reset-checkpoint`.

Migrate local files to RustFS and verify SHA-256 checksums:
```powershell
npm --prefix d:\Healthcare\infra\migrations run migrate:files
```

---

## 4. Exact Post-ETL Reconciliation Gate

Verify 100% row-count parity across all 32 persisted collections (+ ephemeral `authotps` audit) and **₹0.00 variance** across `NUMERIC(12,2)` `SUM()` financial metrics (`bookings`, `payments`, `refunds`, `settlements`):
```powershell
npm --prefix d:\Healthcare\infra\migrations run reconcile
```
Do **not** switch production traffic through API Gateway if `reconcile` reports any count mismatch, financial delta, or orphan record.

---

## 5. Emergency Rollback Procedure

### Case A: ETL Partial Failure or Financial Mismatch Before Cutover
Production traffic is still served by the legacy monolith (`backend/` + MongoDB Atlas).
Restore PostgreSQL cleanly from your pre-ETL snapshot archive:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File d:\Healthcare\infra\postgres\restore-all.ps1 `
  -BackupDir "d:\Healthcare\backups\postgres\pre-etl\<TIMESTAMP>" `
  -ConfirmFullRestore
```
Reset ETL checkpoint state (`--reset-checkpoint`) before retrying ETL.

### Case B: Post-Cutover Rollback to Legacy Monolith
1. Point Nginx `/api/` & `/socket.io/` upstream back to legacy monolith (`docker-compose.legacy.yml` / legacy port).
2. Keep RabbitMQ & PostgreSQL volumes intact for forensic inspection via `payment_audit_logs` and `compliance_audit_logs`.

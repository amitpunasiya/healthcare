$ErrorActionPreference = "Stop"

$srcDb = "vitlojas_backup_src_tmp"
$dstDb = "vitlojas_backup_dst_tmp"
$pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "vitlojas_postgres_admin" }
$tmpBackupRoot = "d:\Healthcare\backups\postgres\_verify_tmp"

Write-Host "=== STEP 2: POSTGRES BACKUP & RESTORE VERIFICATION ==="

# 1. Verify full 8-database backup produces 8 custom dumps + SHA-256 manifest
Write-Host "`n1. Running backup-all.ps1 across all 8 Vitlojas databases..."
$backupResult = & "d:\Healthcare\infra\postgres\backup-all.ps1" -BackupRoot $tmpBackupRoot
$archiveDir = ($backupResult | Select-Object -Last 1).Trim()
if (!(Test-Path (Join-Path $archiveDir "manifest.sha256"))) {
  throw "Manifest missing in $archiveDir"
}

$expectedDbs = @(
  "db_identity","db_directory","db_catalog","db_booking",
  "db_payment","db_media","db_notification","db_compliance"
)
foreach ($db in $expectedDbs) {
  $dumpPath = Join-Path $archiveDir "$db.dump"
  if (!(Test-Path $dumpPath)) { throw "Missing backup archive for $db" }
}
Write-Host "  [PASS] All 8 database .dump archives and manifest.sha256 created."

# 2. Seed temporary DB, backup, restore to separate temp DB, verify data equality, never touch existing DBs
try {
  docker exec vitlojas-postgres psql -U $pgUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $srcDb;" -c "DROP DATABASE IF EXISTS $dstDb;" -c "CREATE DATABASE $srcDb;" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed creating temp DB $srcDb" }

  @"
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE TABLE backup_probe (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  label TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL
);
INSERT INTO backup_probe (label, amount) VALUES ('booking-alpha', 450.00), ('settlement-beta', 320.50);
"@ | docker exec -i vitlojas-postgres psql -U $pgUser -d $srcDb -v ON_ERROR_STOP=1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed seeding temp DB $srcDb" }

  $tmpRoundtripDir = & "d:\Healthcare\infra\postgres\backup-all.ps1" -BackupRoot $tmpBackupRoot -Databases @($srcDb)
  $roundtripDir = ($tmpRoundtripDir | Select-Object -Last 1).Trim()

  # Negative safety check: restore-all.ps1 must refuse overwriting protected db_identity without -ConfirmFullRestore
  $blockedProtected = $false
  try {
    & "d:\Healthcare\infra\postgres\restore-all.ps1" -BackupDir $roundtripDir -SourceDatabase $srcDb -TargetDatabase "db_identity" | Out-Null
  } catch {
    $blockedProtected = $true
  }
  if (-not $blockedProtected) {
    throw "Safety check failed: restore-all.ps1 allowed overwriting protected DB without -ConfirmFullRestore"
  }
  Write-Host "  [PASS] Protected database overwrite guard triggered cleanly."

  # Restore into separate empty temporary database
  & "d:\Healthcare\infra\postgres\restore-all.ps1" -BackupDir $roundtripDir -SourceDatabase $srcDb -TargetDatabase $dstDb -CreateTargetIfMissing
  if ($LASTEXITCODE -ne 0) { throw "Restore into $dstDb failed" }

  $rowCount = (docker exec vitlojas-postgres psql -U $pgUser -d $dstDb -tAc "SELECT COUNT(*) FROM backup_probe;").Trim()
  $sumAmt = (docker exec vitlojas-postgres psql -U $pgUser -d $dstDb -tAc "SELECT COALESCE(SUM(amount),0)::text FROM backup_probe;").Trim()
  if ($rowCount -ne "2" -or $sumAmt -ne "770.50") {
    throw "Restored data mismatch: rows=$rowCount sum=$sumAmt"
  }
  Write-Host "  [PASS] Temporary DB backup -> SHA-256 verify -> pg_restore verified (rows=$rowCount, sum=$sumAmt)."
} finally {
  docker exec vitlojas-postgres psql -U $pgUser -d postgres -c "DROP DATABASE IF EXISTS $srcDb;" -c "DROP DATABASE IF EXISTS $dstDb;" | Out-Null
  if (Test-Path $tmpBackupRoot) {
    Remove-Item -Recurse -Force $tmpBackupRoot
  }
}

Write-Host "`n[STEP 2 COMPLETE] Backup and restore scripts verified cleanly with zero modifications to existing DBs."

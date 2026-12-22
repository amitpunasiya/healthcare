param(
  [string]$BackupRoot = "d:\Healthcare\backups\postgres\pre-etl",
  [switch]$SkipBaseline
)

$ErrorActionPreference = "Stop"

Write-Host "=== VITLOJAS PRE-ETL BACKUP & SAFETY CHECK ==="

# 1. Snapshot all 8 PostgreSQL databases with SHA-256 manifest
$archiveResult = & "d:\Healthcare\infra\postgres\backup-all.ps1" -BackupRoot $BackupRoot
$archiveDir = ($archiveResult | Select-Object -Last 1).Trim()

Write-Host "[PRE-ETL] PostgreSQL 8-DB archive saved at: $archiveDir"

# 2. Capture read-only MongoDB baseline counts + financial SUMs (optional if MONGODB_URI configured)
if (-not $SkipBaseline -and $env:MONGODB_URI) {
  Write-Host "[PRE-ETL] Capturing read-only MongoDB baseline snapshot..."
  $baselineFile = Join-Path $archiveDir "mongo-baseline-reconcile.txt"
  npm --prefix "d:\Healthcare\infra\migrations" run reconcile -- --baseline-only | Out-File -FilePath $baselineFile -Encoding utf8
  if ($LASTEXITCODE -ne 0) {
    throw "MongoDB read-only baseline check failed."
  }
  Write-Host "[PRE-ETL] Baseline report saved at: $baselineFile"
} elseif (-not $SkipBaseline) {
  Write-Host "[PRE-ETL] Skipping live Mongo baseline (MONGODB_URI not set in current shell; backend/.env will be read if running migrate/reconcile directly)."
}

Write-Host ""
Write-Host "============================================================"
Write-Host " PRE-ETL SNAPSHOT READY"
Write-Host " Rollback Command (if ever needed):"
Write-Host "   powershell -File d:\Healthcare\infra\postgres\restore-all.ps1 -BackupDir `"$archiveDir`" -ConfirmFullRestore"
Write-Host "============================================================"
$archiveDir

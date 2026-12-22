param(
  [string]$BackupRoot = "d:\Healthcare\backups\postgres",
  [string]$ContainerName = $(if ($env:PG_CONTAINER) { $env:PG_CONTAINER } else { "vitlojas-postgres" }),
  [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "vitlojas_postgres_admin" }),
  [string[]]$Databases = @(
    "db_identity",
    "db_directory",
    "db_catalog",
    "db_booking",
    "db_payment",
    "db_media",
    "db_notification",
    "db_compliance"
  )
)

$ErrorActionPreference = "Stop"

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targetDir = Join-Path $BackupRoot $timestamp
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

Write-Host "[PG-BACKUP] Backing up $($Databases.Count) databases from '$ContainerName' into '$targetDir'..."

$manifestLines = @()

foreach ($db in $Databases) {
  $dumpFile = Join-Path $targetDir "$db.dump"
  docker exec $ContainerName pg_dump -U $PostgresUser -Fc --no-owner --no-acl -d $db -f "/tmp/$db.dump"
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed for database '$db'"
  }

  docker cp "${ContainerName}:/tmp/$db.dump" $dumpFile | Out-Null
  $cpExit = $LASTEXITCODE
  docker exec $ContainerName rm -f "/tmp/$db.dump" | Out-Null
  if ($cpExit -ne 0 -or !(Test-Path $dumpFile)) {
    throw "Failed to copy dump archive for '$db' out of container"
  }

  $hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
  $size = (Get-Item $dumpFile).Length
  $manifestLines += "$hash  $db.dump"
  Write-Host "  [OK] $db -> $db.dump ($size bytes, sha256=$($hash.Substring(0, 12))...)"
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText((Join-Path $targetDir "manifest.sha256"), (($manifestLines -join "`n") + "`n"), $utf8NoBom)

Write-Host "[PG-BACKUP COMPLETE] Archive directory: $targetDir"
$targetDir

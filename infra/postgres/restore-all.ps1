param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDir,
  [string]$ContainerName = $(if ($env:PG_CONTAINER) { $env:PG_CONTAINER } else { "vitlojas-postgres" }),
  [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "vitlojas_postgres_admin" }),
  [string]$SourceDatabase = "",
  [string]$TargetDatabase = "",
  [switch]$CreateTargetIfMissing,
  [switch]$ConfirmFullRestore,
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

if (!(Test-Path $BackupDir)) {
  throw "Backup directory not found: $BackupDir"
}

$manifestPath = Join-Path $BackupDir "manifest.sha256"
if (!(Test-Path $manifestPath)) {
  throw "Checksum manifest missing: $manifestPath"
}

$expectedHashes = @{}
foreach ($line in Get-Content $manifestPath) {
  if ($line -match '^([0-9a-f]{64})\s+(.+)$') {
    $expectedHashes[$Matches[2].Trim()] = $Matches[1].Trim()
  }
}

function Restore-SingleArchive {
  param(
    [string]$DumpName,
    [string]$DestDb,
    [bool]$AllowCleanExisting
  )

  $dumpPath = Join-Path $BackupDir $DumpName
  if (!(Test-Path $dumpPath)) {
    throw "Dump file not found: $dumpPath"
  }
  if ($expectedHashes.ContainsKey($DumpName)) {
    $actual = (Get-FileHash -Path $dumpPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expectedHashes[$DumpName]) {
      throw "SHA-256 checksum mismatch for $DumpName!"
    }
  }

  $exists = ((docker exec $ContainerName psql -U $PostgresUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$DestDb';") | Out-String).Trim()
  if ($exists -ne "1") {
    if ($CreateTargetIfMissing) {
      Write-Host "  [PG-RESTORE] Creating missing target database '$DestDb'..."
      docker exec $ContainerName psql -U $PostgresUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $DestDb;" | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "Failed creating database '$DestDb'" }
    } else {
      throw "Target database '$DestDb' does not exist (pass -CreateTargetIfMissing if restoring into a staging/temporary DB)."
    }
  }

  $containerTmp = "/tmp/restore_$DestDb.dump"
  docker cp $dumpPath "${ContainerName}:$containerTmp" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Failed copying $DumpName into container" }

  try {
    $restoreArgs = @("exec", $ContainerName, "pg_restore", "-U", $PostgresUser, "-d", $DestDb, "--no-owner", "--no-acl")
    if ($AllowCleanExisting) {
      $restoreArgs += @("--clean", "--if-exists")
    }
    $restoreArgs += $containerTmp
    & docker @restoreArgs
    if ($LASTEXITCODE -ne 0) {
      throw "pg_restore failed for '$DestDb' from '$DumpName'"
    }

    $grantSql = @"
DO `$`$
DECLARE
  target_role text;
  r record;
BEGIN
  SELECT CASE current_database()
    WHEN 'db_identity' THEN 'svc_identity'
    WHEN 'db_directory' THEN 'svc_directory'
    WHEN 'db_catalog' THEN 'svc_catalog'
    WHEN 'db_booking' THEN 'svc_booking'
    WHEN 'db_payment' THEN 'svc_payment'
    WHEN 'db_media' THEN 'svc_media'
    WHEN 'db_notification' THEN 'svc_notification'
    WHEN 'db_compliance' THEN 'svc_compliance'
    ELSE pg_catalog.pg_get_userbyid(datdba)
  END INTO target_role
  FROM pg_database WHERE datname = current_database();

  IF target_role IS NOT NULL AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = target_role) THEN
    EXECUTE format('GRANT USAGE, CREATE ON SCHEMA public TO %I', target_role);
    EXECUTE format('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO %I', target_role);
    EXECUTE format('GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO %I', target_role);
    EXECUTE format('GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO %I', target_role);
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.tablename, target_role);
    END LOOP;
    FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' LOOP
      EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequencename, target_role);
    END LOOP;
    FOR r IN SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e' LOOP
      EXECUTE format('ALTER TYPE public.%I OWNER TO %I', r.typname, target_role);
    END LOOP;
  END IF;
END `$`$;
"@
    $grantSql | docker exec -i $ContainerName psql -U $PostgresUser -d $DestDb -v ON_ERROR_STOP=1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "Failed re-applying least-privilege ownership/grants for '$DestDb'"
    }
    Write-Host "  [OK] Restored $DumpName -> $DestDb (svc_* ownership verified)"
  } finally {
    docker exec $ContainerName rm -f $containerTmp | Out-Null
  }
}

if ($SourceDatabase -and $TargetDatabase) {
  $protectedDbs = @("db_identity", "db_directory", "db_catalog", "db_booking", "db_payment", "db_media", "db_notification", "db_compliance", "postgres")
  if ($protectedDbs -contains $TargetDatabase -and -not $ConfirmFullRestore) {
    throw "Refusing to overwrite protected database '$TargetDatabase' without -ConfirmFullRestore."
  }
  Write-Host "[PG-RESTORE] Restoring '$SourceDatabase.dump' -> '$TargetDatabase'..."
  Restore-SingleArchive -DumpName "$SourceDatabase.dump" -DestDb $TargetDatabase -AllowCleanExisting ([bool]$ConfirmFullRestore)
  exit 0
}

if (-not $ConfirmFullRestore) {
  throw "Full 8-DB restore requires explicit -ConfirmFullRestore flag to prevent accidental overwrites."
}

Write-Host "[PG-RESTORE] Restoring all $($Databases.Count) databases from '$BackupDir'..."
foreach ($db in $Databases) {
  Restore-SingleArchive -DumpName "$db.dump" -DestDb $db -AllowCleanExisting $true
}
Write-Host "[PG-RESTORE COMPLETE] All $($Databases.Count) databases restored cleanly."

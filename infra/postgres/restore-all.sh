#!/bin/bash
set -euo pipefail
export MSYS_NO_PATHCONV=1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_DIR="${1:?Usage: restore-all.sh <backup_dir> [--confirm-full-restore | --single <src_db> <target_db>]}"
MODE="${2:-}"
CONTAINER_NAME="${PG_CONTAINER:-vitlojas-postgres}"

if [ -z "${POSTGRES_USER:-}" ] && [ -f "${REPO_ROOT}/.env" ]; then
  ENV_PG_USER="$(grep -E '^POSTGRES_USER=' "${REPO_ROOT}/.env" | tail -n1 | cut -d'=' -f2- | tr -d '\r\"'\''' || true)"
  POSTGRES_USER="${ENV_PG_USER:-}"
fi
PG_USER="${POSTGRES_USER:-vitlojas_postgres_admin}"

DATABASES=(
  db_identity
  db_directory
  db_catalog
  db_booking
  db_payment
  db_media
  db_notification
  db_compliance
)

if [ ! -d "${BACKUP_DIR}" ]; then
  echo "[PG-RESTORE ERROR] Backup directory not found: ${BACKUP_DIR}" >&2
  exit 1
fi

if [ -f "${BACKUP_DIR}/manifest.sha256" ]; then
  echo "[PG-RESTORE] Verifying SHA-256 checksums in ${BACKUP_DIR}/manifest.sha256..."
  (cd "${BACKUP_DIR}" && sha256sum -c manifest.sha256)
fi

restore_one() {
  local src_db="$1"
  local dest_db="$2"
  local clean_flag="$3"
  local dump_file="${BACKUP_DIR}/${src_db}.dump"

  if [ ! -f "${dump_file}" ]; then
    echo "[PG-RESTORE ERROR] Dump archive missing: ${dump_file}" >&2
    exit 1
  fi

  docker cp "${dump_file}" "${CONTAINER_NAME}:/tmp/restore_${dest_db}.dump"
  if [ "${clean_flag}" = "true" ]; then
    docker exec "${CONTAINER_NAME}" pg_restore -U "${PG_USER}" -d "${dest_db}" --no-owner --no-acl --clean --if-exists "/tmp/restore_${dest_db}.dump"
  else
    docker exec "${CONTAINER_NAME}" pg_restore -U "${PG_USER}" -d "${dest_db}" --no-owner --no-acl "/tmp/restore_${dest_db}.dump"
  fi
  docker exec "${CONTAINER_NAME}" rm -f "/tmp/restore_${dest_db}.dump"
  echo "  [OK] Restored ${src_db}.dump -> ${dest_db}"
}

if [ "${MODE}" = "--single" ]; then
  SRC_DB="${3:?Missing source db}"
  DEST_DB="${4:?Missing target db}"
  docker exec "${CONTAINER_NAME}" psql -U "${PG_USER}" -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DEST_DB};" || true
  restore_one "${SRC_DB}" "${DEST_DB}" "false"
  exit 0
fi

if [ "${MODE}" != "--confirm-full-restore" ]; then
  echo "Refusing full restore without --confirm-full-restore" >&2
  exit 1
fi

for db in "${DATABASES[@]}"; do
  restore_one "${db}" "${db}" "true"
done
echo "[PG-RESTORE COMPLETE] All 8 databases restored cleanly."

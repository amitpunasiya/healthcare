#!/bin/bash
set -euo pipefail
export MSYS_NO_PATHCONV=1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKUP_ROOT="${1:-${REPO_ROOT}/backups/postgres}"
CONTAINER_NAME="${PG_CONTAINER:-vitlojas-postgres}"

if [ -z "${POSTGRES_USER:-}" ] && [ -f "${REPO_ROOT}/.env" ]; then
  ENV_PG_USER="$(grep -E '^POSTGRES_USER=' "${REPO_ROOT}/.env" | tail -n1 | cut -d'=' -f2- | tr -d '\r\"'\''' || true)"
  POSTGRES_USER="${ENV_PG_USER:-}"
fi
PG_USER="${POSTGRES_USER:-vitlojas_postgres_admin}"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
mkdir -p "${TARGET_DIR}"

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

echo "[PG-BACKUP] Backing up 8 databases from '${CONTAINER_NAME}' into '${TARGET_DIR}'..."
: > "${TARGET_DIR}/manifest.sha256"

for db in "${DATABASES[@]}"; do
  docker exec "${CONTAINER_NAME}" pg_dump -U "${PG_USER}" -Fc --no-owner --no-acl -d "${db}" -f "/tmp/${db}.dump"
  docker cp "${CONTAINER_NAME}:/tmp/${db}.dump" "${TARGET_DIR}/${db}.dump"
  docker exec "${CONTAINER_NAME}" rm -f "/tmp/${db}.dump"
  (cd "${TARGET_DIR}" && sha256sum "${db}.dump") >> "${TARGET_DIR}/manifest.sha256"
  echo "  [OK] ${db}.dump"
done

(cd "${TARGET_DIR}" && sha256sum -c manifest.sha256 >/dev/null)
echo "[PG-BACKUP COMPLETE] Verified 8/8 SHA-256 checksums in ${TARGET_DIR}"

#!/bin/bash
set -e
set -u

# Vitlojas PostgreSQL 16 Multi-Database Provisioning Script
# Creates 8 isolated logical databases with independent least-privilege service roles.
# Executed automatically by postgres:16-alpine /docker-entrypoint-initdb.d/

provision_service_db() {
  local db_name="$1"
  local role_name="$2"
  local role_password="$3"

  echo "[PG-INIT] Provisioning role '${role_name}' and database '${db_name}'..."

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    DO \$\$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${role_name}') THEN
        CREATE ROLE ${role_name} WITH LOGIN PASSWORD '${role_password}' NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT;
      ELSE
        ALTER ROLE ${role_name} WITH PASSWORD '${role_password}';
      END IF;
    END
    \$\$;

    SELECT 'CREATE DATABASE ${db_name} OWNER ${role_name}'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${db_name}')\gexec

    REVOKE ALL ON DATABASE ${db_name} FROM PUBLIC;
    GRANT CONNECT, TEMPORARY ON DATABASE ${db_name} TO ${role_name};
EOSQL

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "${db_name}" <<-EOSQL
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    ALTER SCHEMA public OWNER TO ${role_name};
    GRANT USAGE, CREATE ON SCHEMA public TO ${role_name};
EOSQL
}

provision_service_db "db_identity"     "svc_identity"     "${IDENTITY_DB_PASSWORD:-vitlojas_identity_dev_pw}"
provision_service_db "db_directory"    "svc_directory"    "${DIRECTORY_DB_PASSWORD:-vitlojas_directory_dev_pw}"
provision_service_db "db_catalog"      "svc_catalog"      "${CATALOG_DB_PASSWORD:-vitlojas_catalog_dev_pw}"
provision_service_db "db_booking"      "svc_booking"      "${BOOKING_DB_PASSWORD:-vitlojas_booking_dev_pw}"
provision_service_db "db_payment"      "svc_payment"      "${PAYMENT_DB_PASSWORD:-vitlojas_payment_dev_pw}"
provision_service_db "db_media"        "svc_media"        "${MEDIA_DB_PASSWORD:-vitlojas_media_dev_pw}"
provision_service_db "db_notification" "svc_notification" "${NOTIFICATION_DB_PASSWORD:-vitlojas_notification_dev_pw}"
provision_service_db "db_compliance"   "svc_compliance"   "${COMPLIANCE_DB_PASSWORD:-vitlojas_compliance_dev_pw}"

echo "[PG-INIT] All 8 isolated Vitlojas service databases provisioned successfully."

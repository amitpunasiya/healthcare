#!/bin/bash
set -euo pipefail
export MSYS_NO_PATHCONV=1

# ==============================================================================
# Vitlojas Universal Production Deployment & Verification Helper (Provider-Agnostic)
# Supports any Docker-enabled Linux host (Ubuntu, Debian, Alma/Rocky, Amazon Linux)
# across Cloud VPS, Dedicated VPS, or Managed Cloud VMs.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/.env}"
CMD="${1:---help}"
CONFIRM="${2:-}"

require_tools() {
  for bin in docker node openssl; do
    if ! command -v "${bin}" >/dev/null 2>&1; then
      echo "[ERROR] Missing required binary: ${bin}" >&2
      exit 1
    fi
  done
  if ! docker compose version >/dev/null 2>&1; then
    echo "[ERROR] Docker Compose v2 plugin ('docker compose') is required." >&2
    exit 1
  fi
}

check_config() {
  require_tools
  local target_env="${1:-${REPO_ROOT}/.env.production.example}"
  if [ ! -f "${target_env}" ]; then
    echo "[ERROR] Env file not found: ${target_env}" >&2
    exit 1
  fi
  echo "[CONFIG] Validating docker-compose.yml + docker-compose.prod.yml against ${target_env}..."
  (
    cd "${REPO_ROOT}"
    docker compose --env-file "${target_env}" -f docker-compose.yml -f docker-compose.prod.yml config --quiet
  )
  echo "[CONFIG PASS] Docker Compose production manifest validated cleanly."
}

run_preflight() {
  require_tools
  echo "[PREFLIGHT] Checking host environment and security posture..."

  if [ ! -f "${ENV_FILE}" ]; then
    echo "[PREFLIGHT FAIL] Missing production env file at ${ENV_FILE}." >&2
    echo "  Create it from ${REPO_ROOT}/.env.production.example with 'chmod 600 .env'." >&2
    exit 2
  fi

  node "${REPO_ROOT}/infra/scripts/validate-prod-env.mjs" --env-file "${ENV_FILE}"

  if ! grep -Eq '^\s*deny all;' "${REPO_ROOT}/infra/nginx/admin-allowlist.conf"; then
    echo "[PREFLIGHT FAIL] infra/nginx/admin-allowlist.conf MUST contain 'deny all;'." >&2
    exit 1
  fi

  local certs_dir
  certs_dir="$(grep -E '^TLS_CERTS_DIR=' "${ENV_FILE}" | tail -n1 | cut -d'=' -f2- | tr -d '\r\"'\''' || true)"
  certs_dir="${certs_dir:-/etc/letsencrypt/live/vitlojas.com}"
  if [ -f "${certs_dir}/fullchain.pem" ] && [ -f "${certs_dir}/privkey.pem" ]; then
    openssl x509 -in "${certs_dir}/fullchain.pem" -noout -checkend 604800 >/dev/null
    echo "[PREFLIGHT OK] TLS certificate valid (> 7 days remaining) at ${certs_dir}."
  else
    echo "[PREFLIGHT WARN] TLS cert pair not found at ${certs_dir}; run infra/nginx/setup-tls.sh before starting nginx."
  fi

  check_config "${ENV_FILE}"
  echo "[PREFLIGHT PASS] All universal host prerequisites validated."
}

run_internal_health() {
  require_tools
  echo "[HEALTH] Verifying internal Docker service endpoints & RabbitMQ DLQ depth..."
  local services=(
    "vitlojas-identity-service:4001/health"
    "vitlojas-directory-service:4002/health"
    "vitlojas-catalog-pricing-service:4003/health"
    "vitlojas-booking-dispatch-service:4004/health"
    "vitlojas-payment-ledger-service:4005/health"
    "vitlojas-media-document-service:4006/health"
    "vitlojas-notification-realtime-service:4007/health"
    "vitlojas-compliance-support-service:4008/health"
    "vitlojas-api-gateway:5000/api/v1/health"
  )
  for entry in "${services[@]}"; do
    local cname="${entry%%:*}"
    local path="${entry#*:}"
    docker exec "${cname}" wget -qO- "http://127.0.0.1:${path}" >/dev/null
    echo "  [OK] ${cname} healthy"
  done
  docker exec vitlojas-nginx wget -qO- http://127.0.0.1/nginx-health >/dev/null
  echo "  [OK] vitlojas-nginx healthy"
  docker exec vitlojas-rabbitmq rabbitmqctl list_queues name messages consumers
}

run_deploy() {
  if [ "${CONFIRM}" != "--confirm-production" ]; then
    echo "Refusing deployment without explicit '--confirm-production' flag." >&2
    exit 1
  fi
  run_preflight
  echo "[DEPLOY] Building & starting production containers (excluding dev-only RustFS)..."
  (
    cd "${REPO_ROOT}"
    docker compose --env-file "${ENV_FILE}" -f docker-compose.yml -f docker-compose.prod.yml up -d --build
  )
  echo "[DEPLOY] Waiting 10s for container readiness before internal health checks..."
  sleep 10
  run_internal_health
}

case "${CMD}" in
  --config-check)
    check_config "${2:-${REPO_ROOT}/.env.production.example}"
    ;;
  --preflight)
    run_preflight
    ;;
  --backup)
    bash "${REPO_ROOT}/infra/postgres/backup-all.sh" "${2:-}"
    ;;
  --health)
    run_internal_health
    ;;
  --deploy)
    run_deploy
    ;;
  --help|*)
    cat <<'EOF'
Vitlojas Universal Production Helper (Provider-Agnostic)

Usage:
  bash infra/scripts/deploy-universal.sh --config-check [env-file]   Validate Compose prod config (non-destructive)
  bash infra/scripts/deploy-universal.sh --preflight                 Validate host tools, .env, TLS certs, allowlist & Compose
  bash infra/scripts/deploy-universal.sh --backup [target-dir]       Run 8-database pg_dump backup with SHA-256 verification
  bash infra/scripts/deploy-universal.sh --health                    Probe all 8 microservices, Gateway, Nginx & RabbitMQ queues
  bash infra/scripts/deploy-universal.sh --deploy --confirm-production
                                                                     Build & start full 14-container production stack
EOF
    ;;
esac

#!/bin/bash
set -euo pipefail

# Vitlojas Production SSL/TLS Provisioning & Verification Helper
DOMAIN="${1:-vitlojas.com}"
EMAIL="${2:-ops@vitlojas.com}"
CERTS_TARGET="${TLS_CERTS_DIR:-/etc/letsencrypt/live/${DOMAIN}}"

echo "[TLS] Validating TLS configuration for ${DOMAIN}..."

if ! command -v openssl >/dev/null 2>&1; then
  echo "[TLS ERROR] openssl is required." >&2
  exit 1
fi

if [ ! -f "${CERTS_TARGET}/fullchain.pem" ] || [ ! -f "${CERTS_TARGET}/privkey.pem" ]; then
  if command -v certbot >/dev/null 2>&1; then
    echo "[TLS] Obtaining Let's Encrypt certificate for ${DOMAIN} via standalone challenge..."
    certbot certonly --standalone -n --agree-tos -m "${EMAIL}" -d "${DOMAIN}" -d "www.${DOMAIN}"
  else
    echo "[TLS BLOCKED] Certificates not found at ${CERTS_TARGET} and certbot is not installed." >&2
    exit 2
  fi
fi

chmod 600 "${CERTS_TARGET}/privkey.pem"
openssl x509 -in "${CERTS_TARGET}/fullchain.pem" -noout -subject -issuer -dates -checkend 2592000
CERT_PUB=$(openssl x509 -in "${CERTS_TARGET}/fullchain.pem" -pubkey -noout | openssl sha256)
KEY_PUB=$(openssl pkey -in "${CERTS_TARGET}/privkey.pem" -pubout | openssl sha256)
if [ "${CERT_PUB}" != "${KEY_PUB}" ]; then
  echo "[TLS ERROR] fullchain.pem public key does not match privkey.pem!" >&2
  exit 1
fi
echo "[TLS PASS] Certificate/private key pair matches cleanly and has >= 30 days validity."

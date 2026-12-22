param(
  [string]$CertsDir = $(if ($env:TLS_CERTS_DIR) { $env:TLS_CERTS_DIR } else { "d:\Healthcare\infra\nginx\certs" })
)

$ErrorActionPreference = "Stop"

$fullchain = Join-Path $CertsDir "fullchain.pem"
$privkey = Join-Path $CertsDir "privkey.pem"

if (!(Test-Path $fullchain) -or !(Test-Path $privkey)) {
  Write-Host "[TLS BLOCKED] Production CA certificates not yet placed at '$CertsDir' (expected fullchain.pem and privkey.pem)."
  exit 2
}

& openssl x509 -in $fullchain -noout -subject -issuer -dates -checkend 2592000
if ($LASTEXITCODE -ne 0) {
  throw "Certificate expiry check (<30 days) or x509 parse failed."
}

$certPub = (& openssl x509 -in $fullchain -pubkey -noout | & openssl sha256) | Out-String
$keyPub = (& openssl pkey -in $privkey -pubout | & openssl sha256) | Out-String
if ($certPub.Trim() -ne $keyPub.Trim()) {
  throw "Certificate public key does NOT match private key!"
}

Write-Host "[TLS PASS] Verified valid CA certificate/keypair in '$CertsDir'."

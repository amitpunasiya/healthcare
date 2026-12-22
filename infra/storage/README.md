# Vitlojas Object Storage Configuration (RustFS Dev / AWS S3 Production)

## Architecture Overview
- **Local Development:** Uses **RustFS** (`rustfs/rustfs:latest`, Apache 2.0, AWS S3 API compatible) on port `9000` (S3 API) and `9001` (Console, bound loopback-only in `docker-compose.dev.yml`).
- **Production (`docker-compose.prod.yml`):** Disables `rustfs` and `storage-init` (`dev-only` profile) and points `media-document-service` directly to **AWS S3 Mumbai (`ap-south-1`)** at `https://s3.ap-south-1.amazonaws.com` with virtual-hosted-style addressing (`S3_FORCE_PATH_STYLE=false`).
- **Private Buckets Preserved:**
  - `vitlojas-documents` (Provider/Lab/Employee KYC documents & profile photos)
  - `vitlojas-reports` (Diagnostic medical reports)

## Bucket Initialization (`init-buckets.mjs`)
Instead of `minio/mc`, `storage-init` executes `init-buckets.mjs` using `@aws-sdk/client-s3`:
1. Retries cleanly until RustFS S3 endpoint responds.
2. Checks `HeadBucket` and calls `CreateBucket` only if missing (idempotent).
3. Enforces private bucket posture via `PutPublicAccessBlock` (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets` = `true`) and `PutBucketAcl` (`private`), gracefully handling S3 servers where optional subresources return `501 NotImplemented`.
4. Enables bucket object versioning (`PutBucketVersioning` = `Enabled`).
5. Never logs access keys or secret keys.

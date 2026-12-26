import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PLACEHOLDER_RE = /(REPLACE_WITH_|change_me|dev_jwt_secret|dev_internal_secret|_dev_pw|_dev_secret|example\.com|vitlojas_rustfs_dev_secret|AKIAVITLOJASDRYRUN)/i;

const REQUIRED_PROD_RULES = [
  { key: 'NODE_ENV', exact: 'production', secret: false },
  { key: 'POSTGRES_USER', minLen: 3, secret: false },
  { key: 'POSTGRES_PASSWORD', minLen: 16, secret: true },
  { key: 'IDENTITY_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'DIRECTORY_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'CATALOG_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'BOOKING_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'PAYMENT_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'MEDIA_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'NOTIFICATION_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'COMPLIANCE_DB_PASSWORD', minLen: 16, secret: true },
  { key: 'REDIS_PASSWORD', minLen: 16, secret: true },
  { key: 'RABBITMQ_DEFAULT_USER', minLen: 3, secret: false },
  { key: 'RABBITMQ_DEFAULT_PASS', minLen: 16, secret: true },
  { key: 'JWT_SECRET', minLen: 32, secret: true },
  { key: 'INTERNAL_SERVICE_SECRET', minLen: 16, secret: true },
  { key: 'CORS_ORIGIN', check: 'httpsList', secret: false },
  { key: 'S3_REGION', exact: 'ap-south-1', secret: false, unlessStoragePostgres: true },
  { key: 'S3_ENDPOINT', exact: 'https://s3.ap-south-1.amazonaws.com', secret: false, unlessStoragePostgres: true },
  { key: 'S3_FORCE_PATH_STYLE', exact: 'false', secret: false, unlessStoragePostgres: true },
  { key: 'AWS_S3_ACCESS_KEY_ID', minLen: 16, secret: true, unlessStoragePostgres: true },
  { key: 'AWS_S3_SECRET_ACCESS_KEY', minLen: 20, secret: true, unlessStoragePostgres: true },
  { key: 'S3_BUCKET_DOCUMENTS', minLen: 3, secret: false, unlessStoragePostgres: true },
  { key: 'S3_BUCKET_REPORTS', minLen: 3, secret: false, unlessStoragePostgres: true },
  { key: 'RAZORPAY_KEY_ID', check: 'razorpayLiveKey', secret: true },
  { key: 'RAZORPAY_KEY_SECRET', minLen: 16, secret: true },
  { key: 'RAZORPAY_WEBHOOK_SECRET', minLen: 16, secret: true },
  { key: 'BLACKSMS_API_KEY', minLen: 10, secret: true },
  { key: 'BLACKSMS_SENDER_ID', minLen: 3, secret: false },
  { key: 'BLACKSMS_BASE_URL', check: 'httpsUrl', secret: false },
  { key: 'AWS_SES_REGION', minLen: 6, secret: false, whenFlag: 'SES_ENABLED' },
  { key: 'AWS_SES_ACCESS_KEY_ID', minLen: 16, secret: true, whenFlag: 'SES_ENABLED' },
  { key: 'AWS_SES_SECRET_ACCESS_KEY', minLen: 20, secret: true, whenFlag: 'SES_ENABLED' },
  { key: 'SES_FROM_EMAIL', check: 'email', secret: false, whenFlag: 'SES_ENABLED' },
  { key: 'FIREBASE_PROJECT_ID', minLen: 4, secret: false, whenFlag: 'FCM_ENABLED' },
  { key: 'FIREBASE_CLIENT_EMAIL', check: 'email', secret: false, whenFlag: 'FCM_ENABLED' },
  { key: 'FIREBASE_PRIVATE_KEY', check: 'pemPrivateKey', secret: true, whenFlag: 'FCM_ENABLED' },
  { key: 'VITE_API_BASE_URL', check: 'httpsUrl', secret: false },
  { key: 'EXPO_PUBLIC_API_URL', check: 'httpsUrl', secret: false },
  { key: 'TLS_CERTS_DIR', minLen: 2, secret: false },
  { key: 'ADMIN_BIND_IP', check: 'privateBindIp', secret: false },
];

export function parseEnvContent(raw) {
  const out = {};
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/**
 * Validates all required production environment variables WITHOUT returning or printing any secret values.
 */
export function validateProdEnvObject(env) {
  const results = [];
  const dbPwSet = new Set();
  const dbPwKeys = [
    'POSTGRES_PASSWORD',
    'IDENTITY_DB_PASSWORD',
    'DIRECTORY_DB_PASSWORD',
    'CATALOG_DB_PASSWORD',
    'BOOKING_DB_PASSWORD',
    'PAYMENT_DB_PASSWORD',
    'MEDIA_DB_PASSWORD',
    'NOTIFICATION_DB_PASSWORD',
    'COMPLIANCE_DB_PASSWORD',
  ];

  for (const rule of REQUIRED_PROD_RULES) {
    if (rule.whenFlag && String(env[rule.whenFlag] ?? '').trim().toLowerCase() !== 'true') {
      results.push({ key: rule.key, ok: true, reason: `skipped_${rule.whenFlag.toLowerCase()}_disabled` });
      continue;
    }
    if (
      rule.unlessStoragePostgres &&
      String(env.MEDIA_STORAGE_MODE ?? '').trim().toLowerCase() === 'postgres'
    ) {
      results.push({ key: rule.key, ok: true, reason: 'skipped_media_storage_postgres' });
      continue;
    }
    const raw = String(env[rule.key] ?? '').trim();
    let ok = true;
    let reason = 'ok';

    if (!raw) {
      ok = false;
      reason = 'missing';
    } else if (PLACEHOLDER_RE.test(raw)) {
      ok = false;
      reason = 'placeholder_detected';
    } else if (rule.exact && raw !== rule.exact) {
      ok = false;
      reason = `expected_${rule.exact}`;
    } else if (rule.minLen && raw.length < rule.minLen) {
      ok = false;
      reason = `too_short(min=${rule.minLen})`;
    } else if (rule.check === 'httpsUrl' && !/^https:\/\/[^/\s]+/i.test(raw)) {
      ok = false;
      reason = 'must_be_https_url';
    } else if (rule.check === 'httpsList') {
      const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
      if (
        items.length === 0 ||
        items.some((u) => u === '*' || !/^https:\/\/[^/\s]+$/i.test(u) || /localhost|127\.0\.0\.1/i.test(u))
      ) {
        ok = false;
        reason = 'invalid_prod_cors_origins';
      }
    } else if (rule.check === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw)) {
      ok = false;
      reason = 'invalid_email_format';
    } else if (rule.check === 'pemPrivateKey' && !raw.includes('BEGIN PRIVATE KEY')) {
      ok = false;
      reason = 'invalid_pem_private_key';
    } else if (rule.check === 'razorpayLiveKey' && !raw.startsWith('rzp_live_')) {
      ok = false;
      reason = 'must_use_rzp_live_prefix_in_prod';
    } else if (rule.check === 'privateBindIp' && raw === '0.0.0.0') {
      ok = false;
      reason = 'admin_bind_must_not_be_0.0.0.0';
    }

    if (ok && dbPwKeys.includes(rule.key)) {
      if (dbPwSet.has(raw)) {
        ok = false;
        reason = 'duplicate_db_password_reuse';
      } else {
        dbPwSet.add(raw);
      }
    }

    results.push({ key: rule.key, ok, reason });
  }

  const devBypassEnabled = String(env.DEV_OTP_BYPASS ?? '').trim().toLowerCase() === 'true';
  results.push({
    key: 'DEV_OTP_BYPASS',
    ok: !devBypassEnabled,
    reason: devBypassEnabled ? 'dev_otp_bypass_forbidden_in_prod' : 'ok',
  });

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  return {
    valid: failed.length === 0,
    total: results.length,
    passed,
    failedCount: failed.length,
    failures: failed,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const idx = process.argv.indexOf('--env-file');
  const filePath = idx >= 0 && process.argv[idx + 1] ? path.resolve(process.argv[idx + 1]) : path.resolve('.env');
  if (!fs.existsSync(filePath)) {
    console.log(JSON.stringify({ valid: false, error: `ENV_FILE_NOT_FOUND`, path: filePath }, null, 2));
    process.exit(2);
  }
  const parsed = parseEnvContent(fs.readFileSync(filePath, 'utf8'));
  const summary = validateProdEnvObject(parsed);
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.valid ? 0 : 1);
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { validateProdEnvObject } from './validate-prod-env.mjs';

function makeValidProdEnv() {
  return {
    NODE_ENV: 'production',
    POSTGRES_USER: 'vitlojas_prod_admin',
    POSTGRES_PASSWORD: 'ProdPgAdmin!92aKx#01z',
    IDENTITY_DB_PASSWORD: 'ProdIdentity!92aKx#02z',
    DIRECTORY_DB_PASSWORD: 'ProdDirectory!92aKx#03z',
    CATALOG_DB_PASSWORD: 'ProdCatalog!92aKx#04z',
    BOOKING_DB_PASSWORD: 'ProdBooking!92aKx#05z',
    PAYMENT_DB_PASSWORD: 'ProdPayment!92aKx#06z',
    MEDIA_DB_PASSWORD: 'ProdMedia!92aKx#07z',
    NOTIFICATION_DB_PASSWORD: 'ProdNotify!92aKx#08z',
    COMPLIANCE_DB_PASSWORD: 'ProdComply!92aKx#09z',
    REDIS_PASSWORD: 'ProdRedis!92aKx#10z',
    RABBITMQ_DEFAULT_USER: 'vitlojas_prod_rmq',
    RABBITMQ_DEFAULT_PASS: 'ProdRmq!92aKx#11z',
    JWT_SECRET: '9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a3928',
    INTERNAL_SERVICE_SECRET: '7c6b5a4938271605f4e3d2c1b0a98765',
    CORS_ORIGIN: 'https://vitlojas.com,https://www.vitlojas.com,https://admin.vitlojas.com',
    S3_REGION: 'ap-south-1',
    S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
    S3_FORCE_PATH_STYLE: 'false',
    AWS_S3_ACCESS_KEY_ID: 'AKIAPRODEXAMPLE1234',
    AWS_S3_SECRET_ACCESS_KEY: 'ProdS3SecretKey!92aKx#998877',
    S3_BUCKET_DOCUMENTS: 'vitlojas-documents',
    S3_BUCKET_REPORTS: 'vitlojas-reports',
    RAZORPAY_KEY_ID: 'rzp_live_1234567890abcd',
    RAZORPAY_KEY_SECRET: 'rzp_live_secret_9876543210abcd',
    RAZORPAY_WEBHOOK_SECRET: 'rzp_whsec_live_9876543210abcd',
    BLACKSMS_API_KEY: 'blacksms_live_token_12345',
    BLACKSMS_SENDER_ID: 'VITLJS',
    BLACKSMS_BASE_URL: 'https://blacksms.in/api',
    SES_ENABLED: 'true',
    AWS_SES_REGION: 'ap-south-1',
    AWS_SES_ACCESS_KEY_ID: 'AKIASESPRODKEY1234',
    AWS_SES_SECRET_ACCESS_KEY: 'ProdSesSecretKey!92aKx#998877',
    SES_FROM_EMAIL: 'no-reply@vitlojas.com',
    FCM_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'vitlojas-healthcare-prod',
    FIREBASE_CLIENT_EMAIL: 'firebase-admin@vitlojas-healthcare-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBgkqhkiG9w0BAQE\\n-----END PRIVATE KEY-----',
    VITE_API_BASE_URL: 'https://vitlojas.com/api/v1',
    EXPO_PUBLIC_API_URL: 'https://vitlojas.com/api/v1',
    TLS_CERTS_DIR: '/etc/letsencrypt/live/vitlojas.com',
    ADMIN_BIND_IP: '127.0.0.1',
  };
}

test('validateProdEnvObject accepts complete, isolated, strong production env without exposing secrets', () => {
  const res = validateProdEnvObject(makeValidProdEnv());
  assert.equal(res.valid, true);
  assert.equal(res.failedCount, 0);
  const serialized = JSON.stringify(res);
  assert.equal(serialized.includes('ProdPgAdmin'), false);
  assert.equal(serialized.includes('rzp_live_secret'), false);
});

test('validateProdEnvObject rejects test Razorpay keys, reused DB passwords, 0.0.0.0 admin bind, and placeholders', () => {
  const bad = makeValidProdEnv();
  bad.RAZORPAY_KEY_ID = 'rzp_test_1234567890abcd';
  bad.IDENTITY_DB_PASSWORD = bad.POSTGRES_PASSWORD;
  bad.ADMIN_BIND_IP = '0.0.0.0';
  bad.JWT_SECRET = 'dev_jwt_secret_change_in_prod';
  bad.CORS_ORIGIN = 'http://localhost:5173';

  const res = validateProdEnvObject(bad);
  assert.equal(res.valid, false);
  const map = new Map(res.failures.map((f) => [f.key, f.reason]));
  assert.equal(map.get('RAZORPAY_KEY_ID'), 'must_use_rzp_live_prefix_in_prod');
  assert.equal(map.get('IDENTITY_DB_PASSWORD'), 'duplicate_db_password_reuse');
  assert.equal(map.get('ADMIN_BIND_IP'), 'admin_bind_must_not_be_0.0.0.0');
  assert.equal(map.get('JWT_SECRET'), 'placeholder_detected');
  assert.equal(map.get('CORS_ORIGIN'), 'invalid_prod_cors_origins');
});

test('validateProdEnvObject allows SES and Firebase to be disabled in production while enforcing mandatory keys', () => {
  const bothDisabled = makeValidProdEnv();
  bothDisabled.SES_ENABLED = 'false';
  bothDisabled.AWS_SES_ACCESS_KEY_ID = '';
  bothDisabled.AWS_SES_SECRET_ACCESS_KEY = '';
  bothDisabled.SES_FROM_EMAIL = '';
  bothDisabled.FCM_ENABLED = 'false';
  bothDisabled.FIREBASE_PROJECT_ID = '';
  bothDisabled.FIREBASE_CLIENT_EMAIL = '';
  bothDisabled.FIREBASE_PRIVATE_KEY = '';

  const res = validateProdEnvObject(bothDisabled);
  assert.equal(res.valid, true);
  assert.equal(res.failedCount, 0);

  const missingMandatory = { ...bothDisabled, BLACKSMS_API_KEY: '', AWS_S3_ACCESS_KEY_ID: '' };
  const mandatoryRes = validateProdEnvObject(missingMandatory);
  assert.equal(mandatoryRes.valid, false);
  const map = new Map(mandatoryRes.failures.map((f) => [f.key, f.reason]));
  assert.equal(map.get('BLACKSMS_API_KEY'), 'missing');
  assert.equal(map.get('AWS_S3_ACCESS_KEY_ID'), 'missing');
});

test('validateProdEnvObject enforces SES and Firebase credentials when SES_ENABLED=true or FCM_ENABLED=true', () => {
  const bad = makeValidProdEnv();
  bad.AWS_SES_ACCESS_KEY_ID = '';
  bad.FIREBASE_PRIVATE_KEY = '';
  const res = validateProdEnvObject(bad);
  assert.equal(res.valid, false);
  const map = new Map(res.failures.map((f) => [f.key, f.reason]));
  assert.equal(map.get('AWS_SES_ACCESS_KEY_ID'), 'missing');
  assert.equal(map.get('FIREBASE_PRIVATE_KEY'), 'missing');
});

test('validateProdEnvObject allows self-hosted MEDIA_STORAGE_MODE=postgres without AWS S3 keys while keeping core secrets required', () => {
  const pgMedia = makeValidProdEnv();
  pgMedia.MEDIA_STORAGE_MODE = 'postgres';
  pgMedia.AWS_S3_ACCESS_KEY_ID = '';
  pgMedia.AWS_S3_SECRET_ACCESS_KEY = '';
  pgMedia.S3_ENDPOINT = '';
  const okRes = validateProdEnvObject(pgMedia);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.failedCount, 0);

  const missingBlackSms = { ...pgMedia, BLACKSMS_API_KEY: '' };
  const badRes = validateProdEnvObject(missingBlackSms);
  assert.equal(badRes.valid, false);
  const map = new Map(badRes.failures.map((f) => [f.key, f.reason]));
  assert.equal(map.get('BLACKSMS_API_KEY'), 'missing');

  const devBypassProd = { ...pgMedia, DEV_OTP_BYPASS: 'true' };
  const bypassRes = validateProdEnvObject(devBypassProd);
  assert.equal(bypassRes.valid, false);
  const bypassMap = new Map(bypassRes.failures.map((f) => [f.key, f.reason]));
  assert.equal(bypassMap.get('DEV_OTP_BYPASS'), 'dev_otp_bypass_forbidden_in_prod');
});

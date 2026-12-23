import assert from 'node:assert/strict';
import { loadGatewayConfig } from '../src/config';
import { validateIdentityProductionConfig } from '../../services/identity-service/src/config';
import { validateMediaProductionConfig } from '../../services/media-document-service/src/config';
import { validateNotificationProductionConfig } from '../../services/notification-realtime-service/src/config';
import { validatePaymentProductionConfig } from '../../services/payment-ledger-service/src/config';

function run() {
  console.log('\n=== PRODUCTION SECRET, CORS & EXTERNAL PROVIDER VALIDATION TESTS ===\n');

  // 1. Gateway rejects weak/placeholder secrets & wildcard CORS in production
  assert.throws(
    () =>
      loadGatewayConfig({
        nodeEnv: 'production',
        jwtSecret: 'dev_jwt_secret_change_in_prod',
        internalServiceSecret: 'valid_internal_secret_123456',
        corsOrigins: ['https://vitlojas.com'],
      }),
    /JWT_SECRET/
  );
  assert.throws(
    () =>
      loadGatewayConfig({
        nodeEnv: 'production',
        jwtSecret: 'a'.repeat(40),
        internalServiceSecret: 'valid_internal_secret_123456',
        corsOrigins: ['*'],
      }),
    /CORS_ORIGIN/
  );
  const validGw = loadGatewayConfig({
    nodeEnv: 'production',
    jwtSecret: '9d2f4e1a'.repeat(8),
    internalServiceSecret: '8c1a3f5d'.repeat(4),
    corsOrigins: ['https://vitlojas.com', 'https://admin.vitlojas.com'],
  });
  assert.equal(validGw.corsOrigins.length, 2);
  console.log('  ✓ PASS: Gateway production secret + CORS guards');

  // 2. Identity Service enforces BLACKSMS_* and FIREBASE_* in production
  assert.throws(
    () =>
      validateIdentityProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: '9d2f4e1a'.repeat(8),
        INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
        BLACKSMS_API_KEY: '',
        BLACKSMS_SENDER_ID: 'VITLJS',
      }),
    /BLACKSMS_API_KEY/
  );
  assert.throws(
    () =>
      validateIdentityProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: '9d2f4e1a'.repeat(8),
        INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
        BLACKSMS_API_KEY: 'live_blacksms_token_value',
        BLACKSMS_SENDER_ID: 'VITLJS',
        BLACKSMS_BASE_URL: 'https://blacksms.in/api',
        FCM_ENABLED: 'true',
        FIREBASE_PROJECT_ID: '',
      }),
    /FIREBASE_PROJECT_ID/
  );
  validateIdentityProductionConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
    BLACKSMS_API_KEY: 'live_blacksms_token_value',
    BLACKSMS_SENDER_ID: 'VITLJS',
    BLACKSMS_BASE_URL: 'https://blacksms.in/api',
    FCM_ENABLED: 'false',
  });
  validateIdentityProductionConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
    BLACKSMS_API_KEY: 'live_blacksms_token_value',
    BLACKSMS_SENDER_ID: 'VITLJS',
    BLACKSMS_BASE_URL: 'https://blacksms.in/api',
    FCM_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'vitlojas-prod',
    FIREBASE_CLIENT_EMAIL: 'svc@vitlojas-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----' + 'A'.repeat(40),
  });
  console.log('  ✓ PASS: Identity production BlackSMS + Firebase guards');

  // 3. Media Service enforces JWT_SECRET + HTTPS S3 Mumbai endpoint
  assert.throws(
    () =>
      validateMediaProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: '',
        INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
        S3_ACCESS_KEY: 'AKIAEXAMPLE',
        S3_SECRET_KEY: 'prod_aws_s3_secret_value_9f8e7d6c5b',
        S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
        S3_BUCKET_DOCUMENTS: 'vitlojas-documents',
        S3_BUCKET_REPORTS: 'vitlojas-reports',
      }),
    /JWT_SECRET/
  );
  assert.throws(
    () =>
      validateMediaProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: '9d2f4e1a'.repeat(8),
        INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
        S3_ACCESS_KEY: 'AKIAEXAMPLE',
        S3_SECRET_KEY: 'prod_aws_s3_secret_value_9f8e7d6c5b',
        S3_ENDPOINT: 'http://rustfs:9000',
        S3_BUCKET_DOCUMENTS: 'vitlojas-documents',
        S3_BUCKET_REPORTS: 'vitlojas-reports',
      }),
    /HTTPS/
  );
  validateMediaProductionConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
    S3_ACCESS_KEY: 'AKIAEXAMPLE',
    S3_SECRET_KEY: 'prod_aws_s3_secret_value_9f8e7d6c5b',
    S3_ENDPOINT: 'https://s3.ap-south-1.amazonaws.com',
    S3_BUCKET_DOCUMENTS: 'vitlojas-documents',
    S3_BUCKET_REPORTS: 'vitlojas-reports',
  });
  validateMediaProductionConfig({
    NODE_ENV: 'production',
    MEDIA_STORAGE_MODE: 'postgres',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
  });
  console.log('  ✓ PASS: Media Document production JWT_SECRET, AWS S3 HTTPS & Postgres storage mode guards');

  // 4. Notification Service enforces CORS_ORIGIN, BLACKSMS_*, and conditional AWS_SES_* / FIREBASE_*
  assert.throws(
    () =>
      validateNotificationProductionConfig({
        NODE_ENV: 'production',
        JWT_SECRET: '9d2f4e1a'.repeat(8),
        INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
        CORS_ORIGIN: 'https://vitlojas.com',
        BLACKSMS_API_KEY: 'live_blacksms_token_value',
        BLACKSMS_SENDER_ID: 'VITLJS',
        SES_ENABLED: 'true',
      }),
    /AWS_SES/
  );
  validateNotificationProductionConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
    CORS_ORIGIN: 'https://vitlojas.com',
    BLACKSMS_API_KEY: 'live_blacksms_token_value',
    BLACKSMS_SENDER_ID: 'VITLJS',
    SES_ENABLED: 'false',
    FCM_ENABLED: 'false',
  });
  validateNotificationProductionConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9d2f4e1a'.repeat(8),
    INTERNAL_SERVICE_SECRET: '8c1a3f5d'.repeat(4),
    CORS_ORIGIN: 'https://vitlojas.com',
    BLACKSMS_API_KEY: 'live_blacksms_token_value',
    BLACKSMS_SENDER_ID: 'VITLJS',
    SES_ENABLED: 'true',
    AWS_SES_REGION: 'ap-south-1',
    AWS_SES_ACCESS_KEY_ID: 'AKIASESEXAMPLE',
    AWS_SES_SECRET_ACCESS_KEY: 'prod_aws_ses_secret_key_9f8e7d6c5b',
    SES_FROM_EMAIL: 'no-reply@vitlojas.com',
    FCM_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'vitlojas-prod',
    FIREBASE_CLIENT_EMAIL: 'svc@vitlojas-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----' + 'A'.repeat(40),
  });
  console.log('  ✓ PASS: Notification production CORS + BlackSMS + AWS SES + Firebase guards');

  // 5. Payment Service enforces Razorpay keys in production
  assert.throws(() => validatePaymentProductionConfig({ NODE_ENV: 'production' }), /RAZORPAY/);
  console.log('  ✓ PASS: Payment production Razorpay key guards');
}

run();

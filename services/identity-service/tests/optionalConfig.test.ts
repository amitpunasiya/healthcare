import assert from 'node:assert/strict';
import { validateIdentityProductionConfig } from '../src/config';

const baseProdEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: '9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a3928',
  INTERNAL_SERVICE_SECRET: '7c6b5a4938271605f4e3d2c1b0a98765',
  BLACKSMS_API_KEY: 'blacksms_live_token_12345',
  BLACKSMS_SENDER_ID: 'VITLJS',
  BLACKSMS_BASE_URL: 'https://blacksms.in/api',
};

// 1. Firebase disabled (FCM_ENABLED=false / omitted): starts cleanly without Firebase credentials
assert.doesNotThrow(() => validateIdentityProductionConfig({ ...baseProdEnv, FCM_ENABLED: 'false' }));
assert.doesNotThrow(() => validateIdentityProductionConfig({ ...baseProdEnv }));

// 2. Firebase enabled (FCM_ENABLED=true): requires Firebase credentials, succeeds when valid
assert.throws(
  () => validateIdentityProductionConfig({ ...baseProdEnv, FCM_ENABLED: 'true' }),
  /FIREBASE_PROJECT_ID/
);
assert.doesNotThrow(() =>
  validateIdentityProductionConfig({
    ...baseProdEnv,
    FCM_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'vitlojas-healthcare-prod',
    FIREBASE_CLIENT_EMAIL: 'firebase-admin@vitlojas-healthcare-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQE\n-----END PRIVATE KEY-----',
  })
);

// 3. Mandatory BlackSMS / JWT still fail when missing
assert.throws(
  () => validateIdentityProductionConfig({ ...baseProdEnv, BLACKSMS_API_KEY: '' }),
  /BLACKSMS_API_KEY/
);
assert.throws(
  () => validateIdentityProductionConfig({ ...baseProdEnv, JWT_SECRET: 'short' }),
  /JWT_SECRET/
);
assert.throws(
  () => validateIdentityProductionConfig({ ...baseProdEnv, DEV_OTP_BYPASS: 'true' }),
  /DEV_OTP_BYPASS/
);

console.log('identity-service optionalConfig tests: PASS (6 assertions)');

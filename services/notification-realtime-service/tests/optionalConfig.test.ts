import assert from 'node:assert/strict';
import { DeliveryStatus } from '@prisma/client';
import { validateNotificationProductionConfig } from '../src/config';
import { AwsSesEmailTransport, FirebaseFcmPushTransport } from '../src/services/deliveryProviders';

const baseProdEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  JWT_SECRET: '9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a3928',
  INTERNAL_SERVICE_SECRET: '7c6b5a4938271605f4e3d2c1b0a98765',
  CORS_ORIGIN: 'https://vitlojas.com,https://www.vitlojas.com',
  BLACKSMS_API_KEY: 'blacksms_live_token_12345',
  BLACKSMS_SENDER_ID: 'VITLJS',
  BLACKSMS_BASE_URL: 'https://blacksms.in/api',
};

// 1. Both SES and Firebase disabled -> production config passes
assert.doesNotThrow(() =>
  validateNotificationProductionConfig({ ...baseProdEnv, SES_ENABLED: 'false', FCM_ENABLED: 'false' })
);

// 2. SES disabled, Firebase enabled -> passes with Firebase keys, fails without
assert.throws(
  () => validateNotificationProductionConfig({ ...baseProdEnv, SES_ENABLED: 'false', FCM_ENABLED: 'true' }),
  /FIREBASE_PROJECT_ID/
);
assert.doesNotThrow(() =>
  validateNotificationProductionConfig({
    ...baseProdEnv,
    SES_ENABLED: 'false',
    FCM_ENABLED: 'true',
    FIREBASE_PROJECT_ID: 'vitlojas-healthcare-prod',
    FIREBASE_CLIENT_EMAIL: 'firebase-admin@vitlojas-healthcare-prod.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQE\n-----END PRIVATE KEY-----',
  })
);

// 3. Firebase disabled, SES enabled -> passes with SES keys, fails without
assert.throws(
  () => validateNotificationProductionConfig({ ...baseProdEnv, SES_ENABLED: 'true', FCM_ENABLED: 'false' }),
  /AWS_SES_REGION/
);
assert.doesNotThrow(() =>
  validateNotificationProductionConfig({
    ...baseProdEnv,
    SES_ENABLED: 'true',
    FCM_ENABLED: 'false',
    AWS_SES_REGION: 'ap-south-1',
    AWS_SES_ACCESS_KEY_ID: 'AKIASESPRODKEY1234',
    AWS_SES_SECRET_ACCESS_KEY: 'ProdSesSecretKey!92aKx#998877',
    SES_FROM_EMAIL: 'no-reply@vitlojas.com',
  })
);

// 4. Mandatory BlackSMS / JWT / CORS still fail when missing
assert.throws(
  () => validateNotificationProductionConfig({ ...baseProdEnv, BLACKSMS_API_KEY: '' }),
  /BLACKSMS_API_KEY/
);
assert.throws(
  () => validateNotificationProductionConfig({ ...baseProdEnv, CORS_ORIGIN: '*' }),
  /CORS_ORIGIN/
);

// 5. Runtime transports gracefully skip when disabled without throwing
async function runTransportTests() {
  const emailRes = await new AwsSesEmailTransport().sendEmail({
    to: 'patient@vitlojas.com',
    subject: 'Test',
    text: 'Body',
  });
  assert.equal(emailRes.status, DeliveryStatus.SKIPPED);

  const pushRes = await new FirebaseFcmPushTransport().sendPush({
    token: 'fcm_dummy_token',
    title: 'Booking Confirmed',
    body: 'Provider assigned',
  });
  assert.equal(pushRes.status, DeliveryStatus.SKIPPED);

  console.log('notification-realtime-service optionalConfig tests: PASS (9 assertions)');
}

runTransportTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

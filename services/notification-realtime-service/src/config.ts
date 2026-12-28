import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|change_me|your_|example|placeholder)/i;

function requireSecret(name: string, devFallback: string, minLength = 16): string {
  const val = process.env[name]?.trim();
  if (val) {
    if (isProd && (val.length < minLength || PLACEHOLDER_SECRET_RE.test(val))) {
      throw new Error(`[notification-realtime-service] Weak or placeholder production secret: ${name}`);
    }
    return val;
  }
  if (isProd) {
    throw new Error(`[notification-realtime-service] Missing required production secret: ${name}`);
  }
  return devFallback;
}

export function validateNotificationProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  if ((env.NODE_ENV || 'development') !== 'production') return;

  const jwt = (env.JWT_SECRET || '').trim();
  const internal = (env.INTERNAL_SERVICE_SECRET || '').trim();
  if (!jwt || jwt.length < 32 || PLACEHOLDER_SECRET_RE.test(jwt)) {
    throw new Error('[notification-realtime-service] Valid JWT_SECRET (>=32 chars) required in production.');
  }
  if (!internal || internal.length < 16 || PLACEHOLDER_SECRET_RE.test(internal)) {
    throw new Error('[notification-realtime-service] Valid INTERNAL_SERVICE_SECRET (>=16 chars) required in production.');
  }

  const corsRaw = (env.CORS_ORIGIN || '').trim();
  const origins = corsRaw.split(',').map((s) => s.trim()).filter(Boolean);
  if (origins.length === 0 || origins.some((o) => o === '*' || !/^https?:\/\/[^/\s]+$/i.test(o))) {
    throw new Error('[notification-realtime-service] Valid explicit CORS_ORIGIN list (no wildcard *) required in production.');
  }

  const blackSmsKey = (env.BLACKSMS_API_KEY || '').trim();
  const blackSmsSender = (env.BLACKSMS_SENDER_ID || '').trim();
  if (!blackSmsKey || blackSmsKey.length < 8 || PLACEHOLDER_SECRET_RE.test(blackSmsKey) || !blackSmsSender) {
    throw new Error('[notification-realtime-service] BLACKSMS_API_KEY and BLACKSMS_SENDER_ID required in production.');
  }
  const blackSmsUrl = (env.BLACKSMS_BASE_URL || 'https://blacksms.in').trim();
  if (!/^https:\/\/[^/\s]+/i.test(blackSmsUrl)) {
    throw new Error('[notification-realtime-service] BLACKSMS_BASE_URL must use https:// in production.');
  }

  if (env.SES_ENABLED === 'true') {
    const sesRegion = (env.AWS_SES_REGION || env.AWS_REGION || '').trim();
    const sesKey = (env.AWS_SES_ACCESS_KEY_ID || '').trim();
    const sesSecret = (env.AWS_SES_SECRET_ACCESS_KEY || '').trim();
    const sesFrom = (env.SES_FROM_EMAIL || '').trim();
    if (!sesRegion || !sesKey || !sesSecret || !sesFrom || PLACEHOLDER_SECRET_RE.test(sesSecret)) {
      throw new Error('[notification-realtime-service] AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, and SES_FROM_EMAIL required in production when SES_ENABLED=true.');
    }
  } else if (env.NODE_ENV === 'production') {
    console.info('[notification-realtime-service] AWS SES email delivery disabled (SES_ENABLED != true).');
  }

  if (env.FCM_ENABLED === 'true') {
    const fbProj = (env.FIREBASE_PROJECT_ID || '').trim();
    const fbEmail = (env.FIREBASE_CLIENT_EMAIL || '').trim();
    const fbKey = (env.FIREBASE_PRIVATE_KEY || '').trim();
    if (!fbProj || !fbEmail || !fbKey || PLACEHOLDER_SECRET_RE.test(fbKey)) {
      throw new Error('[notification-realtime-service] FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY required in production when FCM_ENABLED=true.');
    }
  } else if (env.NODE_ENV === 'production') {
    console.info('[notification-realtime-service] Firebase FCM push delivery disabled (FCM_ENABLED != true).');
  }
}

export function getPublicWebPushConfig(env: NodeJS.ProcessEnv = process.env) {
  const fcmEnabled = env.FCM_ENABLED === 'true';
  const apiKey = (env.FIREBASE_WEB_API_KEY || '').trim();
  const projectId = (env.FIREBASE_PROJECT_ID || env.FIREBASE_WEB_PROJECT_ID || '').trim();
  const authDomain = (env.FIREBASE_WEB_AUTH_DOMAIN || (projectId ? `${projectId}.firebaseapp.com` : '')).trim();
  const storageBucket = (env.FIREBASE_WEB_STORAGE_BUCKET || (projectId ? `${projectId}.firebasestorage.app` : '')).trim();
  const messagingSenderId = (env.FIREBASE_WEB_MESSAGING_SENDER_ID || '').trim();
  const appId = (env.FIREBASE_WEB_APP_ID || '').trim();
  const vapidKey = (env.FIREBASE_WEB_VAPID_KEY || '').trim();

  const enabled = fcmEnabled && Boolean(apiKey && projectId && messagingSenderId && appId && vapidKey);
  return {
    enabled,
    config: enabled
      ? {
          apiKey,
          authDomain,
          projectId,
          storageBucket,
          messagingSenderId,
          appId,
          vapidKey,
        }
      : null,
  };
}

validateNotificationProductionConfig();

export const notificationConfig = {
  port: Number(process.env.PORT || 4007),
  serviceName: process.env.SERVICE_NAME || 'notification-realtime-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://svc_notification:vitlojas_notification_dev_pw@127.0.0.1:5432/db_notification?schema=public',
  redisUrl: process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379',
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672',
  jwtSecret: requireSecret('JWT_SECRET', 'dev_jwt_secret_change_in_prod', 32),
  internalServiceSecret: requireSecret('INTERNAL_SERVICE_SECRET', 'dev_internal_secret', 16),
  corsOrigins: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : ['http://localhost', 'http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174'],
  identityServiceUrl: (process.env.IDENTITY_SERVICE_URL || 'http://127.0.0.1:4001').replace(/\/$/, ''),
  directoryServiceUrl: (process.env.DIRECTORY_SERVICE_URL || 'http://127.0.0.1:4002').replace(/\/$/, ''),
  mediaServiceUrl: (process.env.MEDIA_SERVICE_URL || '').replace(/\/$/, ''),
  blackSmsApiKey: process.env.BLACKSMS_API_KEY || '',
  blackSmsSenderId: process.env.BLACKSMS_SENDER_ID || 'VITLJS',
  blackSmsBaseUrl: process.env.BLACKSMS_BASE_URL || 'https://blacksms.in',
  blackSmsTemplateId: process.env.BLACKSMS_NOTIFY_TEMPLATE_ID || process.env.BLACKSMS_TEMPLATE_ID || '',
  blackSmsRoute: process.env.BLACKSMS_ROUTE || '',
  sesRegion: process.env.AWS_SES_REGION || process.env.AWS_REGION || 'ap-south-1',
  sesAccessKeyId: process.env.AWS_SES_ACCESS_KEY_ID || '',
  sesSecretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY || '',
  sesFromEmail: process.env.SES_FROM_EMAIL || 'no-reply@vitlojas.com',
  sesEnabled: process.env.SES_ENABLED === 'true',
  fcmEnabled: process.env.FCM_ENABLED === 'true',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  firebaseWebApiKey: process.env.FIREBASE_WEB_API_KEY || '',
  firebaseWebAuthDomain: process.env.FIREBASE_WEB_AUTH_DOMAIN || '',
  firebaseWebStorageBucket: process.env.FIREBASE_WEB_STORAGE_BUCKET || '',
  firebaseWebMessagingSenderId: process.env.FIREBASE_WEB_MESSAGING_SENDER_ID || '',
  firebaseWebAppId: process.env.FIREBASE_WEB_APP_ID || '',
  firebaseWebVapidKey: process.env.FIREBASE_WEB_VAPID_KEY || '',
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN || '',
};

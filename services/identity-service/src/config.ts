import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|change_me|your_|example|placeholder)/i;

function assertProdRequired(name: string, value: string, minLength = 1, rejectPlaceholder = false) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < minLength || (rejectPlaceholder && PLACEHOLDER_SECRET_RE.test(trimmed))) {
    throw new Error(`CRITICAL: Valid ${name} is required in production for identity-service.`);
  }
}

export function isDevOtpBypassEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase();
  if (nodeEnv === 'production') return false;
  return String(env.DEV_OTP_BYPASS || '').trim().toLowerCase() === 'true';
}

export function resolveDevOtpCode(env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (!isDevOtpBypassEnabled(env)) return undefined;
  const candidate = String(env.DEV_OTP_CODE || '').trim();
  return /^\d{6}$/.test(candidate) ? candidate : undefined;
}

export function validateIdentityProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  if ((env.NODE_ENV || 'development') !== 'production') return;
  if (String(env.DEV_OTP_BYPASS || '').trim().toLowerCase() === 'true') {
    throw new Error('CRITICAL: DEV_OTP_BYPASS must NEVER be enabled in production for identity-service.');
  }
  assertProdRequired('JWT_SECRET', env.JWT_SECRET || '', 32, true);
  assertProdRequired('INTERNAL_SERVICE_SECRET', env.INTERNAL_SERVICE_SECRET || '', 16, true);
  assertProdRequired('BLACKSMS_API_KEY', env.BLACKSMS_API_KEY || '', 8, true);
  assertProdRequired('BLACKSMS_SENDER_ID', env.BLACKSMS_SENDER_ID || '', 3, false);
  const smsUrl = (env.BLACKSMS_BASE_URL || 'https://blacksms.in').trim();
  if (!/^https:\/\/[^/\s]+/i.test(smsUrl)) {
    throw new Error('CRITICAL: BLACKSMS_BASE_URL must use https:// in production for identity-service.');
  }
  if (env.FCM_ENABLED === 'true') {
    assertProdRequired('FIREBASE_PROJECT_ID', env.FIREBASE_PROJECT_ID || '', 3, true);
    assertProdRequired('FIREBASE_CLIENT_EMAIL', env.FIREBASE_CLIENT_EMAIL || '', 6, true);
    assertProdRequired('FIREBASE_PRIVATE_KEY', env.FIREBASE_PRIVATE_KEY || '', 32, true);
  }
}

export const identityConfig = {
  serviceName: process.env.SERVICE_NAME || 'identity-service',
  port: Number(process.env.PORT || 4001),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://svc_identity:vitlojas_identity_dev_pw@127.0.0.1:5432/db_identity?schema=public',
  redisUrl: process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379',
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672',
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev_jwt_secret_change_in_prod'),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || '15m',
  refreshTokenTtlSeconds: Number(process.env.REFRESH_TOKEN_TTL_SECONDS || 365 * 24 * 60 * 60),
  internalServiceSecret:
    process.env.INTERNAL_SERVICE_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : 'dev_internal_secret'),
  blacksmsApiKey: process.env.BLACKSMS_API_KEY || '',
  blacksmsSenderId: process.env.BLACKSMS_SENDER_ID || 'VITLJS',
  blacksmsBaseUrl: process.env.BLACKSMS_BASE_URL || 'https://blacksms.in',
  blacksmsTemplateId: process.env.BLACKSMS_OTP_TEMPLATE_ID || process.env.BLACKSMS_TEMPLATE_ID || '',
  blacksmsRoute: process.env.BLACKSMS_ROUTE || '',
  devOtpBypass: isDevOtpBypassEnabled(),
  devOtpCode: resolveDevOtpCode(),
  fcmEnabled: process.env.FCM_ENABLED === 'true',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  otpTtlSeconds: Number(process.env.OTP_TTL_SECONDS || 600),
  otpCooldownSeconds: Number(process.env.OTP_COOLDOWN_SECONDS || 60),
  maxOtpAttempts: Number(process.env.MAX_OTP_ATTEMPTS || 5),
};

validateIdentityProductionConfig();

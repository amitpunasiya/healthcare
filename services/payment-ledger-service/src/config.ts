import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|change_me|your_|example|placeholder)/i;

function requireSecret(name: string, devFallback: string, minLength = 16): string {
  const val = process.env[name]?.trim();
  if (val) {
    if (isProd && (val.length < minLength || PLACEHOLDER_SECRET_RE.test(val))) {
      throw new Error(`[payment-ledger-service] Weak or placeholder production secret: ${name}`);
    }
    return val;
  }
  if (isProd) {
    throw new Error(`[payment-ledger-service] Missing required production secret: ${name}`);
  }
  return devFallback;
}

export function validatePaymentProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  if ((env.NODE_ENV || 'development') !== 'production') return;
  if (!env.RAZORPAY_KEY_ID?.trim() || !env.RAZORPAY_KEY_SECRET?.trim() || !env.RAZORPAY_WEBHOOK_SECRET?.trim()) {
    throw new Error('[payment-ledger-service] RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET required in production.');
  }
}

validatePaymentProductionConfig();

export const paymentConfig = {
  port: Number(process.env.PORT || 4005),
  serviceName: process.env.SERVICE_NAME || 'payment-ledger-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://svc_payment:vitlojas_payment_dev_pw@127.0.0.1:5432/db_payment?schema=public',
  redisUrl: process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379',
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672',
  jwtSecret: requireSecret('JWT_SECRET', 'dev_jwt_secret_change_in_prod', 32),
  internalServiceSecret: requireSecret('INTERNAL_SERVICE_SECRET', 'dev_internal_secret', 16),
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  bookingServiceUrl: (process.env.BOOKING_SERVICE_URL || 'http://127.0.0.1:4004').replace(/\/$/, ''),
  directoryServiceUrl: (process.env.DIRECTORY_SERVICE_URL || 'http://127.0.0.1:4002').replace(/\/$/, ''),
  complianceServiceUrl: (process.env.COMPLIANCE_SERVICE_URL || 'http://127.0.0.1:4008').replace(/\/$/, ''),
};

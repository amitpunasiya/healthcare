import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|change_me|your_|example|placeholder)/i;

function requireSecret(name: string, devFallback: string, minLength = 16): string {
  const val = process.env[name]?.trim();
  if (val) {
    if (isProd && (val.length < minLength || PLACEHOLDER_SECRET_RE.test(val))) {
      throw new Error(`[compliance-support-service] Weak or placeholder production secret: ${name}`);
    }
    return val;
  }
  if (isProd) {
    throw new Error(`[compliance-support-service] Missing required production secret: ${name}`);
  }
  return devFallback;
}

export const complianceConfig = {
  port: Number(process.env.PORT || 4008),
  serviceName: process.env.SERVICE_NAME || 'compliance-support-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://svc_compliance:vitlojas_compliance_dev_pw@127.0.0.1:5432/db_compliance?schema=public',
  redisUrl: process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379',
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://vitlojas_rmq:vitlojas_rmq_dev_pw@127.0.0.1:5672',
  jwtSecret: requireSecret('JWT_SECRET', 'dev_jwt_secret_change_in_prod', 32),
  internalServiceSecret: requireSecret('INTERNAL_SERVICE_SECRET', 'dev_internal_secret', 16),
  bookingServiceUrl: (process.env.BOOKING_SERVICE_URL || 'http://127.0.0.1:4004').replace(/\/$/, ''),
  directoryServiceUrl: (process.env.DIRECTORY_SERVICE_URL || 'http://127.0.0.1:4002').replace(/\/$/, ''),
  paymentServiceUrl: (process.env.PAYMENT_SERVICE_URL || 'http://127.0.0.1:4005').replace(/\/$/, ''),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
};

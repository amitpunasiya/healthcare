import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export interface ServiceUrls {
  identity: string;
  directory: string;
  catalog: string;
  booking: string;
  payment: string;
  media: string;
  notification: string;
  compliance: string;
}

export interface GatewayRateLimitOverrides {
  catalogReadWindowMs?: number;
  catalogReadMax?: number;
  discoveryReadWindowMs?: number;
  discoveryReadMax?: number;
  socketWindowMs?: number;
  socketMax?: number;
  healthWindowMs?: number;
  healthMax?: number;
}

export interface GatewayConfig {
  port: number;
  nodeEnv: string;
  redisUrl: string;
  jwtSecret: string;
  internalServiceSecret: string;
  corsOrigins: string[];
  rateLimitEnabled: boolean;
  proxyTimeoutMs: number;
  rateLimits?: GatewayRateLimitOverrides;
  services: ServiceUrls;
}

const PLACEHOLDER_SECRET_RE = /(dev_jwt_secret|dev_internal_secret|change_me|your_|example|placeholder)/i;

function validateProdSecret(name: string, value: string, minLength: number, serviceName: string) {
  if (!value || value.length < minLength || PLACEHOLDER_SECRET_RE.test(value)) {
    throw new Error(`CRITICAL: Valid ${name} (min ${minLength} chars, non-placeholder) is required in production for ${serviceName}.`);
  }
}

export function validateCorsOrigins(raw: string | string[] | undefined, nodeEnv: string, serviceName: string): string[] {
  const list = Array.isArray(raw)
    ? raw.map((s) => s.trim()).filter(Boolean)
    : typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  if (nodeEnv === 'production') {
    if (list.length === 0) {
      throw new Error(`CRITICAL: CORS_ORIGIN is required in production for ${serviceName}.`);
    }
    for (const origin of list) {
      if (origin === '*' || !/^https?:\/\/[^/\s]+$/i.test(origin)) {
        throw new Error(`CRITICAL: Invalid production CORS_ORIGIN entry '${origin}' for ${serviceName}.`);
      }
    }
    return list;
  }

  return list.length > 0
    ? list
    : ['http://localhost', 'http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174'];
}

export function loadGatewayConfig(overrides: Partial<GatewayConfig> = {}): GatewayConfig {
  const nodeEnv = overrides.nodeEnv || process.env.NODE_ENV || 'development';
  const jwtSecret =
    overrides.jwtSecret ||
    process.env.JWT_SECRET ||
    (nodeEnv === 'production' ? '' : 'dev_jwt_secret_change_in_prod');
  const internalServiceSecret =
    overrides.internalServiceSecret ||
    process.env.INTERNAL_SERVICE_SECRET ||
    (nodeEnv === 'production' ? '' : 'dev_internal_secret');
  const corsOrigins = validateCorsOrigins(overrides.corsOrigins ?? process.env.CORS_ORIGIN, nodeEnv, 'api-gateway');

  if (nodeEnv === 'production') {
    validateProdSecret('JWT_SECRET', jwtSecret, 32, 'api-gateway');
    validateProdSecret('INTERNAL_SERVICE_SECRET', internalServiceSecret, 16, 'api-gateway');
  }

  return {
    port: overrides.port ?? Number(process.env.PORT || 5000),
    nodeEnv,
    redisUrl: overrides.redisUrl || process.env.REDIS_URL || 'redis://:vitlojas_redis_dev_pw@127.0.0.1:6379',
    jwtSecret,
    internalServiceSecret,
    corsOrigins,
    rateLimitEnabled: overrides.rateLimitEnabled ?? process.env.RATE_LIMIT_ENABLED !== 'false',
    proxyTimeoutMs: overrides.proxyTimeoutMs ?? Number(process.env.PROXY_TIMEOUT_MS || 60000),
    rateLimits: overrides.rateLimits,
    services: {
      identity: overrides.services?.identity || process.env.IDENTITY_SERVICE_URL || 'http://127.0.0.1:4001',
      directory: overrides.services?.directory || process.env.DIRECTORY_SERVICE_URL || 'http://127.0.0.1:4002',
      catalog: overrides.services?.catalog || process.env.CATALOG_SERVICE_URL || 'http://127.0.0.1:4003',
      booking: overrides.services?.booking || process.env.BOOKING_SERVICE_URL || 'http://127.0.0.1:4004',
      payment: overrides.services?.payment || process.env.PAYMENT_SERVICE_URL || 'http://127.0.0.1:4005',
      media: overrides.services?.media || process.env.MEDIA_SERVICE_URL || 'http://127.0.0.1:4006',
      notification: overrides.services?.notification || process.env.NOTIFICATION_SERVICE_URL || 'http://127.0.0.1:4007',
      compliance: overrides.services?.compliance || process.env.COMPLIANCE_SERVICE_URL || 'http://127.0.0.1:4008',
    },
  };
}

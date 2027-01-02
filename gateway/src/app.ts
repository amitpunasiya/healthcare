import express, { Express, NextFunction, Request, Response } from 'express';
import { GatewayConfig, loadGatewayConfig } from './config';
import { createGatewayAuth } from './middlewares/auth';
import { createRedisRateLimiter, GatewayRedisClient, getUserOrIpKey } from './middlewares/rateLimiter';
import { buildCorsMiddleware, GatewayRequest, requestContextMiddleware, securityHeadersMiddleware } from './middlewares/security';
import { forwardToService } from './proxy/httpProxy';

export interface GatewayAppContext {
  app: Express;
  redis: GatewayRedisClient;
  config: GatewayConfig;
}

export function createGatewayApp(overrides: Partial<GatewayConfig> = {}): GatewayAppContext {
  const config = loadGatewayConfig(overrides);
  const redis = new GatewayRedisClient(config.redisUrl);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(requestContextMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(buildCorsMiddleware(config));

  const catalogReadLimiter = createRedisRateLimiter(redis, {
    tierName: 'catalog_read',
    windowMs: config.rateLimits?.catalogReadWindowMs ?? 60 * 1000,
    max: config.rateLimits?.catalogReadMax ?? 300,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const discoveryReadLimiter = createRedisRateLimiter(redis, {
    tierName: 'discovery_read',
    windowMs: config.rateLimits?.discoveryReadWindowMs ?? 60 * 1000,
    max: config.rateLimits?.discoveryReadMax ?? 240,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const mediaPhotoLimiter = createRedisRateLimiter(redis, {
    tierName: 'media_photo_read',
    windowMs: 60 * 1000,
    max: 400,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const socketLimiter = createRedisRateLimiter(redis, {
    tierName: 'socket_io',
    windowMs: config.rateLimits?.socketWindowMs ?? 60 * 1000,
    max: config.rateLimits?.socketMax ?? 300,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const healthLimiter = createRedisRateLimiter(redis, {
    tierName: 'health_ip',
    windowMs: config.rateLimits?.healthWindowMs ?? 60 * 1000,
    max: config.rateLimits?.healthMax ?? 240,
    enabled: config.rateLimitEnabled,
  });

  const webhookLimiter = createRedisRateLimiter(redis, {
    tierName: 'webhook_ip',
    windowMs: 5 * 60 * 1000,
    max: 600,
    enabled: config.rateLimitEnabled,
  });

  const publicIpLimiter = createRedisRateLimiter(redis, {
    tierName: 'public_action',
    windowMs: 5 * 60 * 1000,
    max: 150,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const authIpLimiter = createRedisRateLimiter(redis, {
    tierName: 'auth_ip',
    windowMs: 15 * 60 * 1000,
    max: 60,
    enabled: config.rateLimitEnabled,
  });

  const authUserLimiter = createRedisRateLimiter(redis, {
    tierName: 'auth_user',
    windowMs: 15 * 60 * 1000,
    max: 1500,
    enabled: config.rateLimitEnabled,
    keyGenerator: getUserOrIpKey,
  });

  const { authenticate, optionalAuthenticate, requireRoles } = createGatewayAuth(config, redis);

  // Gateway health endpoints (isolated from user catalog/discovery quotas)
  app.get(['/api/health', '/api/v1/health'], healthLimiter, async (req: GatewayRequest, res: Response) => {
    const redisHealthy = await redis.ping();
    res.json({
      status: 'ok',
      service: 'api-gateway',
      version: 'v1',
      redis: redisHealthy ? 'connected' : 'degraded',
      requestId: req.requestId,
      timestamp: new Date().toISOString(),
    });
  });

  // Block external access to ALL internal service endpoints (any /api/.../<service>/internal path) and legacy auth-events webhook
  app.use((req: GatewayRequest, res: Response, next: NextFunction) => {
    const rawPath = (req.originalUrl || req.url || req.path || '').split('?')[0];
    let decodedPath = rawPath;
    try {
      decodedPath = decodeURIComponent(rawPath);
    } catch {
      return res.status(400).json({
        success: false,
        requestId: req.requestId,
        error: 'BAD_REQUEST',
        message: 'Malformed request URL.',
      });
    }
    const normalizedPath = decodedPath.replace(/\/+/g, '/');
    if (
      /^\/api(?:\/v1)?\/(?:[^/]+\/)*internal(?:\/|$)/i.test(normalizedPath) ||
      /^\/api(?:\/v1)?\/webhooks\/auth-events(?:\/|$)/i.test(normalizedPath)
    ) {
      return res.status(403).json({
        success: false,
        requestId: req.requestId,
        error: 'FORBIDDEN',
        message: 'Internal endpoints are not reachable externally.',
      });
    }
    return next();
  });

  // Important: stream requests directly BEFORE body-parsing so multipart uploads & raw Razorpay webhook signatures remain exact!
  const toIdentity = forwardToService(config.services.identity, config);
  const toDirectory = forwardToService(config.services.directory, config);
  const toCatalog = forwardToService(config.services.catalog, config);
  const toBooking = forwardToService(config.services.booking, config);
  const toPayment = forwardToService(config.services.payment, config);
  const toMedia = forwardToService(config.services.media, config);
  const toNotification = forwardToService(config.services.notification, config);
  const toCompliance = forwardToService(config.services.compliance, config);

  // 1. Identity & Customer Profile Routes
  app.use('/api/v1/auth/customer-profile', authenticate, requireRoles('CUSTOMER', 'ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/customers', authenticate, requireRoles('CUSTOMER', 'ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/auth/admin', authenticate, requireRoles('ADMIN'), authUserLimiter, toIdentity);
  app.use(['/api/v1/auth/me', '/api/v1/auth/logout', '/api/v1/auth/logout-all', '/api/v1/auth/sessions', '/api/v1/auth/change-phone', '/api/v1/auth/deactivate-account', '/api/v1/auth/delete-account', '/api/v1/auth/verify-self'], authenticate, authUserLimiter, toIdentity);
  app.use('/api/v1/auth', authIpLimiter, toIdentity);

  // 2. Media & Document Service Routes (/api/v1/documents/*, /api/v1/reports/*)
  app.use('/api/v1/documents/upload', optionalAuthenticate, authIpLimiter, toMedia);
  app.use('/api/v1/documents/profile-photo', optionalAuthenticate, mediaPhotoLimiter, toMedia);
  app.use('/api/v1/documents/view', authenticate, authUserLimiter, toMedia);
  app.use('/api/v1/documents', authenticate, authUserLimiter, toMedia);

  app.post('/api/v1/reports/upload', authenticate, requireRoles('LAB', 'ADMIN'), authUserLimiter, toMedia);
  app.use('/api/v1/reports/:id/replace', authenticate, requireRoles('LAB', 'ADMIN'), authUserLimiter, toMedia);
  app.get('/api/v1/reports/my-reports', authenticate, requireRoles('CUSTOMER', 'ADMIN'), authUserLimiter, toMedia);
  app.get('/api/v1/reports/owner', authenticate, requireRoles('LAB', 'ADMIN'), authUserLimiter, toMedia);
  app.get('/api/v1/reports/admin', authenticate, requireRoles('ADMIN'), authUserLimiter, toMedia);
  app.patch('/api/v1/reports/:id/viewed', authenticate, requireRoles('CUSTOMER', 'ADMIN'), authUserLimiter, toMedia);
  app.use('/api/v1/reports', authenticate, authUserLimiter, toMedia);

  // 3. Directory Service Routes
  app.use('/api/v1/verifications', authenticate, requireRoles('ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/owner/bookings', authenticate, requireRoles('LAB', 'ADMIN'), authUserLimiter, toBooking);
  app.use('/api/v1/owner', authenticate, requireRoles('LAB', 'ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/employee/bookings', authenticate, requireRoles('LAB_EMPLOYEE', 'ADMIN'), authUserLimiter, toBooking);
  app.use('/api/v1/employee', authenticate, requireRoles('LAB_EMPLOYEE', 'ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/admin/notifications', authenticate, requireRoles('ADMIN'), authUserLimiter, toNotification);
  app.post('/api/v1/admin/verify-document/:docId', authenticate, requireRoles('ADMIN'), authUserLimiter, toMedia);
  app.use('/api/v1/admin', authenticate, requireRoles('ADMIN'), authUserLimiter, toDirectory);
  app.use('/api/v1/users', authenticate, requireRoles('ADMIN'), authUserLimiter, toDirectory);
  app.get(['/api/v1/provider/pending-count', '/api/v1/providers/pending-count'], authenticate, requireRoles('PROVIDER', 'CLINIC', 'ADMIN'), authUserLimiter, toBooking);
  app.use(['/api/v1/providers/me', '/api/v1/providers/profile', '/api/v1/provider/me', '/api/v1/provider/profile', '/api/v1/providers/availability', '/api/v1/provider/availability', '/api/v1/providers/registration-progress', '/api/v1/providers/save-registration-progress', '/api/v1/providers/submit-registration', '/api/v1/providers/team', '/api/v1/providers/earnings', '/api/v1/provider/earnings'], authenticate, authUserLimiter, toDirectory);
  app.use(['/api/v1/providers', '/api/v1/provider'], optionalAuthenticate, discoveryReadLimiter, toDirectory);
  app.use('/api/v1/clinics/me', authenticate, authUserLimiter, toDirectory);
  app.use('/api/v1/clinics', optionalAuthenticate, discoveryReadLimiter, toDirectory);
  app.use('/api/v1/labs/me', authenticate, authUserLimiter, toDirectory);
  app.use('/api/v1/labs', optionalAuthenticate, discoveryReadLimiter, toDirectory);
  app.use('/api/v1/availability', optionalAuthenticate, discoveryReadLimiter, toDirectory);

  // 4. Catalog & Pricing Service Routes (dedicated 1-min read tier keyed by user ID when logged in)
  app.post('/api/v1/pricing/preview', optionalAuthenticate, publicIpLimiter, toCatalog);
  app.use('/api/v1/pricing', authenticate, requireRoles('ADMIN'), authUserLimiter, toCatalog);
  app.post(['/api/v1/coupons/validate', '/api/v1/coupons/apply'], optionalAuthenticate, publicIpLimiter, toCatalog);
  app.use('/api/v1/coupons', authenticate, requireRoles('ADMIN'), authUserLimiter, toCatalog);
  app.get(['/api/v1/services/suggest', '/api/v1/search/suggest'], optionalAuthenticate, catalogReadLimiter, toCatalog);
  app.get(['/api/v1/services/categories', '/api/v1/services/categories/:slug'], optionalAuthenticate, catalogReadLimiter, toCatalog);
  app.get('/api/v1/services', optionalAuthenticate, catalogReadLimiter, toCatalog);
  app.use('/api/v1/services', authenticate, requireRoles('ADMIN'), authUserLimiter, toCatalog);

  // 5. Booking & Dispatch Service Routes (Read-only guest pricing quote rate-limited; all other routes authenticated)
  app.post('/api/v1/bookings/pricing-quote', optionalAuthenticate, publicIpLimiter, toBooking);
  app.use('/api/v1/cart', authenticate, requireRoles('CUSTOMER', 'PROVIDER', 'LAB', 'ADMIN'), authUserLimiter, toBooking);
  app.use('/api/v1/bookings', authenticate, authUserLimiter, toBooking);
  app.use('/api/v1/reviews', optionalAuthenticate, discoveryReadLimiter, toBooking);

  // 6. Payment & Ledger Service Routes (Webhooks unauthenticated HMAC upstream)
  app.post(['/api/v1/payments/webhook', '/api/v1/settlements/webhook'], webhookLimiter, toPayment);
  app.use(['/api/v1/payments', '/api/v1/refunds', '/api/v1/settlements'], authenticate, authUserLimiter, toPayment);

  // 7. Notifications & Compliance Routes
  app.use('/api/v1/notifications', authenticate, authUserLimiter, toNotification);
  app.use('/api/v1/policies', authenticate, authUserLimiter, toCompliance);
  app.use('/api/v1/support/config', optionalAuthenticate, discoveryReadLimiter, toCompliance);
  app.use('/api/v1/support', authenticate, authUserLimiter, toCompliance);
  app.use('/api/v1/invites/validate', optionalAuthenticate, discoveryReadLimiter, toIdentity);
  app.use('/api/v1/invites', authenticate, authUserLimiter, toIdentity);

  // 8. Realtime Socket.IO HTTP Polling Transport (isolated from API catalog/discovery rate limits)
  app.use('/socket.io', optionalAuthenticate, socketLimiter, toNotification);

  // Standardized 404 Handler
  app.use((req: GatewayRequest, res: Response) => {
    res.status(404).json({
      success: false,
      requestId: req.requestId,
      error: 'NOT_FOUND',
      message: 'The requested API endpoint does not exist.',
    });
  });

  // Centralized Error Handler
  app.use((err: any, req: GatewayRequest, res: Response, _next: NextFunction) => {
    const status = err?.statusCode || 500;
    if (status >= 500) {
      console.error('[API Gateway Error]', { requestId: req.requestId, message: err?.message });
    }
    res.status(status).json({
      success: false,
      requestId: req.requestId,
      error: status === 403 ? 'FORBIDDEN' : 'GATEWAY_ERROR',
      message: err?.message || 'Gateway error',
    });
  });

  return { app, redis, config };
}

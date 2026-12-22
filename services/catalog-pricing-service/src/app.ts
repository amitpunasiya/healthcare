import { PrismaClient } from '@prisma/client';
import express, { Express, NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { catalogConfig } from './config';
import { CouponController } from './controllers/couponController';
import { PricingController } from './controllers/pricingController';
import { ServiceController } from './controllers/serviceController';
import { buildCouponRoutes, buildPricingRoutes, buildServiceRoutes } from './routes/catalogRoutes';
import { CatalogCacheService } from './services/cacheService';

export interface CatalogAppContext {
  app: Express;
  prisma: PrismaClient;
  cache: CatalogCacheService;
}

export function createCatalogApp(
  prisma = new PrismaClient(),
  cache = new CatalogCacheService()
): CatalogAppContext {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((req: any, res: Response, next: NextFunction) => {
    const reqId = (req.headers['x-request-id'] as string) || uuidv4();
    req.requestId = reqId;
    res.setHeader('X-Request-ID', reqId);
    next();
  });

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const redisOk = await cache.ping();
      return res.json({
        status: 'ok',
        service: catalogConfig.serviceName,
        db: 'connected',
        redis: redisOk ? 'connected' : 'degraded',
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      return res.status(503).json({
        status: 'degraded',
        service: catalogConfig.serviceName,
        db: 'disconnected',
        error: err?.message,
      });
    }
  });

  const serviceCtrl = new ServiceController(prisma, cache);
  const pricingCtrl = new PricingController(prisma, cache);
  const couponCtrl = new CouponController(prisma);

  app.use('/api/v1/services', buildServiceRoutes(serviceCtrl));
  app.use('/api/v1/pricing', buildPricingRoutes(pricingCtrl));
  app.use('/api/v1/coupons', buildCouponRoutes(couponCtrl));

  app.use((req: any, res: Response) => {
    res.status(404).json({
      success: false,
      requestId: req.requestId,
      message: `Catalog route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  app.use((err: any, req: any, res: Response, _next: NextFunction) => {
    const status = err?.statusCode || 500;
    if (status >= 500) {
      console.error('[catalog-pricing-service] Error:', {
        requestId: req.requestId,
        message: err?.message,
      });
    }
    res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: status >= 500 ? 'Internal catalog service error.' : err?.message || 'Request failed',
    });
  });

  return { app, prisma, cache };
}

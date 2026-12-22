import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import { AdminNotificationController } from './controllers/adminNotificationController';
import { NotificationController } from './controllers/notificationController';
import { NotificationAuthRequest } from './middlewares/contextAuth';
import { buildAdminNotificationRoutes, buildNotificationRoutes } from './routes/notificationRoutes';
import { NotificationDeliveryService } from './services/deliveryProviders';
import { NotificationEventConsumer } from './services/notificationEventConsumer';
import { RealtimeSocketService } from './services/realtimeSocketService';

export interface NotificationAppDeps {
  prisma: PrismaClient;
  delivery: NotificationDeliveryService;
  socketService: RealtimeSocketService;
  eventConsumer?: NotificationEventConsumer;
}

export function createNotificationApp({ prisma, delivery, socketService, eventConsumer }: NotificationAppDeps) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((req: NotificationAuthRequest, _res, next) => {
    const rid = req.headers['x-request-id'];
    if (typeof rid === 'string' && rid.trim()) {
      req.requestId = rid.trim();
    }
    next();
  });

  app.get('/health', async (_req: Request, res: Response) => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const redisOk = eventConsumer ? await eventConsumer.pingRedis() : true;
    return res.status(dbOk ? 200 : 503).json({
      success: dbOk,
      service: 'notification-realtime-service',
      database: dbOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'degraded',
    });
  });

  const notifCtrl = new NotificationController(prisma, delivery, socketService);
  const adminCtrl = new AdminNotificationController(prisma, delivery, socketService);

  app.use('/api/v1/admin/notifications', buildAdminNotificationRoutes(adminCtrl));
  app.use('/api/v1/notifications', buildNotificationRoutes(notifCtrl));

  app.use((_req, res) => {
    return res.status(404).json({ success: false, message: 'Notification service endpoint not found' });
  });

  app.use((err: any, req: NotificationAuthRequest, res: Response, _next: NextFunction) => {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal notification service error',
    });
  });

  return app;
}

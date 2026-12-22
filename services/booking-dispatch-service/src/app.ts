import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import { BookingController } from './controllers/bookingController';
import { CartController } from './controllers/cartController';
import { ReviewController } from './controllers/reviewController';
import { BookingAuthRequest } from './middlewares/contextAuth';
import {
  buildBookingRoutes,
  buildCartRoutes,
  buildEmployeeBookingRoutes,
  buildOwnerBookingRoutes,
  buildReviewRoutes,
} from './routes/bookingRoutes';
import { authenticateBookingRequest, authorizeBookingRoles } from './middlewares/contextAuth';
import { BookingEventConsumer } from './services/eventConsumerService';

export interface BookingAppDeps {
  prisma: PrismaClient;
  eventConsumer?: BookingEventConsumer;
}

export function createBookingApp({ prisma, eventConsumer }: BookingAppDeps) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((req: BookingAuthRequest, _res, next) => {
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
    const statusCode = dbOk ? 200 : 503;
    return res.status(statusCode).json({
      success: dbOk,
      service: 'booking-dispatch-service',
      database: dbOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'degraded',
    });
  });

  const bookingCtrl = new BookingController(prisma);
  const cartCtrl = new CartController(prisma);
  const reviewCtrl = new ReviewController(prisma);

  app.use('/api/v1/cart', buildCartRoutes(cartCtrl));
  app.use('/api/v1/reviews', buildReviewRoutes(reviewCtrl));
  app.use('/api/v1/owner/bookings', buildOwnerBookingRoutes(bookingCtrl));
  app.use('/api/v1/employee/bookings', buildEmployeeBookingRoutes(bookingCtrl));
  app.get(
    ['/api/v1/provider/pending-count', '/api/v1/providers/pending-count'],
    authenticateBookingRequest,
    authorizeBookingRoles('PROVIDER', 'CLINIC', 'ADMIN'),
    bookingCtrl.getProviderPendingCount
  );
  app.use('/api/v1/bookings', buildBookingRoutes(bookingCtrl));

  app.use((_req, res) => {
    return res.status(404).json({ success: false, message: 'Booking service endpoint not found' });
  });

  app.use((err: any, req: BookingAuthRequest, res: Response, _next: NextFunction) => {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    if (status >= 500) {
      console.error('[booking-dispatch-service] Error:', {
        requestId: req.requestId,
        code: err?.code,
        message: err?.message,
      });
    }
    return res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal booking service error',
    });
  });

  return app;
}

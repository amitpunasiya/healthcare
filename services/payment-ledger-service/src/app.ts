import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import { CancellationController } from './controllers/cancellationController';
import { PaymentController } from './controllers/paymentController';
import { RefundController } from './controllers/refundController';
import { SettlementController } from './controllers/settlementController';
import { PaymentAuthRequest } from './middlewares/contextAuth';
import { buildPaymentRoutes, buildRefundRoutes, buildSettlementRoutes } from './routes/paymentRoutes';
import { PaymentEventConsumer } from './services/paymentEventConsumer';

export interface PaymentAppDeps {
  prisma: PrismaClient;
  eventConsumer?: PaymentEventConsumer;
}

export function createPaymentApp({ prisma, eventConsumer }: PaymentAppDeps) {
  const app = express();
  app.use(
    express.json({
      limit: '2mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.use((req: PaymentAuthRequest, _res, next) => {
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
      service: 'payment-ledger-service',
      database: dbOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'degraded',
    });
  });

  const paymentCtrl = new PaymentController(prisma);
  const refundCtrl = new RefundController(prisma);
  const settlementCtrl = new SettlementController(prisma);
  const cancelCtrl = new CancellationController(prisma);

  app.use('/api/v1/payments', buildPaymentRoutes(paymentCtrl, cancelCtrl));
  app.use('/api/v1/refunds', buildRefundRoutes(refundCtrl, cancelCtrl));
  app.use('/api/v1/settlements', buildSettlementRoutes(settlementCtrl));

  app.use((_req, res) => {
    return res.status(404).json({ success: false, message: 'Payment ledger endpoint not found' });
  });

  app.use((err: any, req: PaymentAuthRequest, res: Response, _next: NextFunction) => {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal payment ledger error',
    });
  });

  return app;
}

import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import { PolicyController } from './controllers/policyController';
import { SupportController } from './controllers/supportController';
import { ComplianceAuthRequest } from './middlewares/contextAuth';
import { buildPolicyRoutes, buildSupportRoutes } from './routes/complianceRoutes';

export interface ComplianceAppDeps {
  prisma: PrismaClient;
}

export function createComplianceApp({ prisma }: ComplianceAppDeps) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((req: ComplianceAuthRequest, _res, next) => {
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
    return res.status(dbOk ? 200 : 503).json({
      success: dbOk,
      service: 'compliance-support-service',
      database: dbOk ? 'up' : 'down',
    });
  });

  const policyCtrl = new PolicyController(prisma);
  const supportCtrl = new SupportController(prisma);

  app.use('/api/v1/policies', buildPolicyRoutes(policyCtrl));
  app.use('/api/v1/support', buildSupportRoutes(supportCtrl));

  app.use((_req, res) => {
    return res.status(404).json({ success: false, message: 'Compliance & Support endpoint not found' });
  });

  app.use((err: any, req: ComplianceAuthRequest, res: Response, _next: NextFunction) => {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal compliance & support error',
    });
  });

  return app;
}

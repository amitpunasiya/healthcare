import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { identityConfig } from './config';
import { AuthController } from './controllers/authController';
import { InviteController } from './controllers/inviteController';
import { createAuthMiddleware } from './middlewares/auth';
import { buildAuthRoutes } from './routes/authRoutes';
import { buildInviteRoutes } from './routes/inviteRoutes';
import { OtpService } from './services/otpService';
import { IdentityRedisStore } from './services/redisStore';
import { TokenService } from './services/tokenService';

export interface IdentityAppContext {
  app: express.Express;
  prisma: PrismaClient;
  redis: IdentityRedisStore;
  tokenService: TokenService;
  otpService: OtpService;
}

export function createIdentityApp(prisma = new PrismaClient(), redis = new IdentityRedisStore()): IdentityAppContext {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((req: any, res: Response, next: NextFunction) => {
    const reqId = (req.headers['x-request-id'] as string) || uuidv4();
    req.requestId = reqId;
    res.setHeader('X-Request-ID', reqId);
    next();
  });

  const tokenService = new TokenService(prisma, redis);
  const otpService = new OtpService(redis);
  const authenticateToken = createAuthMiddleware(tokenService);
  const authController = new AuthController(prisma, tokenService, otpService);
  const inviteController = new InviteController(prisma);

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const redisOk = await redis.ping();
      res.json({
        status: 'ok',
        service: identityConfig.serviceName,
        db: 'connected',
        redis: redisOk ? 'connected' : 'degraded',
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(503).json({
        status: 'degraded',
        service: identityConfig.serviceName,
        db: 'disconnected',
        error: err?.message,
      });
    }
  });

  app.use('/api/v1/auth', buildAuthRoutes(authController, authenticateToken));
  app.use('/api/v1/invites', buildInviteRoutes(inviteController, authenticateToken));

  app.use((err: any, req: any, res: Response, _next: NextFunction) => {
    const status = err?.statusCode || 500;
    if (status >= 500) {
      console.error(`[${identityConfig.serviceName}] Error:`, { requestId: req.requestId, message: err?.message });
    }
    res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal server error',
      ...(err?.waitSeconds ? { waitSeconds: err.waitSeconds } : {}),
    });
  });

  return { app, prisma, redis, tokenService, otpService };
}

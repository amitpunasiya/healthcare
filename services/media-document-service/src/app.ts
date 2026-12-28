import { PrismaClient } from '@prisma/client';
import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { mediaConfig, MediaStorageMode } from './config';
import { MediaController } from './controllers/mediaController';
import { buildMediaRoutes } from './routes/mediaRoutes';
import { HttpReportBookingVerifier, ReportBookingVerifier } from './services/reportIntegrationService';
import { S3StorageService } from './services/s3StorageService';

export interface MediaAppContext {
  app: express.Express;
  prisma: PrismaClient;
  s3: S3StorageService;
}

export function createMediaApp(
  prisma = new PrismaClient(),
  s3 = new S3StorageService(),
  storageMode: MediaStorageMode = mediaConfig.storageMode,
  reportVerifier: ReportBookingVerifier = new HttpReportBookingVerifier()
): MediaAppContext {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((req: any, res: Response, next: NextFunction) => {
    const reqId = (req.headers['x-request-id'] as string) || uuidv4();
    req.requestId = reqId;
    res.setHeader('X-Request-ID', reqId);
    next();
  });

  const controller = new MediaController(prisma, s3, storageMode, reportVerifier);

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const [docsOk, reportsOk] =
        storageMode === 'postgres'
          ? [true, true]
          : await Promise.all([
              s3.checkBucketAccessible(mediaConfig.documentsBucket),
              s3.checkBucketAccessible(mediaConfig.reportsBucket),
            ]);
      res.json({
        status: docsOk && reportsOk ? 'ok' : 'degraded',
        service: mediaConfig.serviceName,
        db: 'connected',
        storageMode,
        storageRegion: storageMode === 'postgres' ? 'postgres-db' : mediaConfig.s3Region,
        buckets: {
          documents: docsOk,
          reports: reportsOk,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(503).json({
        status: 'degraded',
        service: mediaConfig.serviceName,
        db: 'disconnected',
        error: err?.message,
      });
    }
  });

  app.use('/api/v1', buildMediaRoutes(controller));

  app.use((err: any, req: any, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds maximum allowed size limit.' : err.message;
      return res.status(400).json({ success: false, requestId: req.requestId, message });
    }
    const status = err?.statusCode || 500;
    if (status >= 500) {
      console.error(`[${mediaConfig.serviceName}] Error:`, { requestId: req.requestId, message: err?.message });
    }
    return res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: err?.message || 'Internal media service error',
    });
  });

  return { app, prisma, s3 };
}

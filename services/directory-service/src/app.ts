import { PrismaClient } from '@prisma/client';
import express, { Express, NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { directoryConfig } from './config';
import { AdminDirectoryController } from './controllers/adminDirectoryController';
import { CustomerDirectoryController } from './controllers/customerDirectoryController';
import { DiagnosticPortalController } from './controllers/diagnosticPortalController';
import { LabClinicAvailabilityController } from './controllers/labClinicAvailabilityController';
import { ProviderDirectoryController } from './controllers/providerDirectoryController';
import { authenticateDirectoryRequest, authorizeDirectoryRoles, requireInternalServiceSecret } from './middlewares/contextAuth';
import {
  buildAdminDirectoryRoutes,
  buildAvailabilityRoutes,
  buildClinicRoutes,
  buildCustomerProfileRoutes,
  buildEmployeeRoutes,
  buildLabRoutes,
  buildOwnerRoutes,
  buildProviderRoutes,
  buildVerificationRoutes,
} from './routes/directoryRoutes';
import { IdentitySyncService } from './services/identitySyncService';

export interface DirectoryAppContext {
  app: Express;
  prisma: PrismaClient;
  identitySync: IdentitySyncService;
}

export function createDirectoryApp(
  prisma = new PrismaClient(),
  identitySync = new IdentitySyncService(prisma)
): DirectoryAppContext {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.use((req: any, res: Response, next: NextFunction) => {
    const reqId = (req.headers['x-request-id'] as string) || uuidv4();
    req.requestId = reqId;
    res.setHeader('X-Request-ID', reqId);
    next();
  });

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const redisOk = await identitySync.pingRedis();
      return res.json({
        status: 'ok',
        service: directoryConfig.serviceName,
        db: 'connected',
        redis: redisOk ? 'connected' : 'degraded',
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      return res.status(503).json({
        status: 'degraded',
        service: directoryConfig.serviceName,
        db: 'disconnected',
        error: err?.message,
      });
    }
  });

  const customerCtrl = new CustomerDirectoryController(prisma);
  const providerCtrl = new ProviderDirectoryController(prisma);
  const labClinicCtrl = new LabClinicAvailabilityController(prisma);
  const diagnosticCtrl = new DiagnosticPortalController(prisma, identitySync);
  const adminCtrl = new AdminDirectoryController(prisma, identitySync);

  app.use('/api/v1/auth/customer-profile', buildCustomerProfileRoutes(customerCtrl));
  app.use('/api/v1/customers/me', buildCustomerProfileRoutes(customerCtrl));
  app.use(['/api/v1/providers', '/api/v1/provider'], buildProviderRoutes(providerCtrl));
  app.use('/api/v1/labs', buildLabRoutes(labClinicCtrl));
  app.use('/api/v1/clinics', buildClinicRoutes(labClinicCtrl));
  app.use('/api/v1/availability', buildAvailabilityRoutes(labClinicCtrl));
  app.use('/api/v1/owner', buildOwnerRoutes(diagnosticCtrl));
  app.use('/api/v1/employee', buildEmployeeRoutes(diagnosticCtrl));
  app.use('/api/v1/verifications', buildVerificationRoutes(adminCtrl));
  app.use('/api/v1/admin', buildAdminDirectoryRoutes(adminCtrl));

  // Internal lookup for booking-dispatch-service to hydrate real customer name/phone into bookings
  app.get('/api/v1/directory/internal/customer/:userId/summary', requireInternalServiceSecret, async (req, res, next) => {
    try {
      const userId = String(req.params.userId || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return res.status(400).json({ success: false, message: 'Valid userId UUID is required' });
      }
      const [profile, userRef] = await Promise.all([
        prisma.customerProfile.findUnique({ where: { userId } }),
        prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);
      if (!profile && !userRef) {
        return res.status(404).json({ success: false, message: 'Customer not found' });
      }
      return res.json({
        success: true,
        customer: {
          userId,
          carePulseId: userRef?.carePulseId || null,
          fullName: profile?.fullName || null,
          phone: userRef?.phone || null,
          email: userRef?.email || null,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Internal lookup for booking-dispatch-service to enforce verified LAB_EMPLOYEE access (M-01)
  app.get('/api/v1/directory/internal/employee/:userId/status', requireInternalServiceSecret, async (req, res, next) => {
    try {
      const userId = String(req.params.userId || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return res.status(400).json({ success: false, message: 'Valid userId UUID is required' });
      }
      const [employee, userRef] = await Promise.all([
        prisma.diagnosticEmployee.findFirst({ where: { userId } }),
        prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Lab employee profile not found' });
      }
      const isVerified = employee.verificationStatus === 'VERIFIED' && (userRef ? userRef.verificationStatus === 'VERIFIED' : true);
      const isActive = Boolean(employee.isActive) && !employee.isSuspended && (userRef ? userRef.isActive && !userRef.isBlocked : true);
      return res.json({
        success: true,
        userId,
        employeeId: employee.employeeId,
        verificationStatus: employee.verificationStatus,
        isVerified,
        isActive,
        isSuspended: Boolean(employee.isSuspended),
      });
    } catch (err) {
      return next(err);
    }
  });

  // Internal cross-service lookups for booking-dispatch-service, media-document-service & compliance-support-service
  app.get('/api/v1/directory/internal/lab/:id', requireInternalServiceSecret, async (req, res, next) => {
    try {
      const lookupId = String(req.params.id || '').trim();
      if (!lookupId) {
        return res.status(400).json({ success: false, message: 'Lab identifier is required' });
      }
      const lab = await prisma.labProfile.findFirst({
        where: { OR: [{ id: lookupId }, { userId: lookupId }, { legacyMongoId: lookupId }] },
      });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab profile not found' });
      }
      return res.json({ success: true, lab });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/v1/directory/internal/actor-summary/:userId', requireInternalServiceSecret, async (req, res, next) => {
    try {
      const uid = req.params.userId;
      const [userRef, provider, lab, employee] = await Promise.all([
        prisma.directoryUserRef.findUnique({ where: { userId: uid } }),
        prisma.providerProfile.findUnique({ where: { userId: uid } }),
        prisma.labProfile.findUnique({ where: { userId: uid } }),
        prisma.diagnosticEmployee.findFirst({ where: { OR: [{ userId: uid }, { id: uid }] } }),
      ]);
      return res.json({
        success: true,
        userRef,
        provider: provider
          ? {
              id: provider.id,
              userId: provider.userId,
              carePulseId: userRef?.carePulseId || null,
              name: provider.fullName,
              avatarUrl: provider.photo,
              profilePhoto: provider.photo,
              qualification: provider.qualification,
              experienceYears: provider.experienceYears,
              rating: Number(provider.rating || 0),
              reviewCount: provider.reviewCount || 0,
              phone: userRef?.phone || '',
              isVerified: userRef?.verificationStatus === 'VERIFIED',
              isCashSettlementOverdue: provider.isCashSettlementOverdue,
            }
          : null,
        lab,
        employee: employee
          ? {
              id: employee.id,
              userId: employee.userId,
              employeeCode: employee.employeeId,
              fullName: employee.fullName,
              profilePhotoUrl: employee.photo,
              professionalCategory: employee.professionalCategory,
              qualification: employee.qualification,
              experienceYears: employee.experienceYears,
              specialization: employee.specialization,
              phone: employee.phone,
              isActive: employee.isActive && !employee.isSuspended,
              isVerified: employee.verificationStatus === 'VERIFIED',
            }
          : null,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/v1/directory/internal/team-member/:memberId', requireInternalServiceSecret, async (req, res, next) => {
    try {
      const tm = await prisma.providerTeamMember.findUnique({ where: { id: req.params.memberId } });
      if (!tm) return res.status(404).json({ success: false, message: 'Team member not found' });
      return res.json({
        success: true,
        teamMember: {
          id: tm.id,
          fullName: tm.fullName,
          profilePhotoUrl: tm.photo,
          professionalCategory: tm.category,
          qualification: tm.qualification,
          experienceYears: tm.experienceYears,
          specialization: tm.specialization,
          phone: tm.phone,
          isActive: tm.isActive,
          verificationStatus: tm.verificationStatus,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Admin Portal GlobalUserSearchPage compatibility (`/api/v1/users/*`)
  app.get('/api/v1/users/search', authenticateDirectoryRequest, authorizeDirectoryRoles('ADMIN'), adminCtrl.searchAdminUsers);
  app.patch('/api/v1/users/:carePulseId/status', authenticateDirectoryRequest, authorizeDirectoryRoles('ADMIN'), adminCtrl.toggleUserStatusByIdentifier);
  app.get('/api/v1/users/:carePulseId', authenticateDirectoryRequest, authorizeDirectoryRoles('ADMIN'), adminCtrl.getAdminUserDetail);

  app.use((req: any, res: Response) => {
    res.status(404).json({
      success: false,
      requestId: req.requestId,
      message: `Directory route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  app.use((err: any, req: any, res: Response, _next: NextFunction) => {
    const status = err?.statusCode || 500;
    if (status >= 500) {
      console.error('[directory-service] Error:', {
        requestId: req.requestId,
        message: err?.message,
      });
    }
    res.status(status).json({
      success: false,
      requestId: req.requestId,
      message: status >= 500 ? 'Internal directory service error.' : err?.message || 'Request failed',
    });
  });

  return { app, prisma, identitySync };
}

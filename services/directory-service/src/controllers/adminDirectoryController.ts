import { EmployeeLifecycleStage, PrismaClient, StaffVerificationStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { directoryConfig } from '../config';
import { DirectoryAuthRequest } from '../middlewares/contextAuth';
import { IdentitySyncService } from '../services/identitySyncService';
import {
  buildLabDocumentSlots,
  buildProviderNestedDetails,
  calculateProviderRegistrationBreakdown,
  collectLabDocIds,
  collectProviderDocIds,
  fetchCatalogCategoriesMap,
  fetchDocumentsMetaFromMedia,
  resolveLabOwnerPhotoUrl,
  resolveProviderPhotoUrl,
  toNum,
  UUID_REGEX,
} from '../utils/directoryUtils';

export class AdminDirectoryController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly identitySync: IdentitySyncService
  ) {}

  getPendingVerifications = async (_req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const pendingUsers = await this.prisma.directoryUserRef.findMany({
        where: {
          role: { in: ['PROVIDER', 'CLINIC', 'LAB'] },
          verificationStatus: { in: ['PENDING_VERIFICATION', 'PENDING'] },
        },
        orderBy: { createdAt: 'desc' },
      });

      const userIds = pendingUsers.map((u) => u.userId);
      const [providers, clinics, labs, categoryMap] = await Promise.all([
        this.prisma.providerProfile.findMany({
          where: { userId: { in: userIds } },
          include: { workplaceExperiences: true },
        }),
        this.prisma.clinicProfile.findMany({ where: { userId: { in: userIds } } }),
        this.prisma.labProfile.findMany({ where: { userId: { in: userIds } } }),
        fetchCatalogCategoriesMap(),
      ]);

      const providerByUserId = new Map(providers.map((p) => [p.userId, p]));
      const clinicByUserId = new Map(clinics.map((c) => [c.userId, c]));
      const labByUserId = new Map(labs.map((l) => [l.userId, l]));

      const allDocIds = [
        ...providers.flatMap((p) => collectProviderDocIds(p)),
        ...labs.flatMap((l) => collectLabDocIds(l)),
      ];
      const mediaDocs = await fetchDocumentsMetaFromMedia({ docIds: allDocIds });
      const mediaById = new Map(mediaDocs.map((d) => [String(d.id || d.docId), d]));

      const pendingVerifications = pendingUsers.map((u) => {
        let profile: any = null;
        let registrationBreakdown: any = null;
        if (u.role === 'PROVIDER') {
          const p = providerByUserId.get(u.userId);
          if (p) {
            const nested = buildProviderNestedDetails(p, categoryMap, mediaById);
            profile = { ...p, _id: p.id, ...nested, photo: resolveProviderPhotoUrl(p) || p.photo };
            registrationBreakdown = calculateProviderRegistrationBreakdown(p, u);
            const rejectedDocs = collectProviderDocIds(p)
              .map((id) => mediaById.get(id))
              .filter((d) => d && d.status === 'REJECTED');
            if (rejectedDocs.length > 0) {
              registrationBreakdown.rejectedDocuments = rejectedDocs;
            }
          }
        } else if (u.role === 'CLINIC') {
          const c = clinicByUserId.get(u.userId);
          if (c) profile = { ...c, _id: c.id };
        } else if (u.role === 'LAB') {
          const l = labByUserId.get(u.userId);
          if (l) {
            const resolveLabDoc = (docId?: string | null) => {
              if (!docId) return null;
              const found = mediaById.get(docId);
              return found ? { _id: found.id, id: found.id, originalName: found.originalName, status: found.status } : docId;
            };
            profile = {
              ...l,
              _id: l.id,
              ownerPhoto: resolveLabOwnerPhotoUrl(l),
              labCertDocId: resolveLabDoc(l.labCertDocId),
              ownerAadhaarDocId: resolveLabDoc(l.ownerAadhaarDocId),
              ownerPanDocId: resolveLabDoc(l.ownerPanDocId),
              dmltCertDocId: resolveLabDoc(l.dmltCertDocId),
            };
          }
        }
        return {
          user: { ...u, _id: u.userId, id: u.userId },
          profile,
          registrationBreakdown,
        };
      });

      return res.json({
        success: true,
        count: pendingVerifications.length,
        pendingVerifications,
      });
    } catch (err) {
      return next(err);
    }
  };

  updateVerificationStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const { status, rejectionReason, reapplyWaitDays } = req.body || {};

      if (!['VERIFIED', 'REJECTED'].includes(String(status))) {
        return res.status(400).json({ success: false, message: 'Invalid verification status target' });
      }

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId } });
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'User account not found' });
      }

      let finalReason: string | null = null;
      let waitDays: number | null = null;
      let reapplyAfter: Date | null = null;

      if (status === 'REJECTED') {
        const cleanReason = String(rejectionReason || '').trim();
        if (cleanReason.length < 3) {
          return res.status(400).json({
            success: false,
            message: 'A written rejection reason is required (minimum 3 characters).',
          });
        }
        const parsedDays = Number(reapplyWaitDays ?? 30);
        if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) {
          return res.status(400).json({
            success: false,
            message: 'reapplyWaitDays must be a whole number between 1 and 365.',
          });
        }
        finalReason = cleanReason;
        waitDays = parsedDays;
        reapplyAfter = new Date(Date.now() + parsedDays * 24 * 60 * 60 * 1000);
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const ref = await tx.directoryUserRef.update({
          where: { userId },
          data: {
            verificationStatus: status,
            rejectionReason: finalReason,
            reapplyWaitDays: waitDays,
            reapplyAfter,
          },
        });
        if (ref.role === 'LAB') {
          await tx.labProfile.updateMany({
            where: { userId },
            data: { isVerifiedByAdmin: status === 'VERIFIED' },
          });
        }
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role,
            action: status === 'VERIFIED' ? 'VERIFY_USER' : 'REJECT_USER',
            targetType: 'USER',
            targetId: userId,
            reason: finalReason
              ? `${finalReason} (reapply wait: ${waitDays} day(s), after ${reapplyAfter?.toISOString().slice(0, 10)})`
              : `Account marked ${status}`,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: status === 'VERIFIED' ? 'directory.user.verified' : 'directory.user.rejected',
          aggregateId: userId,
          payload: {
            userId,
            role: ref.role,
            verificationStatus: status,
            rejectionReason: finalReason,
            reapplyWaitDays: waitDays,
            reapplyAfter: reapplyAfter ? reapplyAfter.toISOString() : null,
          },
        });
        return ref;
      });

      await this.identitySync.syncUserVerificationToIdentity(userId, {
        status,
        rejectionReason: finalReason,
        reapplyWaitDays: waitDays,
        reapplyAfter: reapplyAfter ? reapplyAfter.toISOString() : null,
        adminId: req.user!.id,
      });

      return res.json({
        success: true,
        message: `Account verification status updated to ${status}`,
        user: {
          id: updated.userId,
          _id: updated.userId,
          email: updated.email,
          role: updated.role,
          verificationStatus: updated.verificationStatus,
          rejectionReason: updated.rejectionReason,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminCustomers = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim().toUpperCase();

      const where: any = { role: 'CUSTOMER' };
      if (status === 'ACTIVE') where.isActive = true;
      if (status === 'INACTIVE') where.isActive = false;
      if (status === 'BLOCKED') where.isBlocked = true;

      const users = await this.prisma.directoryUserRef.findMany({ where, orderBy: { createdAt: 'desc' } });
      const userIds = users.map((u) => u.userId);
      const profiles = await this.prisma.customerProfile.findMany({
        where: { userId: { in: userIds } },
        include: { addresses: true },
      });
      const profMap = new Map(profiles.map((p) => [p.userId, p]));

      let list = users.map((u) => {
        const p = profMap.get(u.userId);
        const defAddr = p?.addresses.find((a) => a.isDefault) || p?.addresses[0];
        return {
          _id: u.userId,
          userId: u.userId,
          carePulseId: u.carePulseId,
          email: u.email,
          phone: u.phone,
          isActive: u.isActive,
          isBlocked: u.isBlocked,
          blockedAt: u.blockedAt,
          blockedReason: u.blockedReason,
          createdAt: u.createdAt,
          fullName: p?.fullName || 'Customer',
          gender: p?.gender,
          dob: p?.dob,
          city: defAddr?.city || '',
          state: defAddr?.state || '',
          pincode: defAddr?.pincode || '',
          addresses: p?.addresses || [],
        };
      });

      if (search) {
        list = list.filter(
          (i) =>
            i.fullName.toLowerCase().includes(search) ||
            i.email.toLowerCase().includes(search) ||
            (i.phone || '').toLowerCase().includes(search) ||
            i.city.toLowerCase().includes(search)
        );
      }

      const total = list.length;
      const customers = list.slice((page - 1) * limit, page * limit);
      return res.json({
        success: true,
        customers,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminCustomerById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      let userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: id } });
      let profile = await this.prisma.customerProfile.findFirst({
        where: { OR: [{ userId: id }, { id }] },
        include: { addresses: true },
      });
      if (!userRef && profile) {
        userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: profile.userId } });
      }
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'Customer account not found' });
      }

      const bookings = await this.fetchUserBookingsBestEffort(userRef.userId);
      return res.json({
        success: true,
        customer: {
          _id: userRef.userId,
          userId: userRef.userId,
          carePulseId: userRef.carePulseId,
          email: userRef.email,
          phone: userRef.phone,
          role: userRef.role,
          isActive: userRef.isActive,
          isBlocked: userRef.isBlocked,
          createdAt: userRef.createdAt,
          addresses: profile?.addresses || [],
          profile: profile ? { ...profile, _id: profile.id } : null,
        },
        bookings,
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminProviders = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const search = String(req.query.search || '').trim().toLowerCase();
      const verificationStatus = String(req.query.verificationStatus || '').trim();
      const city = String(req.query.city || '').trim();
      const isAvailableQuery = req.query.isAvailable as string | undefined;

      const userWhere: any = { role: 'PROVIDER' };
      if (verificationStatus) userWhere.verificationStatus = verificationStatus;
      if (req.query.status === 'BLOCKED') userWhere.isBlocked = true;

      const users = await this.prisma.directoryUserRef.findMany({ where: userWhere, orderBy: { createdAt: 'desc' } });
      const userIds = users.map((u) => u.userId);
      const profWhere: any = { userId: { in: userIds } };
      if (city) profWhere.city = { contains: city, mode: 'insensitive' };
      if (isAvailableQuery === 'true') profWhere.isAvailable = true;
      if (isAvailableQuery === 'false') profWhere.isAvailable = false;

      const profiles = await this.prisma.providerProfile.findMany({ where: profWhere });
      const profMap = new Map(profiles.map((p) => [p.userId, p]));

      let list = users
        .map((u) => {
          const p = profMap.get(u.userId);
          return {
            _id: u.userId,
            userId: u.userId,
            carePulseId: u.carePulseId,
            email: u.email,
            phone: u.phone,
            role: u.role,
            verificationStatus: u.verificationStatus,
            rejectionReason: u.rejectionReason,
            isActive: u.isActive,
            isBlocked: u.isBlocked,
            createdAt: u.createdAt,
            fullName: p?.fullName || 'Healthcare Provider',
            photo: p ? resolveProviderPhotoUrl(p) || p.photo : null,
            categoryId: p?.categoryId,
            qualification: p?.qualification || '',
            experienceYears: p?.experienceYears || 0,
            chargesPerSession: p ? toNum(p.chargesPerSession) : 0,
            city: p?.city || '',
            isAvailable: p?.isAvailable ?? false,
            availabilityStatus: p?.availabilityStatus || 'offline',
            registrationProgress: p?.registrationProgress ?? 0,
          };
        })
        .filter((i) => !search || i.fullName.toLowerCase().includes(search) || i.email.toLowerCase().includes(search) || (i.phone || '').includes(search));

      const total = list.length;
      const providers = list.slice((page - 1) * limit, page * limit);
      return res.json({
        success: true,
        providers,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminProviderById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      let userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: id } });
      let profile = await this.prisma.providerProfile.findFirst({
        where: { OR: [{ userId: id }, { id }] },
        include: { workingHours: true, workplaceExperiences: true, teamMembers: true },
      });
      if (!userRef && profile) {
        userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: profile.userId } });
      }
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'Provider account not found' });
      }

      const bookings = await this.fetchUserBookingsBestEffort(userRef.userId);
      return res.json({
        success: true,
        provider: {
          ...userRef,
          _id: userRef.userId,
          ...profile,
          photo: profile ? resolveProviderPhotoUrl(profile) || profile.photo : null,
          chargesPerSession: profile ? toNum(profile.chargesPerSession) : 0,
        },
        teamMembers: (profile?.teamMembers || []).map((m) => ({
          ...m,
          _id: m.id,
          photo: resolveProviderPhotoUrl(m) || m.photo,
          rating: toNum(m.rating, 4.9),
        })),
        bookings,
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleProviderStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: id } });
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'Provider user account not found' });
      }

      const nextActive = !userRef.isActive;
      await this.prisma.$transaction(async (tx) => {
        await tx.directoryUserRef.update({ where: { userId: id }, data: { isActive: nextActive } });
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role,
            action: nextActive ? 'ACTIVATE_PROVIDER' : 'SUSPEND_PROVIDER',
            targetType: 'USER',
            targetId: id,
            reason: `Provider status toggled to ${nextActive ? 'ACTIVE' : 'SUSPENDED'}`,
            ipAddress: req.ip || null,
          },
        });
      });

      await this.identitySync.syncUserStatusToIdentity(id, { isActive: nextActive, adminId: req.user!.id });
      return res.json({
        success: true,
        message: `Provider account ${nextActive ? 'activated' : 'suspended'} successfully`,
        isActive: nextActive,
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminLabs = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const search = String(req.query.search || '').trim().toLowerCase();

      const users = await this.prisma.directoryUserRef.findMany({ where: { role: 'LAB' }, orderBy: { createdAt: 'desc' } });
      const profiles = await this.prisma.labProfile.findMany({ where: { userId: { in: users.map((u) => u.userId) } } });
      const profMap = new Map(profiles.map((p) => [p.userId, p]));

      let list = users
        .map((u) => {
          const p = profMap.get(u.userId);
          return {
            _id: u.userId,
            userId: u.userId,
            carePulseId: u.carePulseId,
            email: u.email,
            phone: u.phone,
            role: u.role,
            verificationStatus: u.verificationStatus,
            isActive: u.isActive,
            isBlocked: u.isBlocked,
            createdAt: u.createdAt,
            labName: p?.labName || 'Diagnostic Lab Center',
            contactPerson: p?.contactPerson || 'Lab Director',
            ownerPhoto: resolveLabOwnerPhotoUrl(p),
            city: p?.city || '',
            state: p?.state || '',
            pincode: p?.pincode || '',
          };
        })
        .filter((l) => !search || l.labName.toLowerCase().includes(search) || l.email.toLowerCase().includes(search));

      const total = list.length;
      const labs = list.slice((page - 1) * limit, page * limit);
      return res.json({
        success: true,
        labs,
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminLabById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      let userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: id } });
      const profile = await this.prisma.labProfile.findFirst({
        where: { OR: [{ userId: id }, { id }] },
        include: { employees: true, customPricing: true },
      });
      if (!userRef && profile) {
        userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: profile.userId } });
      }
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'Lab account not found' });
      }

      const bookings = await this.fetchUserBookingsBestEffort(userRef.userId);
      return res.json({
        success: true,
        lab: {
          ...userRef,
          ...profile,
          _id: userRef.userId,
          ownerPhoto: resolveLabOwnerPhotoUrl(profile),
        },
        documents: profile ? buildLabDocumentSlots(profile) : [],
        employees: (profile?.employees || []).map((e) => ({
          ...e,
          _id: e.id,
          photo: resolveProviderPhotoUrl(e) || e.photo,
        })),
        bookings,
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleLabStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: id } });
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'Lab user account not found' });
      }
      const nextActive = !userRef.isActive;
      await this.prisma.directoryUserRef.update({ where: { userId: id }, data: { isActive: nextActive } });
      await this.identitySync.syncUserStatusToIdentity(id, { isActive: nextActive, adminId: req.user!.id });
      return res.json({ success: true, message: `Lab account ${nextActive ? 'activated' : 'suspended'} successfully`, isActive: nextActive });
    } catch (err) {
      return next(err);
    }
  };

  verifyAdminTeamMember = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { status, rejectionReason } = req.body || {};
      if (!['VERIFIED', 'REJECTED', 'PENDING_VERIFICATION'].includes(String(status))) {
        return res.status(400).json({ success: false, message: 'Invalid verification status' });
      }

      const member = await this.prisma.providerTeamMember.findUnique({ where: { id } });
      if (!member) {
        return res.status(404).json({ success: false, message: 'Team member not found' });
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const m = await tx.providerTeamMember.update({
          where: { id },
          data: {
            verificationStatus: status as StaffVerificationStatus,
            rejectionReason: status === 'REJECTED' ? String(rejectionReason || 'Rejected by Admin') : null,
          },
        });
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role,
            action: `VERIFY_TEAM_MEMBER_${status}`,
            targetType: 'PROVIDER_TEAM_MEMBER',
            targetId: m.id,
            reason: m.rejectionReason || `Marked as ${status}`,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.team_member.verified',
          aggregateId: m.id,
          payload: { teamMemberId: m.id, providerUserId: m.providerUserId, verificationStatus: status },
        });
        return m;
      });

      return res.json({
        success: true,
        message: `Team member ${updated.fullName} marked as ${status}.`,
        member: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminLabEmployees = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const verificationStatus = String(req.query.verificationStatus || '').trim();
      const labId = String(req.query.labId || '').trim();

      const where: any = {};
      if (verificationStatus && verificationStatus !== 'ALL') where.verificationStatus = verificationStatus;
      if (labId) where.labId = labId;

      const employees = await this.prisma.diagnosticEmployee.findMany({
        where,
        include: { labProfile: true },
        orderBy: { createdAt: 'desc' },
      });

      let result = employees.map((e) => ({
        ...e,
        _id: e.id,
        photo: resolveProviderPhotoUrl(e) || e.photo,
        labName: e.labProfile?.labName || 'Diagnostic Laboratory',
        labOwnerName: e.labProfile?.ownerFullName || e.labProfile?.contactPerson || 'Lab Owner',
      }));

      if (search) {
        result = result.filter(
          (e) =>
            e.fullName.toLowerCase().includes(search) ||
            e.employeeId.toLowerCase().includes(search) ||
            e.phone.toLowerCase().includes(search) ||
            e.labName.toLowerCase().includes(search)
        );
      }

      return res.json({ success: true, count: result.length, employees: result });
    } catch (err) {
      return next(err);
    }
  };

  getAdminLabEmployeeById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const employee = await this.prisma.diagnosticEmployee.findFirst({
        where: { OR: [{ id }, { employeeId: id }, { userId: id }] },
        include: { labProfile: true },
      });
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Lab employee not found' });
      }

      return res.json({
        success: true,
        employee: { ...employee, _id: employee.id, photo: resolveProviderPhotoUrl(employee) || employee.photo },
        bookings: [],
      });
    } catch (err) {
      return next(err);
    }
  };

  verifyAdminLabEmployee = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { status, rejectionReason } = req.body || {};
      if (!['VERIFIED', 'REJECTED', 'PENDING_VERIFICATION'].includes(String(status))) {
        return res.status(400).json({ success: false, message: 'Invalid verification status' });
      }

      const employee = await this.prisma.diagnosticEmployee.findUnique({ where: { id } });
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Lab employee / phlebotomist not found' });
      }

      const nextStage: EmployeeLifecycleStage =
        status === 'VERIFIED'
          ? employee.isActive && !employee.isSuspended
            ? EmployeeLifecycleStage.ACTIVE
            : EmployeeLifecycleStage.VERIFIED
          : status === 'REJECTED'
          ? EmployeeLifecycleStage.REJECTED
          : EmployeeLifecycleStage.UNDER_REVIEW;

      const finalReason = status === 'REJECTED' ? String(rejectionReason || 'Staff verification rejected by Admin') : null;

      const updated = await this.prisma.$transaction(async (tx) => {
        const emp = await tx.diagnosticEmployee.update({
          where: { id },
          data: {
            verificationStatus: status as StaffVerificationStatus,
            rejectionReason: finalReason,
            lifecycleStage: nextStage,
          },
        });
        await tx.directoryUserRef.updateMany({
          where: { userId: employee.userId },
          data: { verificationStatus: status, rejectionReason: finalReason },
        });
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role,
            action: `VERIFY_EMPLOYEE_${status}`,
            targetType: 'DIAGNOSTIC_EMPLOYEE',
            targetId: emp.id,
            reason: finalReason || `Employee marked ${status}`,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.employee.verified',
          aggregateId: emp.id,
          payload: {
            employeeDbId: emp.id,
            employeeId: emp.employeeId,
            userId: emp.userId,
            labId: emp.labId,
            verificationStatus: status,
          },
        });
        return emp;
      });

      await this.identitySync.syncUserVerificationToIdentity(employee.userId, {
        status,
        rejectionReason: finalReason,
        adminId: req.user!.id,
      });

      return res.json({
        success: true,
        message: `Phlebotomist ${updated.fullName} (${updated.employeeId}) marked as ${status}.`,
        employee: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleAdminLabEmployeeStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { isActive, isSuspended } = req.body || {};
      const employee = await this.prisma.diagnosticEmployee.findUnique({ where: { id } });
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Lab employee not found' });
      }

      const nextActive = isSuspended !== undefined ? !Boolean(isSuspended) : isActive !== undefined ? Boolean(isActive) : !employee.isActive;
      const nextSuspended = !nextActive;
      const nextStage: EmployeeLifecycleStage = nextActive
        ? employee.verificationStatus === 'VERIFIED'
          ? EmployeeLifecycleStage.ACTIVE
          : EmployeeLifecycleStage.UNDER_REVIEW
        : EmployeeLifecycleStage.SUSPENDED;

      const updated = await this.prisma.$transaction(async (tx) => {
        const emp = await tx.diagnosticEmployee.update({
          where: { id },
          data: { isActive: nextActive, isSuspended: nextSuspended, lifecycleStage: nextStage },
        });
        await tx.directoryUserRef.updateMany({ where: { userId: employee.userId }, data: { isActive: nextActive } });
        await writeOutboxEvent(tx, {
          eventType: 'directory.employee.status_updated',
          aggregateId: emp.id,
          payload: { employeeDbId: emp.id, isActive: nextActive, isSuspended: nextSuspended },
        });
        return emp;
      });

      await this.identitySync.syncUserStatusToIdentity(employee.userId, { isActive: nextActive, adminId: req.user!.id });

      return res.json({
        success: true,
        message: `Employee ${updated.fullName} (${updated.employeeId}) is now ${updated.isActive ? 'ACTIVE' : 'SUSPENDED'}.`,
        employee: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  searchAdminUsers = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = String(req.query.q || req.query.search || '').trim();
      const role = String(req.query.role || '').trim().toUpperCase();
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

      const where: any = {};
      if (role && role !== 'ALL') where.role = role;
      if (q) {
        where.OR = [
          { carePulseId: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q, mode: 'insensitive' } },
        ];
      }

      const [users, total] = await Promise.all([
        this.prisma.directoryUserRef.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.directoryUserRef.count({ where }),
      ]);

      const formatted = users.map((u) => ({
        id: u.userId,
        _id: u.userId,
        carePulseId: u.carePulseId,
        email: u.email,
        phone: u.phone || 'N/A',
        role: u.role,
        verificationStatus: u.verificationStatus,
        isActive: u.isActive,
        isBlocked: u.isBlocked,
        createdAt: u.createdAt,
      }));

      return res.json({
        success: true,
        users: formatted,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  };

  private async findUserRefByIdentifier(identifier: string) {
    const filters: any[] = [{ carePulseId: identifier }, { email: identifier }, { phone: identifier }];
    if (UUID_REGEX.test(identifier)) {
      filters.push({ userId: identifier });
    }
    return this.prisma.directoryUserRef.findFirst({ where: { OR: filters } });
  }

  getAdminUserDetail = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const identifier = req.params.carePulseId || req.params.id;
      const userRef = await this.findUserRefByIdentifier(identifier);
      if (!userRef) {
        return res.status(404).json({ success: false, message: `User not found for identifier: ${identifier}` });
      }

      let profile: any = null;
      if (userRef.role === 'CUSTOMER') profile = await this.prisma.customerProfile.findUnique({ where: { userId: userRef.userId } });
      if (userRef.role === 'PROVIDER') profile = await this.prisma.providerProfile.findUnique({ where: { userId: userRef.userId } });
      if (userRef.role === 'LAB') profile = await this.prisma.labProfile.findUnique({ where: { userId: userRef.userId } });
      if (userRef.role === 'CLINIC') profile = await this.prisma.clinicProfile.findUnique({ where: { userId: userRef.userId } });

      return res.json({
        success: true,
        user: { ...userRef, id: userRef.userId, _id: userRef.userId },
        profile,
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleUserStatusByIdentifier = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const identifier = req.params.carePulseId || req.params.id;
      const { isBlocked, reason } = req.body || {};

      const userRef = await this.findUserRefByIdentifier(identifier);
      if (!userRef) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const nextBlocked = isBlocked !== undefined ? Boolean(isBlocked) : !userRef.isBlocked;
      const nextReason = nextBlocked ? String(reason || 'Blocked by administrator') : null;

      const updated = await this.prisma.$transaction(async (tx) => {
        const ref = await tx.directoryUserRef.update({
          where: { userId: userRef.userId },
          data: {
            isBlocked: nextBlocked,
            blockedAt: nextBlocked ? new Date() : null,
            blockedReason: nextReason,
          },
        });
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role,
            action: nextBlocked ? 'BLOCK_USER' : 'UNBLOCK_USER',
            targetType: 'USER',
            targetId: ref.userId,
            reason: nextReason || 'Unblocked by administrator',
            ipAddress: req.ip || null,
          },
        });
        return ref;
      });

      await this.identitySync.syncUserStatusToIdentity(userRef.userId, {
        isBlocked: nextBlocked,
        blockedReason: nextReason,
        adminId: req.user!.id,
      });

      return res.json({
        success: true,
        message: `User ${updated.carePulseId || updated.email} status updated.`,
        user: { id: updated.userId, carePulseId: updated.carePulseId, isBlocked: updated.isBlocked, blockedReason: updated.blockedReason },
      });
    } catch (err) {
      return next(err);
    }
  };

  getUserAuditLogs = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const logs = await this.prisma.directoryAuditLog.findMany({
        where: { targetId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, count: logs.length, logs });
    } catch (err) {
      return next(err);
    }
  };

  private async fetchUserBookingsFromBookingService(userId: string): Promise<{ ok: boolean; bookings: any[] }> {
    try {
      const resp = await fetch(
        `${directoryConfig.bookingServiceUrl}/api/v1/bookings/internal/user-bookings/${encodeURIComponent(userId)}`,
        {
          headers: { 'x-internal-service-secret': directoryConfig.internalServiceSecret },
          signal: AbortSignal.timeout(3_500),
        }
      );
      if (!resp.ok) return { ok: false, bookings: [] };
      const data: any = await resp.json().catch(() => ({}));
      return { ok: true, bookings: Array.isArray(data?.bookings) ? data.bookings : [] };
    } catch {
      return { ok: false, bookings: [] };
    }
  }

  private async fetchUserBookingsBestEffort(userId: string): Promise<any[]> {
    const res = await this.fetchUserBookingsFromBookingService(userId);
    return res.bookings;
  }

  getAdminUserBookings = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const identifier = req.params.carePulseId || req.params.id;
      const userRef = await this.findUserRefByIdentifier(identifier);
      if (!userRef) {
        return res.status(404).json({ success: false, message: `User not found for identifier: ${identifier}` });
      }
      const bookingRes = await this.fetchUserBookingsFromBookingService(userRef.userId);
      if (!bookingRes.ok) {
        return res.status(502).json({ success: false, message: 'Failed to retrieve user bookings from booking service' });
      }
      return res.json({
        success: true,
        count: bookingRes.bookings.length,
        bookings: bookingRes.bookings,
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminUserComplaints = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const identifier = req.params.carePulseId || req.params.id;
      const userRef = await this.findUserRefByIdentifier(identifier);
      if (!userRef) {
        return res.status(404).json({ success: false, message: `User not found for identifier: ${identifier}` });
      }
      const resp = await fetch(
        `${directoryConfig.complianceServiceUrl}/api/v1/support/internal/user-complaints/${encodeURIComponent(userRef.userId)}`,
        {
          headers: { 'x-internal-service-secret': directoryConfig.internalServiceSecret },
        }
      );
      if (!resp.ok) {
        return res.status(502).json({ success: false, message: 'Failed to retrieve user complaints from compliance service' });
      }
      const data: any = await resp.json();
      return res.json({
        success: true,
        count: data.count ?? (data.complaints?.length || 0),
        complaints: data.complaints || [],
      });
    } catch (err) {
      return next(err);
    }
  };
}

import { DiagnosticEmployeeRole, EmployeeLifecycleStage, GenderType, PrismaClient, StaffVerificationStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { directoryConfig } from '../config';
import { DirectoryAuthRequest } from '../middlewares/contextAuth';
import { IdentitySyncService } from '../services/identitySyncService';
import {
  buildLabDocumentSlots,
  claimDocumentsInMediaService,
  cleanPhoneNumber,
  computeLabRegistrationProgress,
  resolveLabOwnerPhotoUrl,
  resolveProviderPhotoUrl,
  toNum,
  UUID_REGEX,
} from '../utils/directoryUtils';

export class DiagnosticPortalController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly identitySync: IdentitySyncService
  ) {}

  getOwnerCentreProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const [lab, userRef] = await Promise.all([
        this.prisma.labProfile.findUnique({
          where: { userId },
          include: { openingHours: true, customPricing: true, employees: true },
        }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);

      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre profile not found' });
      }

      const resolvedOwnerPhoto = resolveLabOwnerPhotoUrl(lab);
      const documents = buildLabDocumentSlots(lab);
      const registrationProgress = computeLabRegistrationProgress(lab, userRef);
      const activeStaff = lab.employees.filter((e) => e.isActive).length;
      const pendingStaff = lab.employees.filter((e) => e.verificationStatus === 'PENDING_VERIFICATION').length;
      const verifiedStaff = lab.employees.filter((e) => e.verificationStatus === 'VERIFIED').length;

      return res.json({
        success: true,
        lab: {
          ...lab,
          _id: lab.id,
          ownerPhoto: resolvedOwnerPhoto || lab.ownerPhoto || null,
          homeCollectionFee: toNum(lab.homeCollectionFee, 150),
          visitingChargeThreshold: toNum(lab.visitingChargeThreshold, 350),
          visitingChargeAmount: toNum(lab.visitingChargeAmount, 30),
        },
        personalInfo: {
          ownerFullName: lab.ownerFullName || lab.contactPerson || 'Lab Owner',
          ownerPhoto: resolvedOwnerPhoto || null,
          ownerPhotoDocId: lab.ownerPhotoDocId || null,
          phone: userRef?.phone || lab.phone || '',
          email: userRef?.email || lab.email || '',
          dob: lab.ownerDob || null,
          partnerId: userRef?.carePulseId || 'VT-LAB',
          registrationDate: userRef?.createdAt || lab.createdAt,
          verificationStatus: userRef?.verificationStatus || 'PENDING_VERIFICATION',
          rejectionReason: userRef?.rejectionReason || null,
        },
        businessInfo: {
          labName: lab.labName,
          businessType: lab.businessType || 'Diagnostic Pathology Laboratory',
          addressLine1: lab.addressLine1,
          addressLine2: lab.addressLine2 || '',
          landmark: lab.landmark || '',
          city: lab.city,
          district: lab.district || '',
          state: lab.state,
          pincode: lab.pincode,
          latitude: lab.latitude ?? null,
          longitude: lab.longitude ?? null,
          phone: lab.phone,
          email: lab.email,
          labCertNumber: lab.labCertNumber || '',
          labLicenseNumber: lab.labLicenseNumber || '',
          gstNumber: lab.gstNumber || '',
          dmltQualification: lab.dmltQualification || '',
          dmltCertNumber: lab.dmltCertNumber || '',
        },
        documents,
        registrationProgress,
        fleetSummary: {
          totalStaff: lab.employees.length,
          activeStaff,
          pendingStaff,
          verifiedStaff,
          maxLimit: directoryConfig.maxActiveEmployeesPerLab,
        },
        employeeCount: activeStaff,
        maxEmployees: directoryConfig.maxActiveEmployeesPerLab,
      });
    } catch (err) {
      return next(err);
    }
  };

  updateOwnerCentreProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const existing = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const b = req.body || {};
      const nextOwnerPhoto = b.ownerPhotoDocId
        ? `/api/v1/documents/profile-photo/${String(b.ownerPhotoDocId).trim()}`
        : b.ownerPhoto !== undefined
        ? b.ownerPhoto
          ? String(b.ownerPhoto).trim()
          : null
        : undefined;

      const updated = await this.prisma.$transaction(async (tx) => {
        const lab = await tx.labProfile.update({
          where: { userId },
          data: {
            labName: b.labName ? String(b.labName).trim() : undefined,
            businessType: b.businessType !== undefined ? String(b.businessType).trim() : undefined,
            contactPerson: b.contactPerson ? String(b.contactPerson).trim() : undefined,
            ownerFullName: b.ownerFullName ? String(b.ownerFullName).trim() : undefined,
            ownerDob: b.ownerDob !== undefined ? (b.ownerDob ? String(b.ownerDob).trim() : null) : undefined,
            ownerPhoto: nextOwnerPhoto,
            ownerPhotoDocId:
              b.ownerPhotoDocId && UUID_REGEX.test(b.ownerPhotoDocId) ? String(b.ownerPhotoDocId) : undefined,
            phone: b.phone ? String(b.phone).trim() : undefined,
            email: b.email ? String(b.email).trim() : undefined,
            addressLine1: b.addressLine1 ? String(b.addressLine1).trim() : undefined,
            addressLine2: b.addressLine2 !== undefined ? String(b.addressLine2).trim() : undefined,
            landmark: b.landmark !== undefined ? String(b.landmark).trim() : undefined,
            city: b.city ? String(b.city).trim() : undefined,
            district: b.district !== undefined ? String(b.district).trim() : undefined,
            state: b.state ? String(b.state).trim() : undefined,
            pincode: b.pincode ? String(b.pincode).trim() : undefined,
            latitude: b.latitude !== undefined && b.latitude !== '' && b.latitude !== null ? Number(b.latitude) : undefined,
            longitude:
              b.longitude !== undefined && b.longitude !== '' && b.longitude !== null ? Number(b.longitude) : undefined,
            labCertNumber: b.labCertNumber !== undefined ? String(b.labCertNumber).trim() : undefined,
            labLicenseNumber: b.labLicenseNumber !== undefined ? String(b.labLicenseNumber).trim() : undefined,
            gstNumber: b.gstNumber !== undefined ? String(b.gstNumber).trim() : undefined,
            dmltQualification: b.dmltQualification !== undefined ? String(b.dmltQualification).trim() : undefined,
            dmltCertNumber: b.dmltCertNumber !== undefined ? String(b.dmltCertNumber).trim() : undefined,
            description: b.description !== undefined ? b.description : undefined,
            photos: Array.isArray(b.photos) ? b.photos : undefined,
            homeSampleCollectionAvailable:
              b.homeSampleCollectionAvailable !== undefined ? Boolean(b.homeSampleCollectionAvailable) : undefined,
            labVisitAvailable: b.labVisitAvailable !== undefined ? Boolean(b.labVisitAvailable) : undefined,
            visitingChargeThreshold:
              b.visitingChargeThreshold != null ? Number(b.visitingChargeThreshold) : undefined,
            visitingChargeAmount: b.visitingChargeAmount != null ? Number(b.visitingChargeAmount) : undefined,
            lastRegistrationActivityAt: new Date(),
          },
        });

        if (Array.isArray(b.openingHours)) {
          for (const oh of b.openingHours) {
            if (!oh?.day) continue;
            await tx.labOpeningHour.upsert({
              where: { labProfileId_day: { labProfileId: lab.id, day: String(oh.day) } },
              create: {
                labProfileId: lab.id,
                day: String(oh.day),
                available: oh.available !== false,
                startTime: String(oh.startTime || '07:00'),
                endTime: String(oh.endTime || '19:00'),
              },
              update: {
                available: oh.available !== false,
                startTime: String(oh.startTime || '07:00'),
                endTime: String(oh.endTime || '19:00'),
              },
            });
          }
        }

        await writeOutboxEvent(tx, {
          eventType: 'directory.lab.updated',
          aggregateId: userId,
          payload: { userId, labId: lab.id, labName: lab.labName },
        });

        return lab;
      });

      const ownerDocIdsToClaim = [b.ownerPhotoDocId, b.labCertDocId, b.dmltCertDocId].filter(
        (id: unknown): id is string => typeof id === 'string' && UUID_REGEX.test(id)
      );
      if (ownerDocIdsToClaim.length > 0) {
        await claimDocumentsInMediaService(userId, ownerDocIdsToClaim);
      }

      return res.json({
        success: true,
        message: 'Diagnostic centre profile updated successfully',
        lab: { ...updated, _id: updated.id },
        ownerPhoto: resolveLabOwnerPhotoUrl(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerRegistrationProgress = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const [lab, userRef] = await Promise.all([
        this.prisma.labProfile.findUnique({ where: { userId } }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab profile not found' });
      }
      const documents = buildLabDocumentSlots(lab);
      const breakdown = computeLabRegistrationProgress(lab, userRef);

      await this.prisma.labProfile.update({
        where: { id: lab.id },
        data: {
          registrationProgress: breakdown.progressPercentage,
          currentRegistrationStep: breakdown.firstIncompleteStep,
          completedSteps: breakdown.completedSteps,
        },
      });

      return res.json({ success: true, breakdown, documents });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerCatalogue = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({
        where: { userId },
        include: { customPricing: true },
      });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const catalogTests = await this.identitySync.fetchLabTestsFromCatalog();
      if (catalogTests === null) {
        return res.status(503).json({
          success: false,
          message: 'Catalog Service temporarily unavailable to load test catalogue.',
        });
      }

      const customMap = new Map<string, { customPrice: number; isEnabled: boolean }>();
      for (const cp of lab.customPricing) {
        customMap.set(cp.serviceId, { customPrice: toNum(cp.customPrice), isEnabled: cp.isEnabled });
      }

      const catalogue = catalogTests.map((t: any) => {
        const custom = customMap.get(t.id);
        return {
          _id: t.id,
          id: t.id,
          name: t.name,
          description: t.description,
          originalPrice: t.originalPrice ?? t.basePrice,
          basePrice: t.basePrice,
          customPrice: custom ? custom.customPrice : t.basePrice,
          isEnabled: custom ? custom.isEnabled : true,
          visitChargeType: t.visitChargeType || 'FREE',
          visitChargeAmount: t.visitChargeAmount || 0,
          testCategory: t.testCategory || 'General Pathology',
        };
      });

      return res.json({ success: true, catalogue, count: catalogue.length });
    } catch (err) {
      return next(err);
    }
  };

  updateOwnerTestPricing = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const serviceId = req.params.serviceId || req.body?.serviceId;
      const { customPrice, isEnabled } = req.body || {};
      if (!serviceId || !UUID_REGEX.test(String(serviceId))) {
        return res.status(400).json({ success: false, message: 'Valid serviceId UUID is required' });
      }

      await this.prisma.labCustomPricing.upsert({
        where: { labProfileId_serviceId: { labProfileId: lab.id, serviceId: String(serviceId) } },
        create: {
          labProfileId: lab.id,
          serviceId: String(serviceId),
          customPrice: customPrice != null ? Math.max(0, Number(customPrice)) : 0,
          isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : true,
        },
        update: {
          customPrice: customPrice != null ? Math.max(0, Number(customPrice)) : undefined,
          isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : undefined,
        },
      });

      const allCustom = await this.prisma.labCustomPricing.findMany({ where: { labProfileId: lab.id } });
      return res.json({
        success: true,
        message: 'Test pricing updated for centre',
        customPricing: allCustom.map((c) => ({ ...c, customPrice: toNum(c.customPrice) })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerEmployees = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const employees = await this.prisma.diagnosticEmployee.findMany({
        where: { labId: lab.id },
        orderBy: { createdAt: 'desc' },
      });

      const enriched = employees.map((e) => ({
        ...e,
        _id: e.id,
        photo: resolveProviderPhotoUrl(e) || e.photo,
        rating: toNum(e.rating, 4.9),
        isEligibleForAssignment: Boolean(e.isActive && !e.isSuspended && e.verificationStatus === 'VERIFIED'),
      }));

      const activeCount = enriched.filter((e) => e.isActive && !e.isSuspended).length;
      const pendingStaff = enriched.filter((e) => e.verificationStatus === 'PENDING_VERIFICATION').length;
      const verifiedStaff = enriched.filter((e) => e.verificationStatus === 'VERIFIED').length;

      return res.json({
        success: true,
        employees: enriched,
        totalStaff: enriched.length,
        totalEmployees: enriched.length,
        activeCount,
        activeStaff: activeCount,
        activeEmployees: activeCount,
        pendingStaff,
        pendingVerification: pendingStaff,
        verifiedStaff,
        verifiedEmployees: verifiedStaff,
        maxLimit: directoryConfig.maxActiveEmployeesPerLab,
        canAddMore: activeCount < directoryConfig.maxActiveEmployeesPerLab,
      });
    } catch (err) {
      return next(err);
    }
  };

  createOwnerEmployee = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const activeCount = await this.prisma.diagnosticEmployee.count({
        where: { labId: lab.id, isActive: true },
      });
      if (activeCount >= directoryConfig.maxActiveEmployeesPerLab) {
        return res.status(400).json({
          success: false,
          message: `Maximum active staff limit reached (${directoryConfig.maxActiveEmployeesPerLab}). Deactivate an existing staff member before adding a new one.`,
        });
      }

      const b = req.body || {};
      if (!b.fullName || !b.phone) {
        return res.status(400).json({ success: false, message: 'Full name and mobile number are mandatory.' });
      }

      const cPhone = cleanPhoneNumber(String(b.phone));
      if (!cPhone || cPhone.length !== 10) {
        return res.status(400).json({
          success: false,
          message: 'A valid 10-digit Indian mobile number is required for the employee.',
        });
      }

      const [existingEmpPhone, existingUserRef] = await Promise.all([
        this.prisma.diagnosticEmployee.findFirst({ where: { phone: cPhone } }),
        this.prisma.directoryUserRef.findFirst({ where: { phone: cPhone } }),
      ]);
      if (existingEmpPhone || existingUserRef) {
        return res.status(409).json({
          success: false,
          message: 'This mobile number is already registered on Vitlojas. Each employee must have their own unique mobile number.',
        });
      }

      const resolvedPhoto =
        (b.photo && String(b.photo).trim()) ||
        (b.photoDocId ? `/api/v1/documents/profile-photo/${String(b.photoDocId).trim()}` : '');

      if (!resolvedPhoto) {
        return res.status(400).json({
          success: false,
          message: 'An individual real profile photograph is mandatory for every phlebotomist / staff member.',
        });
      }

      const ownerPhoto = resolveLabOwnerPhotoUrl(lab);
      if (ownerPhoto && resolvedPhoto === ownerPhoto) {
        return res.status(400).json({
          success: false,
          message: "Please upload the employee's own individual photograph rather than the Lab Owner's photo.",
        });
      }

      // Provision underlying LAB_EMPLOYEE user account + VIT-LAB-XXXX ID in Identity Service
      const empSeq = `VIT-LAB-${String((await this.prisma.diagnosticEmployee.count()) + 1).padStart(4, '0')}`;
      const idRes = await this.identitySync.createIdentityEmployeeAccount({
        phone: cPhone,
        email: b.email ? String(b.email).trim().toLowerCase() : undefined,
        employeeId: empSeq,
      });

      if (!idRes.ok || !idRes.user?.id) {
        return res.status(idRes.status || 400).json({
          success: false,
          message: idRes.message || 'Unable to provision employee login account.',
        });
      }

      const empUser = idRes.user;
      const finalEmployeeId = empUser.carePulseId || empSeq;
      const hasDocs = Boolean(b.idProofDocId || b.dmltCertDocId || b.qualificationDocId);
      const initialStage = hasDocs ? EmployeeLifecycleStage.UNDER_REVIEW : EmployeeLifecycleStage.DOCUMENTS_PENDING;

      const created = await this.prisma.$transaction(async (tx) => {
        await tx.directoryUserRef.upsert({
          where: { userId: empUser.id },
          create: {
            userId: empUser.id,
            carePulseId: finalEmployeeId,
            email: empUser.email,
            phone: cPhone,
            role: 'LAB_EMPLOYEE',
            verificationStatus: 'PENDING_VERIFICATION',
            isPhoneVerified: true,
            isActive: true,
            isBlocked: false,
          },
          update: { phone: cPhone, carePulseId: finalEmployeeId },
        });

        const emp = await tx.diagnosticEmployee.create({
          data: {
            labId: lab.id,
            labOwnerUserId: userId,
            userId: empUser.id,
            employeeId: finalEmployeeId,
            fullName: String(b.fullName).trim(),
            phone: cPhone,
            email: b.email ? String(b.email).trim().toLowerCase() : null,
            dob: b.dob ? String(b.dob).trim() : null,
            gender:
              b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).toUpperCase())
                ? (String(b.gender).toUpperCase() as GenderType)
                : GenderType.OTHER,
            photo: resolvedPhoto,
            photoDocId: b.photoDocId && UUID_REGEX.test(b.photoDocId) ? b.photoDocId : null,
            professionalCategory: b.professionalCategory ? String(b.professionalCategory).trim() : 'Phlebotomist',
            qualification: b.qualification ? String(b.qualification).trim() : 'DMLT / Certified Phlebotomist',
            experienceYears: b.experienceYears != null ? Math.max(0, Number(b.experienceYears)) : 1,
            specialization: b.specialization ? String(b.specialization).trim() : 'Home Blood Sample Collection',
            previousWorkExperience: b.previousWorkExperience ? String(b.previousWorkExperience).trim() : '',
            dmltCertDocId: b.dmltCertDocId && UUID_REGEX.test(b.dmltCertDocId) ? b.dmltCertDocId : null,
            qualificationDocId: b.qualificationDocId && UUID_REGEX.test(b.qualificationDocId) ? b.qualificationDocId : null,
            idProofDocId: b.idProofDocId && UUID_REGEX.test(b.idProofDocId) ? b.idProofDocId : null,
            otherDocIds: Array.isArray(b.otherDocIds) ? b.otherDocIds.filter((x: string) => UUID_REGEX.test(x)) : [],
            verificationStatus: StaffVerificationStatus.PENDING_VERIFICATION,
            lifecycleStage: initialStage,
            role:
              b.role && ['PHLEBOTOMIST', 'LAB_TECHNICIAN', 'SAMPLE_COLLECTOR', 'COORDINATOR'].includes(String(b.role))
                ? (String(b.role) as DiagnosticEmployeeRole)
                : DiagnosticEmployeeRole.PHLEBOTOMIST,
            isActive: true,
            isSuspended: false,
            isAvailable: true,
          },
        });

        await tx.directoryAuditLog.create({
          data: {
            actorUserId: userId,
            actorRole: req.user!.role,
            action: 'CREATE_EMPLOYEE',
            targetType: 'DIAGNOSTIC_EMPLOYEE',
            targetId: emp.id,
            reason: `Lab Owner created employee ${emp.employeeId}`,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'directory.employee.created',
          aggregateId: emp.id,
          payload: { employeeDbId: emp.id, employeeId: emp.employeeId, labId: lab.id, userId: empUser.id, phone: cPhone },
        });

        return emp;
      });

      return res.status(201).json({
        success: true,
        message: `Employee ${created.fullName} (${created.employeeId}) created and submitted for Admin Verification.`,
        employeeId: created.employeeId,
        employee: { ...created, _id: created.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleEmployeeStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
      }

      const { id } = req.params;
      const existing = await this.prisma.diagnosticEmployee.findFirst({
        where: { id, labId: lab.id },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Employee not found' });
      }

      const nextActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : !existing.isActive;
      if (nextActive && !existing.isActive) {
        const activeCount = await this.prisma.diagnosticEmployee.count({
          where: { labId: lab.id, isActive: true },
        });
        if (activeCount >= directoryConfig.maxActiveEmployeesPerLab) {
          return res.status(400).json({
            success: false,
            message: `Cannot activate: Maximum ${directoryConfig.maxActiveEmployeesPerLab} active employee limit reached.`,
          });
        }
      }

      const nextStage: EmployeeLifecycleStage = nextActive
        ? existing.verificationStatus === 'VERIFIED'
          ? EmployeeLifecycleStage.ACTIVE
          : EmployeeLifecycleStage.UNDER_REVIEW
        : EmployeeLifecycleStage.INACTIVE;

      const updated = await this.prisma.$transaction(async (tx) => {
        const emp = await tx.diagnosticEmployee.update({
          where: { id: existing.id },
          data: { isActive: nextActive, isSuspended: !nextActive, lifecycleStage: nextStage },
        });
        await tx.directoryUserRef.updateMany({
          where: { userId: existing.userId },
          data: { isActive: nextActive },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.employee.status_updated',
          aggregateId: emp.id,
          payload: { employeeDbId: emp.id, isActive: nextActive },
        });
        return emp;
      });

      await this.identitySync.syncUserStatusToIdentity(existing.userId, {
        isActive: nextActive,
        adminId: userId,
      });

      return res.json({
        success: true,
        message: `Employee ${updated.isActive ? 'activated' : 'deactivated'} successfully`,
        employee: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  // Lab Employee Self Portal (Strictly isolated to own userId)
  getEmployeeProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const employee = await this.prisma.diagnosticEmployee.findUnique({
        where: { userId },
        include: { labProfile: true },
      });
      if (!employee) {
        return res.status(403).json({ success: false, message: 'Lab employee record not found' });
      }

      const resolvedPhoto = resolveProviderPhotoUrl(employee) || employee.photo;
      const lab = employee.labProfile;

      return res.json({
        success: true,
        employee: {
          ...employee,
          _id: employee.id,
          photo: resolvedPhoto,
          rating: toNum(employee.rating, 4.9),
        },
        personalInfo: {
          fullName: employee.fullName,
          photo: resolvedPhoto,
          phone: employee.phone,
          email: employee.email || '',
          dob: employee.dob || '',
          gender: employee.gender,
          employeeId: employee.employeeId,
        },
        professionalInfo: {
          professionalCategory: employee.professionalCategory,
          qualification: employee.qualification,
          experienceYears: employee.experienceYears,
          specialization: employee.specialization,
          previousWorkExperience: employee.previousWorkExperience,
        },
        employmentInfo: {
          labName: lab?.labName || 'Diagnostic Laboratory',
          labOwnerName: lab?.ownerFullName || lab?.contactPerson || 'Lab Owner',
          labCity: lab?.city || '',
          joiningDate: employee.joiningDate,
          isActive: employee.isActive,
          isSuspended: employee.isSuspended,
          verificationStatus: employee.verificationStatus,
          lifecycleStage: employee.lifecycleStage,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateEmployeeProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const employee = await this.prisma.diagnosticEmployee.findUnique({ where: { userId } });
      if (!employee) {
        return res.status(403).json({ success: false, message: 'Lab employee record not found' });
      }

      const b = req.body || {};
      if (b.labId || b.labOwnerUserId || b.verificationStatus || b.employeeId) {
        return res.status(403).json({
          success: false,
          message: 'Employees cannot modify their laboratory association, Employee ID, or verification status.',
        });
      }

      const validPhotoDocId =
        b.photoDocId && UUID_REGEX.test(String(b.photoDocId)) ? String(b.photoDocId) : undefined;
      const nextPhoto = validPhotoDocId
        ? `/api/v1/documents/profile-photo/${validPhotoDocId}`
        : b.photo !== undefined && String(b.photo).trim()
        ? String(b.photo).trim()
        : undefined;

      const updated = await this.prisma.diagnosticEmployee.update({
        where: { userId },
        data: {
          fullName: b.fullName && String(b.fullName).trim() ? String(b.fullName).trim() : undefined,
          email: b.email !== undefined ? (b.email ? String(b.email).trim().toLowerCase() : null) : undefined,
          dob: b.dob !== undefined ? (b.dob ? String(b.dob).trim() : null) : undefined,
          photo: nextPhoto,
          photoDocId: validPhotoDocId,
          gender:
            b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).toUpperCase())
              ? (String(b.gender).toUpperCase() as GenderType)
              : undefined,
          isAvailable: b.isAvailable !== undefined ? Boolean(b.isAvailable) : undefined,
          specialization: b.specialization !== undefined ? String(b.specialization).trim() : undefined,
        },
      });

      if (validPhotoDocId) {
        await claimDocumentsInMediaService(userId, [validPhotoDocId]);
      }

      return res.json({
        success: true,
        message: 'Employee profile updated successfully.',
        employee: {
          ...updated,
          _id: updated.id,
          photo:
            updated.photo ||
            (updated.photoDocId ? `/api/v1/documents/profile-photo/${updated.photoDocId}` : null),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getOwnerFinancials = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(
          `${directoryConfig.paymentServiceUrl}/api/v1/settlements/internal/owner-financials/${encodeURIComponent(userId)}`,
          {
            method: 'GET',
            headers: {
              'x-internal-service-secret': directoryConfig.internalServiceSecret,
              'x-user-id': userId,
              'x-user-role': req.user!.role,
            },
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        const json: any = await resp.json().catch(() => null);
        if (!resp.ok) {
          return res.status(resp.status).json(
            json || { success: false, message: 'Failed to retrieve owner financial metrics' }
          );
        }
        return res.json(json);
      } catch (err: any) {
        clearTimeout(timer);
        return res.status(502).json({
          success: false,
          message: err?.message || 'Payment service unavailable',
        });
      }
    } catch (err) {
      return next(err);
    }
  };
}

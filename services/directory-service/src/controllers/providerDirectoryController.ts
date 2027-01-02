import { AvailabilityStatus, CourseStatus, ExperienceType, GenderType, PrismaClient, StaffVerificationStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { directoryConfig } from '../config';
import { DirectoryAuthRequest } from '../middlewares/contextAuth';
import {
  buildProviderDocumentsList,
  buildProviderNestedDetails,
  calculateHaversineDistance,
  calculateProviderRegistrationBreakdown,
  claimDocumentsInMediaService,
  collectProviderDocIds,
  fetchCatalogCategoriesMap,
  fetchDocumentsMetaFromMedia,
  maskBankAccountNumber,
  resolveProviderPhotoUrl,
  sanitizePublicProvider,
  toNum,
  UUID_REGEX,
} from '../utils/directoryUtils';

export class ProviderDirectoryController {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Fetches provider profile with a brief retry to absorb async registration outbox propagation.
   */
  private async findProviderWithOutboxGrace(userId: string, include?: any) {
    let [profile, userRef] = await Promise.all([
      this.prisma.providerProfile.findUnique({ where: { userId }, ...(include ? { include } : {}) }),
      this.prisma.directoryUserRef.findUnique({ where: { userId } }),
    ]);

    if (!profile) {
      await new Promise((r) => setTimeout(r, 450));
      [profile, userRef] = await Promise.all([
        this.prisma.providerProfile.findUnique({ where: { userId }, ...(include ? { include } : {}) }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);
    }

    return { profile, userRef };
  }

  getPublicProviders = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { categoryId, homeVisit, clinicVisit, city, gender, lat, lng, latitude, longitude, radius, q, page, limit } = req.query;

      const rawLat = lat !== undefined ? lat : latitude;
      const rawLng = lng !== undefined ? lng : longitude;
      const userLat = rawLat !== undefined && String(rawLat).trim() !== '' && !isNaN(Number(rawLat)) ? Number(rawLat) : undefined;
      const userLng = rawLng !== undefined && String(rawLng).trim() !== '' && !isNaN(Number(rawLng)) ? Number(rawLng) : undefined;

      // A3: never silently return unfiltered results when a radius filter is explicitly requested without coordinates!
      const radiusRequested = radius !== undefined && String(radius).trim() !== '' && String(radius).trim().toLowerCase() !== 'all';
      if (radiusRequested && (userLat === undefined || userLng === undefined)) {
        return res.status(400).json({
          success: false,
          code: 'LOCATION_REQUIRED',
          message: 'Please allow location access or select a saved address to filter results by distance.',
        });
      }

      const verifiedUsers = await this.prisma.directoryUserRef.findMany({
        where: {
          role: 'PROVIDER',
          verificationStatus: 'VERIFIED',
          isActive: true,
          isBlocked: false,
        },
      });
      const verifiedUserIds = verifiedUsers.map((u) => u.userId);
      const userMap = new Map(verifiedUsers.map((u) => [u.userId, u]));

      const pageNum = Math.max(1, Number(page || 1));
      const limitNum = Math.min(100, Math.max(1, Number(limit || 50)));

      if (verifiedUserIds.length === 0) {
        return res.json({ success: true, count: 0, providers: [], pagination: { page: pageNum, limit: limitNum, total: 0, totalPages: 0 } });
      }

      const where: any = {
        userId: { in: verifiedUserIds },
        isCashSettlementOverdue: false,
      };
      if (categoryId && UUID_REGEX.test(String(categoryId))) where.categoryId = String(categoryId);
      if (homeVisit === 'true') where.homeVisitAvailable = true;
      if (clinicVisit === 'true') where.clinicVisitAvailable = true;
      if (city && String(city).trim()) where.city = { contains: String(city).trim(), mode: 'insensitive' };
      if (gender && ['MALE', 'FEMALE'].includes(String(gender).trim().toUpperCase())) {
        where.gender = String(gender).trim().toUpperCase() as GenderType;
      }
      if (q && String(q).trim()) {
        const searchStr = String(q).trim();
        where.OR = [
          { fullName: { contains: searchStr, mode: 'insensitive' } },
          { qualification: { contains: searchStr, mode: 'insensitive' } },
          { bio: { contains: searchStr, mode: 'insensitive' } },
          { city: { contains: searchStr, mode: 'insensitive' } },
        ];
      }

      const providers = await this.prisma.providerProfile.findMany({
        where,
        include: { workingHours: true },
        orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
      });

      const maxRadiusKm = radiusRequested && !isNaN(Number(radius)) && Number(radius) > 0 ? Number(radius) : 5.0;

      let sanitized = providers.map((p) => {
        const dto: any = sanitizePublicProvider(p, userMap.get(p.userId));
        if (userLat !== undefined && userLng !== undefined && p.latitude != null && p.longitude != null) {
          const distanceKm = calculateHaversineDistance(userLat, userLng, p.latitude, p.longitude);
          dto.distanceKm = distanceKm;
          dto.formattedDistance = `${distanceKm} KM`;
        }
        return dto;
      });

      if (userLat !== undefined && userLng !== undefined) {
        sanitized = sanitized
          .filter((p) => p.distanceKm !== undefined && p.distanceKm <= maxRadiusKm)
          .sort((a, b) => a.distanceKm - b.distanceKm);
      }

      const total = sanitized.length;
      const startIdx = (pageNum - 1) * limitNum;
      const paged = sanitized.slice(startIdx, startIdx + limitNum);

      return res.json({
        success: true,
        count: paged.length,
        total,
        providers: paged,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / limitNum),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getProviderById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const isUuid = UUID_REGEX.test(id);
      const isLegacyMongoId = /^[0-9a-f]{24}$/i.test(id);
      if (!isUuid && !isLegacyMongoId) {
        return res.status(400).json({ success: false, message: 'Invalid provider identifier.' });
      }
      const orClauses: any[] = [];
      if (isUuid) orClauses.push({ id }, { userId: id });
      if (isLegacyMongoId) orClauses.push({ legacyMongoId: id });

      const provider = await this.prisma.providerProfile.findFirst({
        where: { OR: orClauses },
        include: { workingHours: true },
      });

      if (!provider) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: provider.userId } });
      if (userRef && (userRef.isBlocked || !userRef.isActive)) {
        return res.status(404).json({ success: false, message: 'Provider is temporarily unavailable.' });
      }

      return res.json({ success: true, provider: sanitizePublicProvider(provider, userRef) });
    } catch (err) {
      return next(err);
    }
  };

  getOwnProviderProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { profile, userRef } = await this.findProviderWithOutboxGrace(userId, {
        workingHours: true,
        workplaceExperiences: true,
      });

      if (!profile) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }

      const [mediaDocs, categoryMap] = await Promise.all([
        fetchDocumentsMetaFromMedia({ userId, docIds: collectProviderDocIds(profile) }),
        fetchCatalogCategoriesMap(),
      ]);
      const documents = buildProviderDocumentsList(profile, mediaDocs);
      const nested = buildProviderNestedDetails(profile, categoryMap);
      const resolvedPhoto = resolveProviderPhotoUrl(profile);
      const userObj = userRef || { id: userId, _id: userId, email: req.user?.email, role: req.user!.role };

      return res.json({
        success: true,
        profile: {
          ...profile,
          _id: profile.id,
          ...nested,
          photo: resolvedPhoto || profile.photo,
          chargesPerSession: toNum(profile.chargesPerSession),
          rating: toNum(profile.rating, 5.0),
          bankDetails: {
            accountHolderName: profile.bankAccountHolderName || '',
            maskedAccountNumber: maskBankAccountNumber(profile.bankAccountNumber),
            ifscCode: profile.bankIfscCode || '',
            bankName: profile.bankName || '',
            isSubmitted: profile.bankIsSubmitted,
          },
          user: userObj,
        },
        documents,
        user: { ...userObj, _id: userId },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateOwnProviderProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const existing = await this.prisma.providerProfile.findUnique({ where: { userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }

      const b = req.body || {};
      const genderVal =
        b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).trim().toUpperCase())
          ? (String(b.gender).trim().toUpperCase() as GenderType)
          : undefined;

      const validProfilePhotoDocId =
        b.profilePhotoDocId && UUID_REGEX.test(String(b.profilePhotoDocId)) ? String(b.profilePhotoDocId) : undefined;
      const validSelfieDocId =
        b.selfieDocId && UUID_REGEX.test(String(b.selfieDocId)) ? String(b.selfieDocId) : undefined;
      const nextPhoto =
        b.photo !== undefined
          ? b.photo
          : validProfilePhotoDocId
          ? `/api/v1/documents/profile-photo/${validProfilePhotoDocId}`
          : validSelfieDocId
          ? `/api/v1/documents/profile-photo/${validSelfieDocId}`
          : undefined;

      const updated = await this.prisma.$transaction(async (tx) => {
        const profile = await tx.providerProfile.update({
          where: { userId },
          data: {
            fullName: b.fullName ? String(b.fullName).trim() : undefined,
            photo: nextPhoto,
            profilePhotoDocId: validProfilePhotoDocId !== undefined ? validProfilePhotoDocId : b.profilePhotoDocId !== undefined ? b.profilePhotoDocId : undefined,
            selfieDocId: validSelfieDocId !== undefined ? validSelfieDocId : b.selfieDocId !== undefined ? b.selfieDocId : undefined,
            qualification: b.qualification ? String(b.qualification).trim() : undefined,
            experienceYears: b.experienceYears !== undefined ? Number(b.experienceYears) : undefined,
            bio: b.bio !== undefined ? b.bio : undefined,
            chargesPerSession: b.chargesPerSession !== undefined ? Number(b.chargesPerSession) : undefined,
            homeVisitAvailable: b.homeVisitAvailable !== undefined ? Boolean(b.homeVisitAvailable) : undefined,
            clinicVisitAvailable: b.clinicVisitAvailable !== undefined ? Boolean(b.clinicVisitAvailable) : undefined,
            serviceLocations: Array.isArray(b.serviceLocations) ? b.serviceLocations : undefined,
            servicesOfferedIds: Array.isArray(b.servicesOffered)
              ? b.servicesOffered.filter((x: string) => UUID_REGEX.test(x))
              : undefined,
            address: b.address !== undefined ? b.address : undefined,
            houseNumber: b.houseNumber !== undefined ? b.houseNumber : undefined,
            buildingName: b.buildingName !== undefined ? b.buildingName : undefined,
            street: b.street !== undefined ? b.street : undefined,
            landmark: b.landmark !== undefined ? b.landmark : undefined,
            city: b.city !== undefined ? b.city : undefined,
            district: b.district !== undefined ? b.district : undefined,
            state: b.state !== undefined ? b.state : undefined,
            pincode: b.pincode !== undefined ? b.pincode : undefined,
            gender: genderVal,
          },
          include: { workingHours: true },
        });

        if (Array.isArray(b.workingHours)) {
          for (const wh of b.workingHours) {
            if (!wh?.day) continue;
            await tx.providerWorkingHour.upsert({
              where: { providerProfileId_day: { providerProfileId: profile.id, day: String(wh.day) } },
              create: {
                providerProfileId: profile.id,
                day: String(wh.day),
                available: wh.available !== false,
                startTime: String(wh.startTime || '09:00'),
                endTime: String(wh.endTime || '18:00'),
              },
              update: {
                available: wh.available !== false,
                startTime: String(wh.startTime || '09:00'),
                endTime: String(wh.endTime || '18:00'),
              },
            });
          }
        }

        await writeOutboxEvent(tx, {
          eventType: 'directory.provider.updated',
          aggregateId: userId,
          payload: { userId, providerProfileId: profile.id, fullName: profile.fullName },
        });

        return profile;
      });

      const docIdsToClaim = [validProfilePhotoDocId, validSelfieDocId].filter(
        (id): id is string => Boolean(id)
      );
      if (docIdsToClaim.length > 0) {
        await claimDocumentsInMediaService(userId, docIdsToClaim);
      }

      const resolvedPhoto = resolveProviderPhotoUrl(updated);
      return res.json({
        success: true,
        message: 'Profile updated successfully',
        profile: { ...updated, _id: updated.id, photo: resolvedPhoto || updated.photo },
      });
    } catch (err) {
      return next(err);
    }
  };

  getProviderAvailability = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { profile, userRef } = await this.findProviderWithOutboxGrace(userId);

      if (!profile) {
        return res.status(404).json({ success: false, message: 'Provider profile not found for this account.' });
      }

      const isAvailable = Boolean(profile.isAvailable);
      const availabilityStatus = profile.availabilityStatus || (isAvailable ? 'available' : 'offline');
      const isVerified = userRef?.verificationStatus === 'VERIFIED';
      const isNotBlocked = !userRef?.isBlocked && (userRef?.isActive ?? true);
      const isSettlementClear = !profile.isCashSettlementOverdue;
      const isEligibleForRequests = isAvailable && isVerified && isNotBlocked && isSettlementClear;

      return res.json({
        success: true,
        isAvailable,
        availabilityStatus,
        isEligibleForRequests,
        verificationStatus: userRef?.verificationStatus || 'PENDING_VERIFICATION',
        isBlocked: userRef?.isBlocked || false,
        isCashSettlementOverdue: profile.isCashSettlementOverdue,
        lastAvailabilityToggleAt: profile.lastAvailabilityToggleAt,
      });
    } catch (err) {
      return next(err);
    }
  };

  updateProviderAvailability = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { profile, userRef } = await this.findProviderWithOutboxGrace(userId);
      if (!profile) {
        return res.status(404).json({ success: false, message: 'Provider profile not found.' });
      }

      const { isAvailable: rawIsAvailable, availabilityStatus: rawStatus } = req.body || {};
      let nextAvailable = !profile.isAvailable;
      if (typeof rawIsAvailable === 'boolean') nextAvailable = rawIsAvailable;
      else if (rawStatus === 'available' || rawStatus === 'offline') nextAvailable = rawStatus === 'available';

      const isVerified = userRef?.verificationStatus === 'VERIFIED';
      const isNotBlocked = !userRef?.isBlocked && (userRef?.isActive ?? true);
      if (nextAvailable && (!isVerified || !isNotBlocked)) {
        return res.status(403).json({
          success: false,
          message: !isVerified
            ? 'Your account must be verified by an administrator before going ONLINE.'
            : 'Your account is currently inactive or blocked and cannot go ONLINE.',
        });
      }

      const nextStatus: AvailabilityStatus = nextAvailable ? AvailabilityStatus.available : AvailabilityStatus.offline;
      const now = new Date();

      const updated = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.providerProfile.update({
          where: { userId },
          data: {
            isAvailable: nextAvailable,
            availabilityStatus: nextStatus,
            lastAvailabilityToggleAt: now,
          },
        });
        await tx.directoryAuditLog.create({
          data: {
            actorUserId: userId,
            actorRole: req.user!.role,
            action: 'TOGGLE_AVAILABILITY',
            targetType: 'PROVIDER_PROFILE',
            targetId: saved.id,
            reason: `Availability changed to ${nextStatus}`,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.provider.availability_updated',
          aggregateId: userId,
          payload: { userId, isAvailable: nextAvailable, availabilityStatus: nextStatus },
        });
        return saved;
      });

      const isEligibleForRequests = nextAvailable && isVerified && isNotBlocked && !updated.isCashSettlementOverdue;

      return res.json({
        success: true,
        message: nextAvailable
          ? 'You are now ONLINE and ready to receive service requests.'
          : 'You are now OFFLINE and paused from incoming requests.',
        isAvailable: updated.isAvailable,
        availabilityStatus: updated.availabilityStatus,
        isEligibleForRequests,
        lastAvailabilityToggleAt: updated.lastAvailabilityToggleAt,
      });
    } catch (err) {
      return next(err);
    }
  };

  getRegistrationProgress = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      let [profile, userRef] = await Promise.all([
        this.prisma.providerProfile.findUnique({ where: { userId } }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);

      if (!profile) {
        await new Promise((r) => setTimeout(r, 450));
        [profile, userRef] = await Promise.all([
          this.prisma.providerProfile.findUnique({ where: { userId } }),
          this.prisma.directoryUserRef.findUnique({ where: { userId } }),
        ]);
      }

      if (!profile) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }

      const [breakdown, mediaDocs] = await Promise.all([
        Promise.resolve(calculateProviderRegistrationBreakdown(profile, userRef)),
        fetchDocumentsMetaFromMedia({ userId, docIds: collectProviderDocIds(profile) }),
      ]);
      const documents = buildProviderDocumentsList(profile, mediaDocs);

      await this.prisma.providerProfile.update({
        where: { id: profile.id },
        data: {
          registrationProgress: breakdown.progressPercentage,
          completedSteps: breakdown.completedSections,
        },
      });

      return res.json({
        success: true,
        breakdown,
        documents,
        profile: {
          id: profile.id,
          _id: profile.id,
          fullName: profile.fullName,
          gender: profile.gender,
          qualification: profile.qualification,
          categoryId: profile.categoryId,
          aadhaarDocId: profile.aadhaarDocId,
          panDocId: profile.panDocId,
          degreeDocId: profile.degreeDocId,
          studentIdDocId: profile.studentIdDocId,
          profilePhotoDocId: profile.profilePhotoDocId,
          experienceCertDocId: profile.experienceCertDocId,
          education: {
            collegeName: profile.collegeName,
            courseName: profile.courseName,
            courseStatus: profile.courseStatus,
            startYear: profile.courseStartYear,
            completionYear: profile.courseCompletionYear,
            studentIdNumber: profile.studentIdNumber,
          },
          experienceType: profile.experienceType,
          experienceValue: profile.experienceValue,
          experienceYears: profile.experienceYears,
          isNurse: profile.isNurse,
          bankDetails: {
            accountHolderName: profile.bankAccountHolderName || '',
            bankName: profile.bankName || '',
            ifscCode: profile.bankIfscCode || '',
            maskedAccountNumber: breakdown.sections.bank.maskedAccountNumber,
          },
          city: profile.city || profile.serviceLocations?.[0] || '',
          address: profile.address || '',
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  saveRegistrationProgress = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const existing = await this.prisma.providerProfile.findUnique({ where: { userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }

      const b = req.body || {};
      const expNum =
        b.experienceValue !== undefined
          ? Number(b.experienceValue)
          : b.experienceYears !== undefined
          ? Number(b.experienceYears)
          : undefined;
      const validProfilePhotoDocId =
        b.profilePhotoDocId && UUID_REGEX.test(String(b.profilePhotoDocId)) ? String(b.profilePhotoDocId) : undefined;
      const validSelfieDocId =
        b.selfieDocId && UUID_REGEX.test(String(b.selfieDocId)) ? String(b.selfieDocId) : undefined;
      const syncedPhoto =
        b.photo && String(b.photo).trim()
          ? String(b.photo).trim()
          : validProfilePhotoDocId
          ? `/api/v1/documents/profile-photo/${validProfilePhotoDocId}`
          : validSelfieDocId
          ? `/api/v1/documents/profile-photo/${validSelfieDocId}`
          : undefined;

      const updated = await this.prisma.providerProfile.update({
        where: { userId },
        data: {
          fullName: b.fullName ? String(b.fullName).trim() : undefined,
          gender:
            b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).toUpperCase())
              ? (String(b.gender).toUpperCase() as GenderType)
              : undefined,
          photo: syncedPhoto,
          city: b.city ? String(b.city).trim() : undefined,
          serviceLocations: b.city && existing.serviceLocations.length === 0 ? [String(b.city).trim()] : undefined,
          address: b.address ? String(b.address).trim() : undefined,
          categoryId: b.category && UUID_REGEX.test(String(b.category)) ? String(b.category) : undefined,
          qualification: b.qualification ? String(b.qualification).trim() : undefined,
          experienceType: b.experienceType ? (b.experienceType as ExperienceType) : undefined,
          experienceValue: expNum,
          experienceYears: expNum,
          collegeName: b.education?.collegeName ?? undefined,
          courseName: b.education?.courseName ?? undefined,
          courseStatus: b.education?.courseStatus ? (b.education.courseStatus as CourseStatus) : undefined,
          courseStartYear: b.education?.startYear ? Number(b.education.startYear) : undefined,
          courseCompletionYear: b.education?.completionYear ? Number(b.education.completionYear) : undefined,
          studentIdNumber: b.education?.studentIdNumber ?? undefined,
          isNurse: b.isNurse !== undefined ? Boolean(b.isNurse) : undefined,
          nursingQualification: b.nursingDetails?.qualification ?? undefined,
          nursingRegistrationNumber: b.nursingDetails?.registrationNumber ?? undefined,
          nursingDegreeDocId: b.nursingDetails?.degreeDocId && UUID_REGEX.test(b.nursingDetails.degreeDocId) ? b.nursingDetails.degreeDocId : undefined,
          nursingRegistrationDocId:
            b.nursingDetails?.registrationDocId && UUID_REGEX.test(b.nursingDetails.registrationDocId)
              ? b.nursingDetails.registrationDocId
              : undefined,
          aadhaarDocId: b.aadhaarDocId && UUID_REGEX.test(b.aadhaarDocId) ? b.aadhaarDocId : undefined,
          panDocId: b.panDocId && UUID_REGEX.test(b.panDocId) ? b.panDocId : undefined,
          degreeDocId: b.degreeDocId && UUID_REGEX.test(b.degreeDocId) ? b.degreeDocId : undefined,
          studentIdDocId: b.studentIdDocId && UUID_REGEX.test(b.studentIdDocId) ? b.studentIdDocId : undefined,
          profilePhotoDocId: b.profilePhotoDocId && UUID_REGEX.test(b.profilePhotoDocId) ? b.profilePhotoDocId : undefined,
          selfieDocId: b.selfieDocId && UUID_REGEX.test(b.selfieDocId) ? b.selfieDocId : undefined,
          experienceCertDocId: b.experienceCertDocId && UUID_REGEX.test(b.experienceCertDocId) ? b.experienceCertDocId : undefined,
          labCertDocId: b.labCertDocId && UUID_REGEX.test(b.labCertDocId) ? b.labCertDocId : undefined,
          bankAccountHolderName: b.bankDetails?.accountHolderName ? String(b.bankDetails.accountHolderName).trim() : undefined,
          bankAccountNumber: b.bankDetails?.accountNumber ? String(b.bankDetails.accountNumber).trim() : undefined,
          bankIfscCode: b.bankDetails?.ifscCode ? String(b.bankDetails.ifscCode).trim().toUpperCase() : undefined,
          bankName: b.bankDetails?.bankName ? String(b.bankDetails.bankName).trim() : undefined,
          bankIsSubmitted: b.bankDetails ? true : undefined,
          currentRegistrationStep:
            b.step && Number(b.step) >= 1 && Number(b.step) <= 5 ? Number(b.step) : undefined,
          lastRegistrationActivityAt: new Date(),
        },
      });

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId } });
      const breakdown = calculateProviderRegistrationBreakdown(updated, userRef);

      await this.prisma.providerProfile.update({
        where: { id: updated.id },
        data: {
          registrationProgress: breakdown.progressPercentage,
          completedSteps: breakdown.completedSections,
        },
      });

      const docIdsToClaim = [
        b.aadhaarDocId,
        b.panDocId,
        b.degreeDocId,
        b.studentIdDocId,
        b.profilePhotoDocId,
        b.selfieDocId,
        b.experienceCertDocId,
        b.labCertDocId,
        b.nursingDetails?.degreeDocId,
        b.nursingDetails?.registrationDocId,
      ].filter((id: unknown): id is string => typeof id === 'string' && UUID_REGEX.test(id));
      if (docIdsToClaim.length > 0) {
        await claimDocumentsInMediaService(userId, docIdsToClaim);
      }

      return res.json({
        success: true,
        message: 'Registration progress saved successfully',
        breakdown,
        currentStep: updated.currentRegistrationStep,
      });
    } catch (err) {
      return next(err);
    }
  };

  submitRegistration = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const [profile, userRef] = await Promise.all([
        this.prisma.providerProfile.findUnique({ where: { userId } }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);

      if (!profile) {
        return res.status(400).json({ success: false, message: 'Provider profile record not found' });
      }

      if (userRef?.verificationStatus === 'REJECTED' && userRef.reapplyAfter && new Date(userRef.reapplyAfter) > new Date()) {
        const reapplyDateStr = new Date(userRef.reapplyAfter).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        return res.status(403).json({
          success: false,
          code: 'REAPPLY_COOLDOWN_ACTIVE',
          message: `Application was rejected. You may reapply after ${reapplyDateStr}.`,
          rejectionReason: userRef.rejectionReason,
          reapplyAfter: userRef.reapplyAfter,
        });
      }

      const breakdown = calculateProviderRegistrationBreakdown(profile, userRef);
      if (!breakdown.sections.submission.canSubmit && userRef?.verificationStatus !== 'VERIFIED') {
        return res.status(400).json({
          success: false,
          message: 'Cannot submit registration. Mandatory requirements are incomplete.',
          missingRequirements: breakdown.missingRequirements,
        });
      }

      const completedSteps = Array.from(new Set([...(profile.completedSteps || []), 'SUBMISSION']));
      const saved = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.providerProfile.update({
          where: { userId },
          data: {
            registrationCompletedAt: new Date(),
            registrationProgress: 100,
            completedSteps,
            lastRegistrationActivityAt: new Date(),
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.provider.registration_submitted',
          aggregateId: userId,
          payload: { userId, providerProfileId: updated.id, fullName: updated.fullName },
        });
        return updated;
      });

      return res.json({
        success: true,
        message: 'Provider registration submitted successfully. Your profile is now under review by Admin.',
        registrationCompletedAt: saved.registrationCompletedAt,
        verificationStatus: userRef?.verificationStatus || 'PENDING_VERIFICATION',
      });
    } catch (err) {
      return next(err);
    }
  };

  // Provider Team Management (Max 10 healthcare professionals)
  getProviderTeamMembers = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const members = await this.prisma.providerTeamMember.findMany({
        where: { providerUserId: userId },
        orderBy: { createdAt: 'desc' },
      });

      const enriched = members.map((m) => ({
        ...m,
        _id: m.id,
        photo: resolveProviderPhotoUrl(m) || m.photo,
        rating: toNum(m.rating, 4.9),
      }));

      const activeMembers = enriched.filter((m) => m.isActive).length;
      const verifiedMembers = enriched.filter((m) => m.verificationStatus === 'VERIFIED').length;
      const pendingMembers = enriched.filter((m) => m.verificationStatus === 'PENDING_VERIFICATION').length;

      return res.json({
        success: true,
        members: enriched,
        summary: {
          totalMembers: enriched.length,
          activeMembers,
          verifiedMembers,
          pendingMembers,
          maxLimit: directoryConfig.maxTeamMembersPerProvider,
          canAddMore: activeMembers < directoryConfig.maxTeamMembersPerProvider,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  createProviderTeamMember = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const providerProfile = await this.prisma.providerProfile.findUnique({ where: { userId } });

      const activeCount = await this.prisma.providerTeamMember.count({
        where: { providerUserId: userId, isActive: true },
      });
      if (activeCount >= directoryConfig.maxTeamMembersPerProvider) {
        return res.status(400).json({
          success: false,
          message: `Maximum team limit reached (${directoryConfig.maxTeamMembersPerProvider} active healthcare professionals). Deactivate an existing member before adding a new one.`,
        });
      }

      const b = req.body || {};
      if (!b.fullName || !b.phone || !b.qualification) {
        return res.status(400).json({
          success: false,
          message: 'Full name, mobile number, and professional qualification are mandatory.',
        });
      }

      const resolvedPhoto =
        (b.photo && String(b.photo).trim()) ||
        (b.photoDocId ? `/api/v1/documents/profile-photo/${String(b.photoDocId).trim()}` : '');

      if (!resolvedPhoto) {
        return res.status(400).json({
          success: false,
          message: 'An individual real profile photograph is mandatory for each team member.',
        });
      }

      const ownerPhoto = providerProfile ? resolveProviderPhotoUrl(providerProfile) : null;
      if (ownerPhoto && resolvedPhoto === ownerPhoto) {
        return res.status(400).json({
          success: false,
          message: 'Each team member must have their own individual photograph. Do not reuse the provider owner photo.',
        });
      }

      const qualDocIds: string[] = [];
      if (Array.isArray(b.qualificationDocIds)) {
        b.qualificationDocIds.filter((id: string) => UUID_REGEX.test(id)).forEach((id: string) => qualDocIds.push(id));
      }
      if (b.qualificationDocId && UUID_REGEX.test(b.qualificationDocId) && !qualDocIds.includes(b.qualificationDocId)) {
        qualDocIds.push(b.qualificationDocId);
      }

      const member = await this.prisma.$transaction(async (tx) => {
        const created = await tx.providerTeamMember.create({
          data: {
            providerUserId: userId,
            providerProfileId: providerProfile?.id || null,
            fullName: String(b.fullName).trim(),
            phone: String(b.phone).trim(),
            gender:
              b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).toUpperCase())
                ? (String(b.gender).toUpperCase() as GenderType)
                : GenderType.OTHER,
            category: b.category ? String(b.category).trim() : 'Healthcare Specialist',
            qualification: String(b.qualification).trim(),
            experienceYears: b.experienceYears != null ? Math.max(0, Number(b.experienceYears)) : 0,
            specialization: b.specialization ? String(b.specialization).trim() : '',
            photo: resolvedPhoto,
            photoDocId: b.photoDocId && UUID_REGEX.test(b.photoDocId) ? b.photoDocId : null,
            qualificationDocIds: qualDocIds,
            idProofDocId: b.idProofDocId && UUID_REGEX.test(b.idProofDocId) ? b.idProofDocId : null,
            verificationStatus: StaffVerificationStatus.PENDING_VERIFICATION,
            isActive: true,
            notes: b.notes ? String(b.notes).trim() : null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.team_member.created',
          aggregateId: created.id,
          payload: { teamMemberId: created.id, providerUserId: userId, fullName: created.fullName },
        });
        return created;
      });

      return res.status(201).json({
        success: true,
        message: `${member.fullName} added to your team and submitted for Admin Verification.`,
        member: { ...member, _id: member.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateProviderTeamMember = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { memberId } = req.params;
      const existing = await this.prisma.providerTeamMember.findFirst({
        where: { id: memberId, providerUserId: userId },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Team member not found' });
      }

      const b = req.body || {};
      const nextPhoto = b.photoDocId
        ? `/api/v1/documents/profile-photo/${String(b.photoDocId).trim()}`
        : b.photo && String(b.photo).trim()
        ? String(b.photo).trim()
        : existing.photo;

      const updated = await this.prisma.providerTeamMember.update({
        where: { id: existing.id },
        data: {
          fullName: b.fullName ? String(b.fullName).trim() : undefined,
          phone: b.phone ? String(b.phone).trim() : undefined,
          gender:
            b.gender && ['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(b.gender).toUpperCase())
              ? (String(b.gender).toUpperCase() as GenderType)
              : undefined,
          category: b.category ? String(b.category).trim() : undefined,
          qualification: b.qualification ? String(b.qualification).trim() : undefined,
          experienceYears: b.experienceYears != null ? Math.max(0, Number(b.experienceYears)) : undefined,
          specialization: b.specialization !== undefined ? String(b.specialization).trim() : undefined,
          photo: nextPhoto,
          photoDocId: b.photoDocId && UUID_REGEX.test(b.photoDocId) ? b.photoDocId : undefined,
          qualificationDocIds: Array.isArray(b.qualificationDocIds)
            ? b.qualificationDocIds.filter((x: string) => UUID_REGEX.test(x))
            : undefined,
          idProofDocId: b.idProofDocId && UUID_REGEX.test(b.idProofDocId) ? b.idProofDocId : undefined,
          verificationStatus:
            Array.isArray(b.qualificationDocIds) || b.idProofDocId
              ? StaffVerificationStatus.PENDING_VERIFICATION
              : undefined,
          rejectionReason: Array.isArray(b.qualificationDocIds) || b.idProofDocId ? null : undefined,
          notes: b.notes !== undefined ? String(b.notes).trim() : undefined,
        },
      });

      return res.json({
        success: true,
        message: 'Team member updated successfully',
        member: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleProviderTeamMemberStatus = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { memberId } = req.params;
      const existing = await this.prisma.providerTeamMember.findFirst({
        where: { id: memberId, providerUserId: userId },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Team member not found' });
      }

      const nextActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : !existing.isActive;
      if (nextActive && !existing.isActive) {
        const activeCount = await this.prisma.providerTeamMember.count({
          where: { providerUserId: userId, isActive: true },
        });
        if (activeCount >= directoryConfig.maxTeamMembersPerProvider) {
          return res.status(400).json({
            success: false,
            message: `Cannot activate: Maximum ${directoryConfig.maxTeamMembersPerProvider} active team members allowed.`,
          });
        }
      }

      const updated = await this.prisma.providerTeamMember.update({
        where: { id: existing.id },
        data: { isActive: nextActive },
      });

      return res.json({
        success: true,
        message: `Team member ${updated.isActive ? 'activated' : 'deactivated'} successfully`,
        member: { ...updated, _id: updated.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getMonthlyProviderEarnings = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      try {
        const resp = await fetch(
          `${directoryConfig.paymentServiceUrl}/api/v1/settlements/provider/monthly${query}`,
          {
            method: 'GET',
            headers: {
              'x-internal-service-secret': directoryConfig.internalServiceSecret,
              'x-user-id': req.user!.id,
              'x-user-role': req.user!.role,
              'x-carepulse-id': req.user!.carePulseId || '',
            },
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        const json: any = await resp.json().catch(() => null);
        return res.status(resp.status).json(json || { success: false, message: 'Unable to fetch monthly earnings' });
      } catch (err: any) {
        clearTimeout(timer);
        return res.status(502).json({ success: false, message: err?.message || 'Payment service unavailable' });
      }
    } catch (err) {
      return next(err);
    }
  };
}

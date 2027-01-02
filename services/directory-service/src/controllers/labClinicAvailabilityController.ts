import { PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { DirectoryAuthRequest } from '../middlewares/contextAuth';
import { calculateHaversineDistance, claimDocumentsInMediaService, resolveLabOwnerPhotoUrl, toNum, UUID_REGEX } from '../utils/directoryUtils';

function generateTimeSlots(startTimeStr: string, endTimeStr: string, intervalMinutes = 60) {
  const slots: Array<{ startTime: string; endTime: string }> = [];
  const [startH, startM] = startTimeStr.split(':').map(Number);
  const [endH, endM] = endTimeStr.split(':').map(Number);
  if (!Number.isFinite(startH) || !Number.isFinite(endH)) return slots;

  let currentMin = startH * 60 + (startM || 0);
  const endMinTotal = endH * 60 + (endM || 0);

  while (currentMin + intervalMinutes <= endMinTotal) {
    const sH = Math.floor(currentMin / 60).toString().padStart(2, '0');
    const sM = (currentMin % 60).toString().padStart(2, '0');
    const nextMin = currentMin + intervalMinutes;
    const eH = Math.floor(nextMin / 60).toString().padStart(2, '0');
    const eM = (nextMin % 60).toString().padStart(2, '0');
    slots.push({ startTime: `${sH}:${sM}`, endTime: `${eH}:${eM}` });
    currentMin = nextMin;
  }
  return slots;
}

export class LabClinicAvailabilityController {
  constructor(private readonly prisma: PrismaClient) {}

  getPublicLabs = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { city, homeSampleCollection, search, q, locality, testId, testIds, lat, lng, radius, nearbyOnly, sort } =
        req.query;

      const verifiedUsers = await this.prisma.directoryUserRef.findMany({
        where: {
          role: 'LAB',
          verificationStatus: 'VERIFIED',
          isActive: true,
          isBlocked: false,
        },
      });
      const userMap = new Map(verifiedUsers.map((u) => [u.userId, u]));
      const verifiedUserIds = verifiedUsers.map((u) => u.userId);

      if (verifiedUserIds.length === 0) {
        return res.json({ success: true, count: 0, labs: [] });
      }

      const rawTestIds = testIds || testId;
      let requiredTestIds: string[] = [];
      if (rawTestIds) {
        requiredTestIds = Array.isArray(rawTestIds)
          ? rawTestIds.map(String).filter(Boolean)
          : String(rawTestIds)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
      }

      const where: any = { userId: { in: verifiedUserIds } };
      if (city && String(city).trim()) where.city = { contains: String(city).trim(), mode: 'insensitive' };
      if (homeSampleCollection === 'true') where.homeSampleCollectionAvailable = true;

      const uuidTests = requiredTestIds.filter((t) => UUID_REGEX.test(t));
      if (uuidTests.length > 0) {
        where.testsOfferedIds = { hasEvery: uuidTests };
      }

      const searchQuery = String(search || q || '').trim();
      if (searchQuery) {
        where.OR = [
          { labName: { contains: searchQuery, mode: 'insensitive' } },
          { addressLine1: { contains: searchQuery, mode: 'insensitive' } },
          { addressLine2: { contains: searchQuery, mode: 'insensitive' } },
          { city: { contains: searchQuery, mode: 'insensitive' } },
          { district: { contains: searchQuery, mode: 'insensitive' } },
          { pincode: { contains: searchQuery, mode: 'insensitive' } },
        ];
      }

      if (locality && String(locality).trim()) {
        const loc = String(locality).trim();
        where.AND = [
          {
            OR: [
              { addressLine1: { contains: loc, mode: 'insensitive' } },
              { addressLine2: { contains: loc, mode: 'insensitive' } },
            ],
          },
        ];
      }

      const rawLabs = await this.prisma.labProfile.findMany({
        where,
        include: { customPricing: true, openingHours: true },
      });

      const userLat = lat !== undefined && !isNaN(Number(lat)) ? Number(lat) : undefined;
      const userLng = lng !== undefined && !isNaN(Number(lng)) ? Number(lng) : undefined;

      let processed = rawLabs.map((lab) => {
        let distanceKm: number | undefined;
        if (userLat !== undefined && userLng !== undefined && lab.latitude != null && lab.longitude != null) {
          distanceKm = calculateHaversineDistance(userLat, userLng, lab.latitude, lab.longitude);
        }
        const offeredSet = new Set(lab.testsOfferedIds || []);
        const allSelectedTestsAvailable =
          requiredTestIds.length > 0 ? requiredTestIds.every((id) => offeredSet.has(id)) : true;
        const userRef = userMap.get(lab.userId);

        const {
          phone: _phone,
          email: _email,
          ownerDob: _ownerDob,
          ownerAadhaarDocId: _ownerAadhaarDocId,
          ownerPanDocId: _ownerPanDocId,
          labCertDocId: _labCertDocId,
          labLicenseDocId: _labLicenseDocId,
          dmltCertDocId: _dmltCertDocId,
          ownershipProofDocId: _ownershipProofDocId,
          addressProofDocId: _addressProofDocId,
          gstCertDocId: _gstCertDocId,
          ...publicLab
        } = lab;

        return {
          ...publicLab,
          _id: lab.id,
          ownerPhoto: resolveLabOwnerPhotoUrl(lab),
          homeCollectionFee: toNum(lab.homeCollectionFee, 150),
          visitingChargeThreshold: toNum(lab.visitingChargeThreshold, 350),
          visitingChargeAmount: toNum(lab.visitingChargeAmount, 30),
          rating: toNum(lab.rating, 4.8),
          distanceKm,
          formattedDistance: distanceKm !== undefined ? `${distanceKm} KM` : undefined,
          isVerified: true,
          allSelectedTestsAvailable,
          user: userRef
            ? {
                id: userRef.userId,
                verificationStatus: userRef.verificationStatus,
              }
            : null,
        };
      });

      const radiusRequested = radius !== undefined && String(radius).trim() !== '' && String(radius).trim().toLowerCase() !== 'all';
      if (radiusRequested && (userLat === undefined || userLng === undefined)) {
        return res.status(400).json({
          success: false,
          code: 'LOCATION_REQUIRED',
          message: 'Please allow location access or select a saved address to filter diagnostic labs by distance.',
        });
      }

      const isNearbyOnly = radiusRequested || nearbyOnly === 'true';
      if (isNearbyOnly && userLat !== undefined && userLng !== undefined) {
        const maxRadius = Number(radius) || 5.0;
        processed = processed.filter((l) => l.distanceKm !== undefined && l.distanceKm <= maxRadius);
      }

      const sortParam = String(sort || (userLat !== undefined && userLng !== undefined ? 'nearest' : 'rating'));
      if (sortParam === 'nearest') {
        processed.sort((a, b) => {
          if (a.distanceKm === undefined && b.distanceKm === undefined) return 0;
          if (a.distanceKm === undefined) return 1;
          if (b.distanceKm === undefined) return -1;
          return a.distanceKm - b.distanceKm;
        });
      } else if (sortParam === 'rating') {
        processed.sort((a, b) => b.rating - a.rating);
      } else if (sortParam === 'name') {
        processed.sort((a, b) => a.labName.localeCompare(b.labName));
      }

      const pageNum = Math.max(1, Number(req.query.page || 1));
      const limitNum = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
      const total = processed.length;
      const startIdx = (pageNum - 1) * limitNum;
      const paged = processed.slice(startIdx, startIdx + limitNum);

      return res.json({
        success: true,
        count: paged.length,
        total,
        labs: paged,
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

  getOwnLabProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const lab = await this.prisma.labProfile.findUnique({
        where: { userId },
        include: { openingHours: true, customPricing: true },
      });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab profile not found' });
      }
      return res.json({
        success: true,
        lab: {
          ...lab,
          _id: lab.id,
          ownerPhoto: resolveLabOwnerPhotoUrl(lab),
          homeCollectionFee: toNum(lab.homeCollectionFee, 150),
          visitingChargeThreshold: toNum(lab.visitingChargeThreshold, 350),
          visitingChargeAmount: toNum(lab.visitingChargeAmount, 30),
          rating: toNum(lab.rating, 4.8),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getLabById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const isUuid = UUID_REGEX.test(id);
      const isLegacyMongoId = /^[0-9a-f]{24}$/i.test(id);
      if (!isUuid && !isLegacyMongoId) {
        return res.status(400).json({ success: false, message: 'Invalid lab identifier.' });
      }
      const orClauses: any[] = [];
      if (isUuid) orClauses.push({ id }, { userId: id });
      if (isLegacyMongoId) orClauses.push({ legacyMongoId: id });

      const lab = await this.prisma.labProfile.findFirst({
        where: { OR: orClauses },
        include: { openingHours: true, customPricing: true },
      });

      if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab profile not found' });
      }

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: lab.userId } });
      const isOwnerOrAdmin = req.user && (req.user.id === lab.userId || req.user.role === 'ADMIN');

      if (!isOwnerOrAdmin) {
        if (!userRef || userRef.verificationStatus !== 'VERIFIED' || !userRef.isActive || userRef.isBlocked) {
          return res.status(404).json({ success: false, message: 'Lab profile not found or unavailable' });
        }
      }

      const safeLab = isOwnerOrAdmin
        ? lab
        : (() => {
            const {
              phone: _phone,
              email: _email,
              ownerDob: _ownerDob,
              ownerAadhaarDocId: _ownerAadhaarDocId,
              ownerPanDocId: _ownerPanDocId,
              labCertDocId: _labCertDocId,
              labLicenseDocId: _labLicenseDocId,
              dmltCertDocId: _dmltCertDocId,
              ownershipProofDocId: _ownershipProofDocId,
              addressProofDocId: _addressProofDocId,
              gstCertDocId: _gstCertDocId,
              ...publicLab
            } = lab;
            return publicLab;
          })();

      return res.json({
        success: true,
        lab: {
          ...safeLab,
          _id: lab.id,
          ownerPhoto: resolveLabOwnerPhotoUrl(lab),
          homeCollectionFee: toNum(lab.homeCollectionFee, 150),
          visitingChargeThreshold: toNum(lab.visitingChargeThreshold, 350),
          visitingChargeAmount: toNum(lab.visitingChargeAmount, 30),
          rating: toNum(lab.rating, 4.8),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateOwnLabProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const existing = await this.prisma.labProfile.findUnique({ where: { userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Lab profile not found' });
      }

      const b = req.body || {};
      const updated = await this.prisma.$transaction(async (tx) => {
        const lab = await tx.labProfile.update({
          where: { userId },
          data: {
            labName: b.labName ? String(b.labName).trim() : undefined,
            description: b.description !== undefined ? b.description : undefined,
            addressLine1: b.addressLine1 ? String(b.addressLine1).trim() : undefined,
            addressLine2: b.addressLine2 !== undefined ? String(b.addressLine2).trim() : undefined,
            city: b.city ? String(b.city).trim() : undefined,
            state: b.state ? String(b.state).trim() : undefined,
            pincode: b.pincode ? String(b.pincode).trim() : undefined,
            homeSampleCollectionAvailable:
              b.homeSampleCollectionAvailable !== undefined ? Boolean(b.homeSampleCollectionAvailable) : undefined,
            labVisitAvailable: b.labVisitAvailable !== undefined ? Boolean(b.labVisitAvailable) : undefined,
            visitingChargeThreshold:
              b.visitingChargeThreshold != null ? Number(b.visitingChargeThreshold) : undefined,
            visitingChargeAmount: b.visitingChargeAmount != null ? Number(b.visitingChargeAmount) : undefined,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'directory.lab.updated',
          aggregateId: userId,
          payload: { userId, labId: lab.id, labName: lab.labName },
        });
        return lab;
      });

      return res.json({ success: true, message: 'Lab profile updated successfully', profile: { ...updated, _id: updated.id } });
    } catch (err) {
      return next(err);
    }
  };

  // Internal endpoint consumed by catalog-pricing-service
  getInternalLabPricing = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const lab = await this.prisma.labProfile.findFirst({
        where: { OR: [{ id }, { userId: id }, { legacyMongoId: id }] },
        include: { customPricing: true },
      });
      if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
      }

      return res.json({
        success: true,
        pricing: {
          labId: lab.id,
          visitingChargeThreshold: toNum(lab.visitingChargeThreshold, 350),
          visitingChargeAmount: toNum(lab.visitingChargeAmount, 30),
          customPricing: lab.customPricing.map((cp) => ({
            serviceId: cp.serviceId,
            customPrice: toNum(cp.customPrice),
            isEnabled: cp.isEnabled,
          })),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getPublicClinics = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { city } = req.query;
      const verifiedUsers = await this.prisma.directoryUserRef.findMany({
        where: {
          role: 'CLINIC',
          verificationStatus: 'VERIFIED',
          isActive: true,
          isBlocked: false,
        },
      });
      const verifiedIds = verifiedUsers.map((u) => u.userId);
      if (verifiedIds.length === 0) {
        return res.json({ success: true, count: 0, clinics: [] });
      }

      const where: any = { userId: { in: verifiedIds } };
      if (city && String(city).trim()) where.city = { contains: String(city).trim(), mode: 'insensitive' };

      const clinics = await this.prisma.clinicProfile.findMany({
        where,
        include: { openingHours: true },
      });

      return res.json({
        success: true,
        count: clinics.length,
        clinics: clinics.map((c) => ({ ...c, _id: c.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getClinicById = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const clinic = await this.prisma.clinicProfile.findFirst({
        where: { OR: [{ id }, { userId: id }, { legacyMongoId: id }] },
        include: { openingHours: true },
      });
      if (!clinic) {
        return res.status(404).json({ success: false, message: 'Clinic profile not found' });
      }

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: clinic.userId } });
      if (userRef && (userRef.isBlocked || !userRef.isActive)) {
        return res.status(404).json({ success: false, message: 'Clinic profile not found or unavailable' });
      }

      return res.json({ success: true, clinic: { ...clinic, _id: clinic.id } });
    } catch (err) {
      return next(err);
    }
  };

  getOwnClinicProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const clinic = await this.prisma.clinicProfile.findUnique({
        where: { userId },
        include: { openingHours: true },
      });
      if (!clinic) {
        return res.status(404).json({ success: false, message: 'Clinic profile not found' });
      }
      return res.json({
        success: true,
        clinic: { ...clinic, _id: clinic.id },
        profile: { ...clinic, _id: clinic.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateOwnClinicProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const existing = await this.prisma.clinicProfile.findUnique({ where: { userId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Clinic profile not found' });
      }

      const b = req.body || {};
      const validPhotoDocId =
        b.profilePhotoDocId && UUID_REGEX.test(String(b.profilePhotoDocId))
          ? String(b.profilePhotoDocId)
          : b.photoDocId && UUID_REGEX.test(String(b.photoDocId))
          ? String(b.photoDocId)
          : undefined;
      const nextPhotos = Array.isArray(b.photos)
        ? b.photos.map((x: unknown) => String(x || '').trim()).filter(Boolean)
        : validPhotoDocId
        ? [`/api/v1/documents/profile-photo/${validPhotoDocId}`, ...(existing.photos || []).filter((p) => !p.includes(validPhotoDocId))]
        : typeof b.photo === 'string' && b.photo.trim()
        ? [b.photo.trim(), ...(existing.photos || []).filter((p) => p !== b.photo.trim())]
        : undefined;

      const profile = await this.prisma.clinicProfile.update({
        where: { userId },
        data: {
          clinicName: b.clinicName ? String(b.clinicName).trim() : undefined,
          description: b.description !== undefined ? b.description : undefined,
          addressLine1: b.addressLine1 ? String(b.addressLine1).trim() : undefined,
          addressLine2: b.addressLine2 !== undefined ? String(b.addressLine2).trim() : undefined,
          city: b.city ? String(b.city).trim() : undefined,
          state: b.state ? String(b.state).trim() : undefined,
          pincode: b.pincode ? String(b.pincode).trim() : undefined,
          homeVisitAvailable: b.homeVisitAvailable !== undefined ? Boolean(b.homeVisitAvailable) : undefined,
          photos: nextPhotos,
        },
        include: { openingHours: true },
      });

      if (validPhotoDocId) {
        await claimDocumentsInMediaService(userId, [validPhotoDocId]);
      }

      return res.json({
        success: true,
        message: 'Clinic profile updated successfully',
        profile: { ...profile, _id: profile.id },
        clinic: { ...profile, _id: profile.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getAvailableTimeSlots = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { providerId, clinicId, labId, date, bookedSlots } = req.query;
      if (!date) {
        return res.status(400).json({ success: false, message: 'Date parameter (YYYY-MM-DD) is required' });
      }

      const bookingDateStr = String(date);
      const parts = bookingDateStr.split('-').map(Number);
      if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
        return res.status(400).json({ success: false, message: 'Invalid date format. Expected YYYY-MM-DD' });
      }

      const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
      const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });

      let workingHoursObj = { available: true, startTime: '09:00', endTime: '18:00' };

      if (providerId) {
        const pid = String(providerId);
        const provider = await this.prisma.providerProfile.findFirst({
          where: { OR: [{ userId: pid }, { id: pid }, { legacyMongoId: pid }] },
          include: { workingHours: true },
        });
        if (!provider) {
          return res.status(404).json({ success: false, message: 'Provider not found', availableSlots: [] });
        }
        const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: provider.userId } });
        if (userRef && (userRef.isBlocked || !userRef.isActive)) {
          return res.status(404).json({ success: false, message: 'Provider is currently unavailable', availableSlots: [] });
        }
        const daySchedule = provider.workingHours.find((w) => w.day.toLowerCase() === dayName.toLowerCase());
        if (daySchedule) workingHoursObj = daySchedule;
      } else if (clinicId) {
        const cid = String(clinicId);
        const clinic = await this.prisma.clinicProfile.findFirst({
          where: { OR: [{ userId: cid }, { id: cid }, { legacyMongoId: cid }] },
          include: { openingHours: true },
        });
        if (!clinic) {
          return res.status(404).json({ success: false, message: 'Clinic not found', availableSlots: [] });
        }
        const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: clinic.userId } });
        if (userRef && (userRef.isBlocked || !userRef.isActive)) {
          return res.status(404).json({ success: false, message: 'Clinic is currently unavailable', availableSlots: [] });
        }
        const daySchedule = clinic.openingHours.find((w) => w.day.toLowerCase() === dayName.toLowerCase());
        if (daySchedule) workingHoursObj = daySchedule;
      } else if (labId) {
        const lid = String(labId);
        const lab = await this.prisma.labProfile.findFirst({
          where: { OR: [{ userId: lid }, { id: lid }, { legacyMongoId: lid }] },
          include: { openingHours: true },
        });
        if (!lab) {
          return res.status(404).json({ success: false, message: 'Lab not found', availableSlots: [] });
        }
        const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId: lab.userId } });
        if (userRef && (userRef.isBlocked || !userRef.isActive)) {
          return res.status(404).json({ success: false, message: 'Lab is currently unavailable', availableSlots: [] });
        }
        const daySchedule = lab.openingHours.find((w) => w.day.toLowerCase() === dayName.toLowerCase());
        if (daySchedule) workingHoursObj = daySchedule;
      }

      if (!workingHoursObj.available) {
        return res.json({
          success: true,
          date: bookingDateStr,
          dayName,
          availableSlots: [],
          message: 'Entity is closed on this day',
        });
      }

      const allSlots = generateTimeSlots(workingHoursObj.startTime, workingHoursObj.endTime, 60);
      const bookedSet = new Set(
        typeof bookedSlots === 'string'
          ? bookedSlots.split(',').map((s) => s.trim())
          : []
      );
      const availableSlots = allSlots.filter((s) => !bookedSet.has(s.startTime));

      return res.json({
        success: true,
        date: bookingDateStr,
        dayName,
        totalGeneratedSlots: allSlots.length,
        availableSlots,
      });
    } catch (err) {
      return next(err);
    }
  };
}

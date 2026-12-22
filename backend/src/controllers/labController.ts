import { Request, Response, NextFunction } from 'express';
import LabProfile from '../models/LabProfile';
import User from '../models/User';
import { UserRole, VerificationStatus } from '../constants/enums';
import { calculateHaversineDistance } from '../utils/distance';

// Get public verified labs with distance, search, and sorting
export const getPublicLabs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      city,
      homeSampleCollection,
      search,
      q,
      locality,
      testId,
      testIds,
      lat,
      lng,
      radius,
      nearbyOnly,
      sort,
    } = req.query;

    const verifiedUsers = await User.find({
      role: UserRole.LAB,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      isBlocked: { $ne: true },
    }).select('_id');

    const filter: any = {
      userId: { $in: verifiedUsers.map((u) => u._id) },
    };

    if (city) filter.city = new RegExp(city as string, 'i');
    if (homeSampleCollection === 'true') filter.homeSampleCollectionAvailable = true;

    // Filter by single or multiple required tests
    const rawTestIds = testIds || testId;
    let requiredTestIdList: string[] = [];
    if (rawTestIds) {
      if (Array.isArray(rawTestIds)) {
        requiredTestIdList = rawTestIds.map((t: any) => String(t).trim()).filter(Boolean);
      } else if (typeof rawTestIds === 'string') {
        requiredTestIdList = rawTestIds.split(',').map((t) => t.trim()).filter(Boolean);
      }
    }

    if (requiredTestIdList.length === 1) {
      filter.testsOffered = requiredTestIdList[0];
    } else if (requiredTestIdList.length > 1) {
      filter.testsOffered = { $all: requiredTestIdList };
    }

    const searchQuery = (search || q) as string | undefined;
    if (searchQuery && searchQuery.trim()) {
      const term = searchQuery.trim();
      const regex = new RegExp(term, 'i');
      filter.$or = [
        { labName: regex },
        { addressLine1: regex },
        { addressLine2: regex },
        { city: regex },
        { district: regex },
        { pincode: regex },
      ];
    }

    if (locality && (locality as string).trim()) {
      const locRegex = new RegExp((locality as string).trim(), 'i');
      if (filter.$or) {
        filter.$and = [
          { $or: filter.$or },
          { $or: [{ addressLine1: locRegex }, { addressLine2: locRegex }] },
        ];
        delete filter.$or;
      } else {
        filter.$or = [{ addressLine1: locRegex }, { addressLine2: locRegex }];
      }
    }

    const rawLabs = await LabProfile.find(filter)
      .populate('userId', 'email phone verificationStatus')
      .populate('testsOffered');

    const userLat = lat !== undefined && lat !== null && !isNaN(Number(lat)) ? Number(lat) : undefined;
    const userLng = lng !== undefined && lng !== null && !isNaN(Number(lng)) ? Number(lng) : undefined;

    let processedLabs = rawLabs.map((labDoc) => {
      const lab = labDoc.toObject ? labDoc.toObject() : labDoc;
      let distanceKm: number | undefined = undefined;

      if (
        userLat !== undefined &&
        userLng !== undefined &&
        lab.latitude !== undefined &&
        lab.longitude !== undefined &&
        !isNaN(lab.latitude) &&
        !isNaN(lab.longitude)
      ) {
        distanceKm = calculateHaversineDistance(userLat, userLng, lab.latitude, lab.longitude);
      }

      const offeredIdStrings = new Set(
        (lab.testsOffered || []).map((t: any) => (t._id || t).toString())
      );
      const allSelectedTestsAvailable =
        requiredTestIdList.length > 0
          ? requiredTestIdList.every((reqId) => offeredIdStrings.has(reqId))
          : true;

      return {
        ...lab,
        distanceKm,
        formattedDistance: distanceKm !== undefined ? `${distanceKm} KM` : undefined,
        rating: lab.rating || 4.8,
        reviewCount: lab.reviewCount || 15,
        isVerified: true,
        allSelectedTestsAvailable,
        visitingChargeAmount: lab.visitingChargeAmount !== undefined ? lab.visitingChargeAmount : 0,
        visitingChargeThreshold: lab.visitingChargeThreshold !== undefined ? lab.visitingChargeThreshold : 350,
      };
    });

    // Distance filtering:
    // If nearbyOnly is true, or an explicit numeric radius is requested (and user hasn't explicitly searched for a specific lab)
    const isNearbyOnly = (nearbyOnly === 'true' || (radius !== undefined && radius !== 'all')) && !searchQuery;
    if (isNearbyOnly && userLat !== undefined && userLng !== undefined) {
      const maxRadius = Number(radius) || 5.0; // Default 5 KM
      processedLabs = processedLabs.filter(
        (lab) => lab.distanceKm === undefined || lab.distanceKm <= maxRadius
      );
    }

    // Sorting
    const sortParam = (sort as string) || (userLat !== undefined && userLng !== undefined ? 'nearest' : 'rating');
    if (sortParam === 'nearest') {
      processedLabs.sort((a, b) => {
        if (a.distanceKm === undefined && b.distanceKm === undefined) return 0;
        if (a.distanceKm === undefined) return 1;
        if (b.distanceKm === undefined) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else if (sortParam === 'rating') {
      processedLabs.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (sortParam === 'name') {
      processedLabs.sort((a, b) => (a.labName || '').localeCompare(b.labName || ''));
    }

    return res.json({ success: true, count: processedLabs.length, labs: processedLabs });
  } catch (error) {
    next(error);
  }
};

// Get single lab profile
export const getLabById = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    let lab = await LabProfile.findById(id)
      .populate('userId', 'email phone verificationStatus isActive role isBlocked')
      .populate('testsOffered');

    if (!lab) {
      lab = await LabProfile.findOne({ userId: id })
        .populate('userId', 'email phone verificationStatus isActive role isBlocked')
        .populate('testsOffered');
    }

    if (!lab) {
      return res.status(404).json({ success: false, message: 'Lab profile not found' });
    }

    const linkedUser = lab.userId as any;
    const isOwnerOrAdmin = req.user && (req.user.id === linkedUser?._id?.toString() || req.user.role === 'ADMIN');
    
    if (!isOwnerOrAdmin) {
      if (!linkedUser || linkedUser.verificationStatus !== VerificationStatus.VERIFIED || linkedUser.isActive === false || linkedUser.isBlocked) {
        return res.status(404).json({ success: false, message: 'Lab profile not found or unavailable' });
      }
    }

    return res.json({ success: true, lab });
  } catch (error) {
    next(error);
  }
};

// Update own lab profile
export const updateOwnLabProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const profile = await LabProfile.findOne({ userId });
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Lab profile not found' });
    }

    Object.assign(profile, req.body);
    await profile.save();

    return res.json({ success: true, message: 'Lab profile updated successfully', profile });
  } catch (error) {
    next(error);
  }
};

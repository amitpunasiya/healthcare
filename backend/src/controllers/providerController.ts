import { Request, Response, NextFunction } from 'express';
import ProviderProfile from '../models/ProviderProfile';
import User from '../models/User';
import { UserRole, VerificationStatus } from '../constants/enums';
import { sanitizeProviderName, sanitizeCategoryName } from '../utils/nameSanitizer';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';

// Get public verified providers (Filter by category, serviceMode, city)
export const getPublicProviders = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { categoryId, homeVisit, clinicVisit, city, gender } = req.query;

    // First find verified provider user IDs (strictly excluding blocked providers)
    const verifiedUsers = await User.find({
      role: UserRole.PROVIDER,
      verificationStatus: VerificationStatus.VERIFIED,
      isActive: true,
      isBlocked: { $ne: true },
    }).select('_id');

    const verifiedUserIds = verifiedUsers.map((u) => u._id);

    const filter: any = {
      userId: { $in: verifiedUserIds },
      isCashSettlementOverdue: { $ne: true },
    };

    if (categoryId) filter.category = categoryId;
    if (homeVisit === 'true') filter.homeVisitAvailable = true;
    if (clinicVisit === 'true') filter.clinicVisitAvailable = true;
    if (city) filter.city = new RegExp(city as string, 'i');
    if (gender) {
      const g = String(gender).trim().toUpperCase();
      if (['MALE', 'FEMALE'].includes(g)) {
        filter.gender = g;
      }
    }

    const providers = await ProviderProfile.find(filter)
      .select('-selfieDocId -aadhaarDocId -panDocId -degreeDocId -studentIdDocId -experienceCertDocId -labCertDocId -aadhaarNumber -panNumber')
      .populate('userId', 'email phone verificationStatus isBlocked')
      .populate('category')
      .populate('servicesOffered');

    const sanitizedProviders = providers.map((p) => {
      const pObj: any = p.toObject ? p.toObject() : { ...p };
      pObj.fullName = sanitizeProviderName(pObj.fullName);
      pObj.photo = resolveProviderPhotoUrl(pObj);
      delete pObj.profilePhotoDocId;
      pObj.rating = pObj.rating ?? 5.0;
      pObj.reviewCount = pObj.reviewCount ?? 0;
      pObj.isAvailable = pObj.isAvailable !== undefined ? Boolean(pObj.isAvailable) : true;
      pObj.availabilityStatus = pObj.availabilityStatus || (pObj.isAvailable ? 'available' : 'offline');
      if (pObj.category && typeof pObj.category === 'object') {
        pObj.category.name = sanitizeCategoryName(pObj.category.name);
      }
      return pObj;
    });

    return res.json({ success: true, count: sanitizedProviders.length, providers: sanitizedProviders });
  } catch (error) {
    next(error);
  }
};

// Get single provider profile by ID or User ID
export const getProviderById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    let provider = await ProviderProfile.findById(id)
      .select('-selfieDocId -aadhaarDocId -panDocId -degreeDocId -studentIdDocId -experienceCertDocId -labCertDocId -aadhaarNumber -panNumber')
      .populate('userId', 'email phone verificationStatus isBlocked')
      .populate('category')
      .populate('servicesOffered');

    if (!provider) {
      provider = await ProviderProfile.findOne({ userId: id })
        .select('-selfieDocId -aadhaarDocId -panDocId -degreeDocId -studentIdDocId -experienceCertDocId -labCertDocId -aadhaarNumber -panNumber')
        .populate('userId', 'email phone verificationStatus isBlocked')
        .populate('category')
        .populate('servicesOffered');
    }

    if (!provider) {
      return res.status(404).json({ success: false, message: 'Provider profile not found' });
    }

    const providerUser = provider.userId as any;
    if (providerUser && providerUser.isBlocked) {
      return res.status(404).json({ success: false, message: 'Provider is temporarily unavailable.' });
    }

    const pObj: any = provider.toObject ? provider.toObject() : { ...provider };
    pObj.fullName = sanitizeProviderName(pObj.fullName);
    pObj.photo = resolveProviderPhotoUrl(pObj);
    delete pObj.profilePhotoDocId;
    pObj.rating = pObj.rating ?? 5.0;
    pObj.reviewCount = pObj.reviewCount ?? 0;
    pObj.isAvailable = pObj.isAvailable !== undefined ? Boolean(pObj.isAvailable) : true;
    pObj.availabilityStatus = pObj.availabilityStatus || (pObj.isAvailable ? 'available' : 'offline');
    if (pObj.category && typeof pObj.category === 'object') {
      pObj.category.name = sanitizeCategoryName(pObj.category.name);
    }

    return res.json({ success: true, provider: pObj });
  } catch (error) {
    next(error);
  }
};

// Update own profile (Provider logged in)
export const updateOwnProviderProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const {
      fullName,
      qualification,
      experienceYears,
      bio,
      chargesPerSession,
      homeVisitAvailable,
      clinicVisitAvailable,
      serviceLocations,
      workingHours,
      servicesOffered,
      address,
      houseNumber,
      buildingName,
      street,
      landmark,
      city,
      district,
      state,
      pincode,
    } = req.body;

    const profile = await ProviderProfile.findOne({ userId });
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Provider profile not found' });
    }

    if (fullName) profile.fullName = fullName;
    if (req.body.photo !== undefined) profile.photo = req.body.photo;
    if (req.body.profilePhotoDocId !== undefined) profile.profilePhotoDocId = req.body.profilePhotoDocId;
    if (qualification) profile.qualification = qualification;
    if (experienceYears !== undefined) profile.experienceYears = experienceYears;
    if (bio !== undefined) profile.bio = bio;
    if (chargesPerSession !== undefined) profile.chargesPerSession = chargesPerSession;
    if (homeVisitAvailable !== undefined) profile.homeVisitAvailable = homeVisitAvailable;
    if (clinicVisitAvailable !== undefined) profile.clinicVisitAvailable = clinicVisitAvailable;
    if (serviceLocations) profile.serviceLocations = serviceLocations;
    if (workingHours) profile.workingHours = workingHours;
    if (servicesOffered) profile.servicesOffered = servicesOffered;
    if (address !== undefined) profile.address = address;
    if (houseNumber !== undefined) profile.houseNumber = houseNumber;
    if (buildingName !== undefined) profile.buildingName = buildingName;
    if (street !== undefined) profile.street = street;
    if (landmark !== undefined) profile.landmark = landmark;
    if (city !== undefined) profile.city = city;
    if (district !== undefined) profile.district = district;
    if (state !== undefined) profile.state = state;
    if (pincode !== undefined) profile.pincode = pincode;
    if (req.body.gender !== undefined) {
      const g = String(req.body.gender).trim().toUpperCase();
      if (['MALE', 'FEMALE', 'UNDISCLOSED'].includes(g)) {
        profile.gender = g as any;
      }
    }

    await profile.save();

    return res.json({ success: true, message: 'Profile updated successfully', profile });
  } catch (error) {
    next(error);
  }
};

// Get authenticated provider's Ready to Work availability status
export const getProviderAvailability = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    if (req.user.role !== UserRole.PROVIDER) {
      return res.status(403).json({
        success: false,
        message: 'Only authenticated healthcare providers can access provider availability.',
      });
    }

    const profile = await ProviderProfile.findOne({ userId });
    const userDoc = await User.findById(userId).select('role verificationStatus isBlocked isActive');

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Provider profile not found for this account.',
      });
    }

    const isAvailable = Boolean(profile.isAvailable);
    const availabilityStatus = profile.availabilityStatus || (isAvailable ? 'available' : 'offline');
    const isVerified = userDoc?.verificationStatus === VerificationStatus.VERIFIED;
    const isNotBlocked = !userDoc?.isBlocked && Boolean(userDoc?.isActive);
    const isSettlementClear = !profile.isCashSettlementOverdue;
    const isEligibleForRequests = isAvailable && isVerified && isNotBlocked && isSettlementClear;

    return res.json({
      success: true,
      isAvailable,
      availabilityStatus,
      isEligibleForRequests,
      verificationStatus: userDoc?.verificationStatus,
      isBlocked: userDoc?.isBlocked || false,
      isCashSettlementOverdue: profile.isCashSettlementOverdue || false,
      lastAvailabilityToggleAt: profile.lastAvailabilityToggleAt,
    });
  } catch (error) {
    next(error);
  }
};

// Update authenticated provider's Ready to Work availability status
export const updateProviderAvailability = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;

    // Strict role check: customer and admin accounts cannot modify provider availability through provider endpoints
    if (req.user.role !== UserRole.PROVIDER) {
      return res.status(403).json({
        success: false,
        message: 'Only authenticated healthcare providers can modify provider availability.',
      });
    }

    const { isAvailable: rawIsAvailable, availabilityStatus: rawStatus } = req.body;

    let targetIsAvailable: boolean;
    if (typeof rawIsAvailable === 'boolean') {
      targetIsAvailable = rawIsAvailable;
    } else if (typeof rawIsAvailable === 'string') {
      targetIsAvailable = rawIsAvailable.toLowerCase() === 'true';
    } else if (rawStatus === 'available') {
      targetIsAvailable = true;
    } else if (rawStatus === 'offline') {
      targetIsAvailable = false;
    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid availability value. Please provide 'isAvailable' as a boolean or 'availabilityStatus' ('available' | 'offline').",
      });
    }

    const newStatus = targetIsAvailable ? 'available' : 'offline';
    const now = new Date();

    // Persist availability setting in backend database (DO NOT modify verification status!)
    const profile = await ProviderProfile.findOneAndUpdate(
      { userId },
      {
        $set: {
          isAvailable: targetIsAvailable,
          availabilityStatus: newStatus,
          lastAvailabilityToggleAt: now,
        },
      },
      { new: true }
    );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Provider profile not found for this account.',
      });
    }

    // Inspect user verification and active state WITHOUT modifying verificationStatus
    const userDoc = await User.findById(userId).select('role verificationStatus isBlocked isActive');
    const isVerified = userDoc?.verificationStatus === VerificationStatus.VERIFIED;
    const isNotBlocked = !userDoc?.isBlocked && Boolean(userDoc?.isActive);
    const isSettlementClear = !profile.isCashSettlementOverdue;
    const isEligibleForRequests = targetIsAvailable && isVerified && isNotBlocked && isSettlementClear;

    let advisoryMessage = targetIsAvailable
      ? 'Ready to Work is ON. You are now available to receive new patient booking requests.'
      : 'Ready to Work is OFF. You are now offline and new booking alerts are paused.';

    if (targetIsAvailable && !isVerified) {
      advisoryMessage =
        'Ready to Work is ON, but your account is pending verification. You will start receiving bookings once approved.';
    } else if (targetIsAvailable && !isNotBlocked) {
      advisoryMessage = 'Ready to Work is ON, but your account is currently suspended/blocked.';
    } else if (targetIsAvailable && !isSettlementClear) {
      advisoryMessage =
        'Ready to Work is ON, but cash settlement dues are overdue. Please clear dues to receive requests.';
    }

    return res.json({
      success: true,
      isAvailable: profile.isAvailable,
      availabilityStatus: profile.availabilityStatus,
      isEligibleForRequests,
      verificationStatus: userDoc?.verificationStatus,
      isBlocked: userDoc?.isBlocked || false,
      lastAvailabilityToggleAt: profile.lastAvailabilityToggleAt,
      message: advisoryMessage,
    });
  } catch (error) {
    next(error);
  }
};

// Get authenticated provider's full profile including submitted documents with masked sensitive data
export const getOwnProviderProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).select('-passwordHash -resetPasswordTokenHash').lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found' });
    }

    const profile = await ProviderProfile.findOne({ userId })
      .populate('category')
      .populate('servicesOffered')
      .lean();

    if (!profile) {
      return res.status(404).json({ success: false, message: 'Provider profile not found for this account' });
    }

    // Fetch submitted documents owned by this provider
    const DocumentModel = (await import('../models/Document')).default;
    const documents = await DocumentModel.find({ userId }).sort({ uploadedAt: -1 }).lean();

    // Sensitive data masking (IDOR and Privacy Protection)
    const rawAadhaar = profile.aadhaarNumber || '';
    const maskedAadhaar = rawAadhaar.length >= 4 
      ? `XXXX-XXXX-${rawAadhaar.slice(-4)}` 
      : (rawAadhaar ? 'XXXXXXXX****' : null);

    const rawPan = profile.panNumber || '';
    const maskedPan = rawPan.length >= 4 
      ? `XXXXX${rawPan.slice(-4)}` 
      : (rawPan ? 'XXXXX****' : null);

    // Format documents with secure authenticated viewer links
    const formattedDocs = documents.map((doc: any) => ({
      _id: doc._id,
      documentType: doc.documentType,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      status: doc.status,
      rejectionReason: doc.rejectionReason,
      uploadedAt: doc.uploadedAt,
      viewUrl: `/api/v1/documents/view/${doc._id}`,
    }));

    return res.json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        verificationStatus: user.verificationStatus,
        rejectionReason: user.rejectionReason,
        createdAt: user.createdAt,
      },
      profile: {
        ...profile,
        aadhaarNumber: maskedAadhaar,
        panNumber: maskedPan,
      },
      documents: formattedDocs,
      maskedAadhaar,
      maskedPan,
    });
  } catch (error) {
    next(error);
  }
};

// Get pending bookings count for live badge in Hamburger Menu
export const getProviderPendingCount = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).lean();
    const isVerified = user?.verificationStatus === VerificationStatus.VERIFIED;

    if (!isVerified) {
      return res.json({
        success: true,
        count: 0,
        isVerified: false,
        verificationStatus: user?.verificationStatus || VerificationStatus.PENDING_VERIFICATION,
      });
    }

    const providerProfile = await ProviderProfile.findOne({ userId }).lean();
    const isAvailable = Boolean(providerProfile?.isAvailable);

    const todayStr = new Date().toISOString().split('T')[0];
    const Booking = (await import('../models/Booking')).default;
    const ServiceCategory = (await import('../models/ServiceCategory')).default;

    const labCatDoc = await ServiceCategory.findOne({ slug: { $in: ['lab-test', 'lab-tests'] } }).lean();
    const labCatId = labCatDoc?._id;
    const providerCategory = providerProfile?.category;
    const servicesOffered = providerProfile?.servicesOffered || [];

    const orConditions: any[] = [
      {
        $or: [
          { providerId: userId },
          { assignedProviderId: userId },
          { 'providerResponses.providerId': userId },
        ],
        status: { $in: ['REQUESTED', 'SEARCHING', 'PENDING'] },
        bookingDate: { $gte: todayStr },
      },
    ];

    if (isAvailable) {
      const unassignedFilter: any = {
        providerId: { $in: [null, undefined] },
        status: { $in: ['REQUESTED', 'SEARCHING', 'PENDING'] },
        serviceMode: 'HOME_VISIT',
        bookingDate: { $gte: todayStr },
      };
      if (labCatId) unassignedFilter.serviceCategoryId = { $ne: labCatId };
      if (providerCategory || servicesOffered.length > 0) {
        unassignedFilter.$or = [
          ...(providerCategory ? [{ serviceCategoryId: providerCategory }] : []),
          ...(servicesOffered.length > 0 ? [{ serviceId: { $in: servicesOffered } }] : []),
        ];
      }
      orConditions.push(unassignedFilter);
    }

    const bookings = await Booking.find({ $or: orConditions }).select('_id status providerResponses').lean();

    // Filter out requests already rejected or cancelled by this provider
    const pendingRequests = bookings.filter((b: any) => {
      const myResp = b.providerResponses?.find((r: any) => r.providerId?.toString() === userId.toString());
      if (myResp && (myResp.status === 'REJECTED' || myResp.status === 'CANCELLED')) {
        return false;
      }
      return true;
    });

    return res.json({
      success: true,
      count: pendingRequests.length,
      isVerified: true,
    });
  } catch (error) {
    next(error);
  }
};

// Get Month-by-Month Provider Earnings (12 Months breakdown)
export const getProviderMonthlyEarnings = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const targetYear = Number(req.query.year) || new Date().getFullYear();

    const Booking = (await import('../models/Booking')).default;
    const Settlement = (await import('../models/Settlement')).default;
    const { calculateCommission } = await import('../utils/commissionCalculator');

    // Find all completed or paid bookings for this provider in target year
    const startOfYear = `${targetYear}-01-01`;
    const endOfYear = `${targetYear}-12-31`;

    const bookings = await Booking.find({
      $or: [{ providerId: userId }, { assignedProviderId: userId }],
      bookingDate: { $gte: startOfYear, $lte: endOfYear },
      status: { $in: ['COMPLETED', 'PAID'] },
    })
      .populate('serviceId', 'name')
      .lean();

    const bookingIds = bookings.map((b: any) => b._id);
    const settlements = await Settlement.find({ bookingId: { $in: bookingIds } }).lean();
    const settlementMap = new Map<string, any>();
    settlements.forEach((s) => settlementMap.set(s.bookingId.toString(), s));

    const MONTH_NAMES = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];

    const monthsData = MONTH_NAMES.map((name, index) => ({
      monthIndex: index,
      monthNumber: index + 1,
      monthName: name,
      year: targetYear,
      totalBookings: 0,
      totalServiceAmount: 0, // gross
      platformFee: 0,
      netEarnings: 0,
    }));

    bookings.forEach((b: any) => {
      const isPaidOrEligible = b.paymentStatus === 'PAID' || b.status === 'PAID' || b.status === 'COMPLETED';
      if (!isPaidOrEligible) return;

      const dateParts = (b.bookingDate || '').split('-');
      if (dateParts.length >= 2) {
        const monthNum = parseInt(dateParts[1], 10);
        if (monthNum >= 1 && monthNum <= 12) {
          const grossAmount = b.pricing?.totalAmount || 0;
          const s = settlementMap.get(b._id.toString());
          const categorySource = b.serviceCategoryId || b.serviceCategory || b.serviceMode;
          const commCalc = calculateCommission(categorySource, grossAmount);

          const platformFee = s
            ? (s.platformFee ?? s.platformCommission ?? commCalc.platformCommission)
            : commCalc.platformCommission;
          const netEarning = s
            ? (s.netEarning ?? s.providerAmount ?? commCalc.providerAmount)
            : (grossAmount - platformFee);

          const targetMonth = monthsData[monthNum - 1];
          targetMonth.totalBookings += 1;
          targetMonth.totalServiceAmount += grossAmount;
          targetMonth.platformFee += platformFee;
          targetMonth.netEarnings += netEarning;
        }
      }
    });

    const yearlyTotalBookings = monthsData.reduce((acc, m) => acc + m.totalBookings, 0);
    const yearlyTotalGross = monthsData.reduce((acc, m) => acc + m.totalServiceAmount, 0);
    const yearlyTotalPlatformFee = monthsData.reduce((acc, m) => acc + m.platformFee, 0);
    const yearlyTotalNet = monthsData.reduce((acc, m) => acc + m.netEarnings, 0);

    return res.json({
      success: true,
      year: targetYear,
      yearlyTotals: {
        totalBookings: yearlyTotalBookings,
        totalGross: yearlyTotalGross,
        totalPlatformFee: yearlyTotalPlatformFee,
        totalNetEarnings: yearlyTotalNet,
      },
      months: monthsData,
    });
  } catch (error) {
    next(error);
  }
};


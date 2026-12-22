import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import ProviderProfile from '../models/ProviderProfile';
import User from '../models/User';
import DocumentModel from '../models/Document';
import Notification from '../models/Notification';
import { emitUserNotification } from '../services/socketService';
import { AuthRequest } from '../middlewares/auth';
import { UserRole, VerificationStatus, DocumentStatus } from '../constants/enums';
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
    if (req.body.selfieDocId !== undefined) profile.selfieDocId = req.body.selfieDocId;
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

    const resolvedPhoto = resolveProviderPhotoUrl(profile);
    if (resolvedPhoto) {
      await User.findByIdAndUpdate(userId, { photo: resolvedPhoto });
    }

    const pObj: any = profile.toObject();
    pObj.photo = resolvedPhoto || pObj.photo;
    delete pObj.profilePhotoDocId;

    return res.json({ success: true, message: 'Profile updated successfully', profile: pObj });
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

// ----------------------------------------------------------------------
// PROVIDER REGISTRATION SAVE & RESUME + DYNAMIC CHECKLIST ENGINE
// ----------------------------------------------------------------------

export const calculateRegistrationBreakdown = async (profile: any, user: any) => {
  const missingRequirements: string[] = [];
  const rejectedDocuments: any[] = [];
  const completedSections: string[] = [];

  // 1. Personal Details (20%)
  const personalMissing: string[] = [];
  if (!profile.fullName || profile.fullName.trim().length < 2) personalMissing.push('Full Name');
  if (!user.phone || !user.isPhoneVerified) personalMissing.push('Verified Mobile Number');
  if (!user.email || !user.email.includes('@')) personalMissing.push('Gmail ID');
  if (!profile.gender || !['MALE', 'FEMALE', 'UNDISCLOSED'].includes(profile.gender)) personalMissing.push('Gender');
  if (!profile.city && !profile.address && (!profile.serviceLocations || profile.serviceLocations.length === 0)) {
    personalMissing.push('City / Service Location');
  }

  const personalTotalChecks = 5;
  const personalSatisfied = personalTotalChecks - personalMissing.length;
  const personalScore = Math.round((personalSatisfied / personalTotalChecks) * 20);
  const personalStatus = personalMissing.length === 0 ? 'COMPLETED' : personalSatisfied > 0 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (personalStatus === 'COMPLETED') completedSections.push('PERSONAL');
  missingRequirements.push(...personalMissing.map((m) => `Personal Details: ${m}`));

  // 2. Professional Details (20%)
  const professionalMissing: string[] = [];
  if (!profile.category) professionalMissing.push('Healthcare Category');
  if (!profile.qualification || profile.qualification.trim().length < 2) professionalMissing.push('Qualification');
  if (!profile.education?.collegeName || profile.education.collegeName.trim().length < 2) professionalMissing.push('College / Institute Name');
  if (!profile.education?.courseName && !profile.qualification) professionalMissing.push('Course Name');
  if (!profile.experienceType) professionalMissing.push('Experience Type');

  const professionalTotalChecks = 5;
  const professionalSatisfied = professionalTotalChecks - professionalMissing.length;
  const professionalScore = Math.round((professionalSatisfied / professionalTotalChecks) * 20);
  const professionalStatus = professionalMissing.length === 0 ? 'COMPLETED' : professionalSatisfied > 0 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (professionalStatus === 'COMPLETED') completedSections.push('PROFESSIONAL');
  missingRequirements.push(...professionalMissing.map((m) => `Professional Details: ${m}`));

  // 3. Documents (30%)
  const docIdsToFetch = [
    profile.aadhaarDocId,
    profile.panDocId,
    profile.degreeDocId,
    profile.studentIdDocId,
    profile.profilePhotoDocId,
    profile.selfieDocId,
    profile.experienceCertDocId,
    profile.labCertDocId,
    profile.nursingDetails?.degreeDocId,
    profile.nursingDetails?.registrationDocId,
  ].filter(Boolean);

  const docs = docIdsToFetch.length > 0 ? await DocumentModel.find({ _id: { $in: docIdsToFetch } }) : [];

  const docMap = new Map<string, any>();
  docs.forEach((d: any) => docMap.set(d._id.toString(), d));

  const identityDoc =
    (profile.aadhaarDocId && docMap.get(profile.aadhaarDocId.toString())) ||
    (profile.panDocId && docMap.get(profile.panDocId.toString()));
  const degreeDoc =
    (profile.degreeDocId && docMap.get(profile.degreeDocId.toString())) ||
    (profile.studentIdDocId && docMap.get(profile.studentIdDocId.toString()));

  const isElderCare =
    profile.category &&
    typeof profile.category === 'object' &&
    /elder/i.test(profile.category.name || profile.category.slug || '');
  const isNurse = Boolean(profile.isNurse);

  const documentMissing: string[] = [];
  if (!identityDoc) documentMissing.push('Identity Proof (Aadhaar or PAN Card)');
  if (!degreeDoc) documentMissing.push('Qualification Degree / Student ID');

  if (isElderCare && isNurse) {
    const nurseDoc =
      (profile.nursingDetails?.degreeDocId && docMap.get(profile.nursingDetails.degreeDocId.toString())) ||
      (profile.nursingDetails?.registrationDocId && docMap.get(profile.nursingDetails.registrationDocId.toString()));
    if (!nurseDoc) documentMissing.push('Nursing Council Registration or Degree');
  }

  // Check for rejected documents
  docs.forEach((d: any) => {
    if (d.status === DocumentStatus.REJECTED) {
      rejectedDocuments.push({
        docId: d._id,
        documentType: d.documentType,
        originalName: d.originalName,
        status: d.status,
        rejectionReason: d.rejectionReason || 'Document copy is not clear or invalid. Please re-upload a clear copy.',
      });
    }
  });

  const hasRejectedDocs = rejectedDocuments.length > 0;
  const allMandatoryDocsUploaded = documentMissing.length === 0;
  const allMandatoryDocsVerified = docs.length > 0 && docs.every((d: any) => d.status === DocumentStatus.VERIFIED);

  let docStatus: string = 'NOT_STARTED';
  let documentScore = 0;

  if (hasRejectedDocs) {
    docStatus = 'REJECTED';
    documentScore = 15;
  } else if (allMandatoryDocsUploaded) {
    if (allMandatoryDocsVerified) {
      docStatus = 'COMPLETED';
    } else {
      docStatus = 'UNDER_REVIEW';
    }
    documentScore = 30;
    completedSections.push('DOCUMENTS');
  } else {
    docStatus = identityDoc || degreeDoc ? 'INCOMPLETE' : 'NOT_STARTED';
    documentScore = (identityDoc ? 15 : 0) + (degreeDoc ? 15 : 0);
  }
  missingRequirements.push(...documentMissing.map((m) => `Documents: ${m}`));

  // 4. Bank Details (15%)
  const bankMissing: string[] = [];
  const bank = profile.bankDetails || {};
  if (!bank.accountHolderName || bank.accountHolderName.trim().length < 3) bankMissing.push('Account Holder Name');
  if (!bank.accountNumber || bank.accountNumber.trim().length < 9) bankMissing.push('Bank Account Number');
  if (!bank.ifscCode || bank.ifscCode.trim().length !== 11) bankMissing.push('IFSC Code (11 alphanumeric)');
  if (!bank.bankName || bank.bankName.trim().length < 2) bankMissing.push('Bank Name');

  const bankTotalChecks = 4;
  const bankSatisfied = bankTotalChecks - bankMissing.length;
  const bankScore = Math.round((bankSatisfied / bankTotalChecks) * 15);
  const bankStatus = bankMissing.length === 0 ? 'COMPLETED' : bankSatisfied > 0 ? 'INCOMPLETE' : 'NOT_STARTED';
  if (bankStatus === 'COMPLETED') completedSections.push('BANK');
  missingRequirements.push(...bankMissing.map((m) => `Bank Details: ${m}`));

  // 5. Final Submission (15%)
  const isAlreadySubmitted =
    Boolean(profile.registrationCompletedAt) ||
    Boolean(profile.completedSteps?.includes('SUBMISSION')) ||
    user.verificationStatus === VerificationStatus.VERIFIED;
  const canSubmit =
    personalStatus === 'COMPLETED' &&
    professionalStatus === 'COMPLETED' &&
    (docStatus === 'COMPLETED' || docStatus === 'UNDER_REVIEW') &&
    !hasRejectedDocs &&
    bankStatus === 'COMPLETED';

  let submissionStatus: string = 'LOCKED';
  let submissionScore = 0;

  if (isAlreadySubmitted) {
    submissionStatus = 'COMPLETED';
    submissionScore = 15;
    completedSections.push('SUBMISSION');
  } else if (canSubmit) {
    submissionStatus = 'READY_TO_SUBMIT';
    submissionScore = 0;
  } else {
    submissionStatus = 'LOCKED';
    submissionScore = 0;
  }

  let totalPercentage = personalScore + professionalScore + documentScore + bankScore + submissionScore;
  if (isAlreadySubmitted) {
    totalPercentage = 100;
  } else {
    totalPercentage = Math.min(90, Math.max(0, totalPercentage));
  }

  // Determine first incomplete step (1 to 5)
  let firstIncompleteStep = 1;
  if (personalStatus !== 'COMPLETED') {
    firstIncompleteStep = 1;
  } else if (professionalStatus !== 'COMPLETED') {
    firstIncompleteStep = 2;
  } else if ((docStatus !== 'COMPLETED' && docStatus !== 'UNDER_REVIEW') || hasRejectedDocs) {
    firstIncompleteStep = 3;
  } else if (bankStatus !== 'COMPLETED') {
    firstIncompleteStep = 4;
  } else {
    firstIncompleteStep = 5;
  }

  // Mask bank account number for security (e.g. XXXXXX1234)
  const maskedAccountNumber = bank.accountNumber
    ? bank.accountNumber.length > 4
      ? 'X'.repeat(bank.accountNumber.length - 4) + bank.accountNumber.slice(-4)
      : 'XXXX'
    : '';

  return {
    progressPercentage: totalPercentage,
    currentStep: profile.currentRegistrationStep || firstIncompleteStep,
    firstIncompleteStep,
    completedSections,
    missingRequirements,
    rejectedDocuments,
    status: isAlreadySubmitted
      ? user.verificationStatus === VerificationStatus.VERIFIED
        ? 'VERIFIED'
        : 'PENDING_VERIFICATION'
      : hasRejectedDocs
      ? 'ACTION_REQUIRED'
      : totalPercentage > 0
      ? 'INCOMPLETE'
      : 'NOT_STARTED',
    sections: {
      personal: {
        status: personalStatus,
        title: 'Personal Details',
        titleHi: 'व्यक्तिगत विवरण',
        weight: 20,
        score: personalScore,
        missing: personalMissing,
      },
      professional: {
        status: professionalStatus,
        title: 'Professional Details',
        titleHi: 'व्यावसायिक विवरण',
        weight: 20,
        score: professionalScore,
        missing: professionalMissing,
      },
      documents: {
        status: docStatus,
        title: 'Documents & Certificates',
        titleHi: 'दस्तावेज़ और प्रमाणपत्र',
        weight: 30,
        score: documentScore,
        missing: documentMissing,
        rejectedDocuments,
      },
      bank: {
        status: bankStatus,
        title: 'Bank Details',
        titleHi: 'बैंक विवरण',
        weight: 15,
        score: bankScore,
        missing: bankMissing,
        maskedAccountNumber,
        ifscCode: bank.ifscCode || '',
        accountHolderName: bank.accountHolderName || '',
        bankName: bank.bankName || '',
      },
      submission: {
        status: submissionStatus,
        title: 'Final Submission',
        titleHi: 'अंतिम सबमिशन',
        weight: 15,
        score: submissionScore,
        canSubmit,
      },
    },
    lastActivityAt: profile.lastRegistrationActivityAt || profile.updatedAt || new Date(),
  };
};

export const getRegistrationProgress = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let profile = await ProviderProfile.findOne({ userId }).populate('category');
    if (!profile) {
      // Auto-initialize profile if missing
      profile = await ProviderProfile.create({
        userId: user._id,
        fullName: user.email.split('@')[0],
        qualification: 'Medical Professional',
        chargesPerSession: 500,
        homeVisitAvailable: true,
        clinicVisitAvailable: false,
        serviceLocations: ['Indore'],
        workingHours: [],
      });
    }

    const breakdown = await calculateRegistrationBreakdown(profile, user);

    // Save recalculated progress percentage
    profile.registrationProgress = breakdown.progressPercentage;
    profile.completedSteps = breakdown.completedSections;
    await profile.save();

    // Trigger in-app notification reminder for incomplete registrations if not verified
    if (breakdown.progressPercentage < 100 && user.verificationStatus !== VerificationStatus.VERIFIED) {
      const existingReminder = await Notification.findOne({
        userId: user._id,
        type: 'INCOMPLETE_REGISTRATION',
      });
      if (!existingReminder) {
        await Notification.create({
          userId: user._id,
          title: 'Complete Your Registration / अपना रजिस्ट्रेशन पूरा करें',
          message:
            'Your provider registration is incomplete. Please continue from where you left off to complete your profile. / आपका प्रोवाइडर रजिस्ट्रेशन अधूरा है। कृपया जहां आपने छोड़ा था, वहीं से आगे जारी रखें।',
          type: 'INCOMPLETE_REGISTRATION',
          actionLabel: 'Continue Registration / रजिस्ट्रेशन जारी रखें',
          actionUrl: '/provider/complete-registration',
        });
        emitUserNotification(user._id.toString(), {
          title: 'Complete Your Registration / अपना रजिस्ट्रेशन पूरा करें',
          message: 'Your provider registration is incomplete. Please continue from where you left off to complete your profile.',
          type: 'INCOMPLETE_REGISTRATION',
        });
      }
    }

    return res.json({
      success: true,
      breakdown,
      profile: {
        id: profile._id,
        fullName: profile.fullName,
        gender: profile.gender,
        qualification: profile.qualification,
        category: profile.category,
        education: profile.education,
        experienceType: profile.experienceType,
        experienceValue: profile.experienceValue,
        experienceYears: profile.experienceYears,
        isNurse: profile.isNurse,
        nursingDetails: profile.nursingDetails,
        bankDetails: {
          accountHolderName: profile.bankDetails?.accountHolderName || '',
          bankName: profile.bankDetails?.bankName || '',
          ifscCode: profile.bankDetails?.ifscCode || '',
          maskedAccountNumber: breakdown.sections.bank.maskedAccountNumber,
        },
        city: profile.city || (profile.serviceLocations?.[0] ?? ''),
        address: profile.address || '',
      },
    });
  } catch (error) {
    next(error);
  }
};

export const saveRegistrationProgress = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let profile = await ProviderProfile.findOne({ userId });
    if (!profile) {
      profile = new ProviderProfile({
        userId: user._id,
        fullName: req.body.fullName || user.email.split('@')[0],
        qualification: req.body.qualification || 'Medical Professional',
        chargesPerSession: 500,
        workingHours: [],
      });
    }

    const {
      step,
      fullName,
      gender,
      city,
      address,
      category,
      qualification,
      experienceType,
      experienceValue,
      experienceYears,
      education,
      aadhaarDocId,
      panDocId,
      degreeDocId,
      studentIdDocId,
      profilePhotoDocId,
      selfieDocId,
      experienceCertDocId,
      labCertDocId,
      isNurse,
      nursingDetails,
      bankDetails,
    } = req.body;

    // 1. Personal Step Updates
    if (fullName) profile.fullName = fullName.trim();
    if (gender) profile.gender = gender;
    if (req.body.photo) profile.photo = req.body.photo;
    if (city) {
      profile.city = city.trim();
      if (!profile.serviceLocations || profile.serviceLocations.length === 0) {
        profile.serviceLocations = [city.trim()];
      }
    }
    if (address) profile.address = address.trim();

    // 2. Professional Step Updates
    if (category) profile.category = category;
    if (qualification) profile.qualification = qualification.trim();
    if (experienceType) profile.experienceType = experienceType;
    if (experienceValue !== undefined) {
      profile.experienceValue = Number(experienceValue);
      profile.experienceYears = Number(experienceValue);
    } else if (experienceYears !== undefined) {
      profile.experienceYears = Number(experienceYears);
      profile.experienceValue = Number(experienceYears);
    }
    if (education) {
      profile.education = {
        ...profile.education,
        collegeName: education.collegeName || profile.education?.collegeName,
        courseName: education.courseName || profile.education?.courseName,
        courseStatus: education.courseStatus || profile.education?.courseStatus || 'COMPLETED',
        startYear: education.startYear ? Number(education.startYear) : profile.education?.startYear,
        completionYear: education.completionYear ? Number(education.completionYear) : profile.education?.completionYear,
        studentIdNumber: education.studentIdNumber || profile.education?.studentIdNumber,
      };
    }
    if (isNurse !== undefined) profile.isNurse = Boolean(isNurse);
    if (nursingDetails) {
      profile.nursingDetails = {
        ...profile.nursingDetails,
        qualification: nursingDetails.qualification || profile.nursingDetails?.qualification,
        registrationNumber: nursingDetails.registrationNumber || profile.nursingDetails?.registrationNumber,
        degreeDocId: nursingDetails.degreeDocId || profile.nursingDetails?.degreeDocId,
        registrationDocId: nursingDetails.registrationDocId || profile.nursingDetails?.registrationDocId,
      };
    }

    // 3. Document Step Updates & User Association
    const docIdsToLink: any[] = [];
    if (aadhaarDocId) {
      profile.aadhaarDocId = aadhaarDocId;
      docIdsToLink.push(aadhaarDocId);
    }
    if (panDocId) {
      profile.panDocId = panDocId;
      docIdsToLink.push(panDocId);
    }
    if (degreeDocId) {
      profile.degreeDocId = degreeDocId;
      docIdsToLink.push(degreeDocId);
    }
    if (studentIdDocId) {
      profile.studentIdDocId = studentIdDocId;
      docIdsToLink.push(studentIdDocId);
    }
    if (profilePhotoDocId) {
      profile.profilePhotoDocId = profilePhotoDocId;
      docIdsToLink.push(profilePhotoDocId);
    }
    if (selfieDocId) {
      profile.selfieDocId = selfieDocId;
      docIdsToLink.push(selfieDocId);
    }
    if (experienceCertDocId) {
      profile.experienceCertDocId = experienceCertDocId;
      docIdsToLink.push(experienceCertDocId);
    }
    if (labCertDocId) {
      profile.labCertDocId = labCertDocId;
      docIdsToLink.push(labCertDocId);
    }
    if (nursingDetails?.degreeDocId) docIdsToLink.push(nursingDetails.degreeDocId);
    if (nursingDetails?.registrationDocId) docIdsToLink.push(nursingDetails.registrationDocId);

    if (docIdsToLink.length > 0) {
      await DocumentModel.updateMany({ _id: { $in: docIdsToLink } }, { $set: { userId: user._id } });
    }

    // 4. Bank Details Step Updates
    if (bankDetails) {
      profile.bankDetails = {
        accountHolderName: bankDetails.accountHolderName ? bankDetails.accountHolderName.trim() : profile.bankDetails?.accountHolderName,
        accountNumber: bankDetails.accountNumber ? bankDetails.accountNumber.trim() : profile.bankDetails?.accountNumber,
        ifscCode: bankDetails.ifscCode ? bankDetails.ifscCode.trim().toUpperCase() : profile.bankDetails?.ifscCode,
        bankName: bankDetails.bankName ? bankDetails.bankName.trim() : profile.bankDetails?.bankName,
        isSubmitted: true,
      };
    }

    if (step && Number(step) >= 1 && Number(step) <= 5) {
      profile.currentRegistrationStep = Number(step);
    }
    profile.lastRegistrationActivityAt = new Date();
    await profile.save();

    // Recalculate dynamic progress
    const populatedProfile = (await ProviderProfile.findById(profile._id).populate('category')) || profile;
    const breakdown = await calculateRegistrationBreakdown(populatedProfile, user);

    profile.registrationProgress = breakdown.progressPercentage;
    profile.completedSteps = breakdown.completedSections;
    await profile.save();

    return res.json({
      success: true,
      message: 'Registration progress saved successfully',
      breakdown,
      currentStep: profile.currentRegistrationStep,
    });
  } catch (error) {
    next(error);
  }
};

export const submitRegistration = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found' });
    }

    const profile = await ProviderProfile.findOne({ userId }).populate('category');
    if (!profile) {
      return res.status(400).json({ success: false, message: 'Provider profile record not found' });
    }

    const breakdown = await calculateRegistrationBreakdown(profile, user);

    if (!breakdown.sections.submission.canSubmit && user.verificationStatus !== VerificationStatus.VERIFIED) {
      return res.status(400).json({
        success: false,
        message: 'Cannot submit registration. Mandatory requirements are incomplete.',
        missingRequirements: breakdown.missingRequirements,
        rejectedDocuments: breakdown.rejectedDocuments,
      });
    }

    // Mark as completed & submitted
    profile.registrationCompletedAt = new Date();
    profile.registrationProgress = 100;
    if (!profile.completedSteps?.includes('SUBMISSION')) {
      profile.completedSteps = [...(profile.completedSteps || []), 'SUBMISSION'];
    }
    profile.lastRegistrationActivityAt = new Date();
    await profile.save();

    if (user.verificationStatus !== VerificationStatus.VERIFIED) {
      user.verificationStatus = VerificationStatus.PENDING_VERIFICATION;
      user.rejectionReason = undefined;
      await user.save();
    }

    // Stop and delete in-app reminder notifications for this user
    await Notification.deleteMany({
      userId: user._id,
      type: 'INCOMPLETE_REGISTRATION',
    });

    return res.json({
      success: true,
      message: 'Provider registration submitted successfully. Your profile is now under review by Admin.',
      registrationCompletedAt: profile.registrationCompletedAt,
      verificationStatus: user.verificationStatus,
    });
  } catch (error) {
    next(error);
  }
};


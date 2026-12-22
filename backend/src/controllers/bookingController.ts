import { Response, NextFunction } from 'express';
import Booking, { PlanStatus } from '../models/Booking';
import Service from '../models/Service';
import CustomerProfile from '../models/CustomerProfile';
import ProviderProfile from '../models/ProviderProfile';
import LabProfile from '../models/LabProfile';
import ServiceCategory from '../models/ServiceCategory';
import User from '../models/User';
import Settlement from '../models/Settlement';
import Payment from '../models/Payment';
import CategoryPricingConfig from '../models/CategoryPricingConfig';
import Coupon from '../models/Coupon';
import { AuthRequest } from '../middlewares/auth';
import { BookingSource, BookingStatus, PaymentStatus, UserRole, VerificationStatus, BookingPlan } from '../constants/enums';
import { generateRecurringSessions } from '../services/recurringEngine';
import { createNotification } from '../services/notificationService';
import { createEarningLedgerRecord } from './settlementController';
import { buildBookingPolicySnapshot } from './policyController';
import {
  calculateCommission,
  calculatePlanPricing,
  resolveBookingPlan,
  generatePlanSchedule,
  applyCouponToFinancials,
} from '../utils/commissionCalculator';
import { validateIndianAddress } from '../utils/indiaValidation';
import { validateIndoreLocation } from '../utils/indoreValidation';
import { calculateHaversineDistance } from '../utils/distance';
import { sanitizeProviderName, sanitizeCategoryName } from '../utils/nameSanitizer';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';
import {
  isGenderMatchingRequired,
  normalizePatientGender,
  isProviderGenderEligible,
} from '../utils/genderMatching';
import {
  emitBookingAccepted,
  emitBookingStarted,
  emitBookingCompleted,
  emitBookingCancelled,
  emitNewBookingRequest,
  emitBookingClaimed,
} from '../services/socketService';
import {
  calculateDistanceMeters,
  formatDistance,
  isValidCoordinate,
  isLocationStale,
} from '../utils/geolocation';
import {
  isProviderRestrictedAuthoritative,
  calculateProviderSettlementStatus,
  RESTRICTION_REASON,
} from '../services/cashSettlementService';
import { sendBookingRequestPushNotifications } from '../services/pushNotificationService';

const generateBookingNumber = () => {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random4 = Math.floor(1000 + Math.random() * 9000);
  return `CP-${dateStr}-${random4}`;
};

// State transition validation matrix
const ALLOWED_TRANSITIONS: { [key in BookingStatus]?: BookingStatus[] } = {
  [BookingStatus.REQUESTED]: [BookingStatus.ACCEPTED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.NO_PROVIDER_FOUND],
  [BookingStatus.SEARCHING]: [BookingStatus.ACCEPTED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.NO_PROVIDER_FOUND],
  [BookingStatus.PENDING]: [BookingStatus.ACCEPTED, BookingStatus.REJECTED, BookingStatus.CANCELLED, BookingStatus.NO_PROVIDER_FOUND],
  [BookingStatus.ACCEPTED]: [BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED, BookingStatus.NO_SHOW],
  [BookingStatus.IN_PROGRESS]: [BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.CANCELLED],
  [BookingStatus.COMPLETED]: [BookingStatus.PAYMENT_PENDING, BookingStatus.PAID],
  [BookingStatus.PAYMENT_PENDING]: [BookingStatus.PAID, BookingStatus.COMPLETED, BookingStatus.CANCELLED],
  [BookingStatus.PAID]: [],
  [BookingStatus.NO_PROVIDER_FOUND]: [BookingStatus.REQUESTED, BookingStatus.CANCELLED],
  [BookingStatus.REJECTED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.NO_SHOW]: [],
};

// Helper: Conflict Checker for Single Booking Slot
const checkSlotConflict = async (entityId: { providerId?: any; clinicId?: any; labId?: any }, date: string, startTime: string, excludeBookingId?: string) => {
  const filter: any = {
    bookingDate: date,
    'timeSlot.startTime': startTime,
    status: { $in: [BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS] },
  };

  if (excludeBookingId) {
    filter._id = { $ne: excludeBookingId };
  }

  if (entityId.providerId) filter.providerId = entityId.providerId;
  if (entityId.clinicId) filter.clinicId = entityId.clinicId;
  if (entityId.labId) filter.labId = entityId.labId;

  const conflict = await Booking.findOne(filter);
  return conflict;
};

// Create Online Booking (Customer Request - Post-Service Payment Model)
export const createOnlineBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user!.id;
    const {
      providerId,
      clinicId,
      labId,
      rebookedFromBookingId,
      bookingFor,
      patientType,
      preferredProviderGender,
      serviceCategoryId,
      serviceId,
      serviceMode,
      engagementType,
      recurringConfig,
      serviceAddress,
      bookingDate,
      timeSlot,
      notes,
    } = req.body;

    let validRebookedFromId: any = undefined;
    let origBooking: any = null;
    if (rebookedFromBookingId) {
      try {
        origBooking = await Booking.findById(rebookedFromBookingId);
        if (origBooking && origBooking.customerId.toString() === customerId.toString()) {
          validRebookedFromId = origBooking._id;
        }
      } catch (_) {}
    }

    const targetService = await Service.findById(serviceId);
    if (!targetService || !targetService.isActive) {
      return res.status(400).json({ success: false, message: 'Invalid or inactive service requested' });
    }

    // ONLY HOME_VISIT IS ALLOWED FOR NEW CUSTOMER BOOKINGS
    if (serviceMode !== 'HOME_VISIT') {
      return res.status(400).json({
        success: false,
        message: 'Only HOME_VISIT bookings are supported. Clinic Visit and Lab Visit physical appointments have been removed.',
      });
    }

    // SERVER-SIDE INDIA & INDORE LOCATION VALIDATION
    if (serviceMode === 'HOME_VISIT' && serviceAddress) {
      const indiaCheck = validateIndianAddress(serviceAddress);
      if (!indiaCheck.isValid) {
        return res.status(400).json({
          success: false,
          message: indiaCheck.message || 'Sorry, our services are currently available only in India.',
        });
      }

      const indoreCheck = validateIndoreLocation(serviceAddress);
      if (!indoreCheck.isIndore) {
        return res.status(400).json({
          success: false,
          outsideIndore: true,
          message: indoreCheck.message,
        });
      }
    }

    const customerUser = await User.findById(customerId);
    if (!customerUser || !customerUser.isActive) {
      return res.status(401).json({ success: false, message: 'Customer account not found or inactive' });
    }
    if (customerUser.isBlocked) {
      return res.status(403).json({
        success: false,
        isBlocked: true,
        message: `Your account has been blocked by an administrator. Reason: ${customerUser.blockedReason || 'Policy violation'}. You cannot create new bookings.`,
      });
    }

    // 1. DUPLICATE ACTIVE BOOKING CHECK: Prevent customer from creating multiple simultaneous active requests
    const existingActiveBooking = await Booking.findOne({
      customerId,
      $or: [
        {
          status: {
            $in: [
              BookingStatus.REQUESTED,
              BookingStatus.SEARCHING,
              BookingStatus.ACCEPTED,
              BookingStatus.IN_PROGRESS,
              BookingStatus.PAYMENT_PENDING,
            ],
          },
        },
        {
          status: BookingStatus.COMPLETED,
          paymentStatus: { $ne: 'PAID' },
        },
      ],
    })
      .sort({ createdAt: -1 })
      .populate('serviceId')
      .populate('serviceCategoryId')
      .populate('providerId', 'fullName photo phone qualification experienceYears verificationStatus');

    if (existingActiveBooking) {
      return res.status(409).json({
        success: false,
        alreadyActive: true,
        message: 'You already have an active service request in progress. Please check your existing request.',
        booking: existingActiveBooking,
        activeBookingId: existingActiveBooking._id,
      });
    }

    const targetCatDoc = await ServiceCategory.findById(serviceCategoryId);
    const categorySlug = targetCatDoc?.slug || '';
    const isLabCategory = categorySlug === 'lab-tests' || targetCatDoc?.name?.toLowerCase().includes('lab');

    // Safe Gender Preference Validation
    const resolvedBookingFor = bookingFor !== undefined ? bookingFor : origBooking?.bookingFor;
    const resolvedPatientType = patientType !== undefined ? patientType : origBooking?.patientType;
    const resolvedPreferredGender = preferredProviderGender !== undefined ? preferredProviderGender : origBooking?.preferredProviderGender;

    let finalBookingFor: 'SELF' | 'SOMEONE_ELSE' | undefined = undefined;
    if (resolvedBookingFor) {
      const bFor = String(resolvedBookingFor).trim().toUpperCase();
      if (['SELF', 'SOMEONE_ELSE'].includes(bFor)) {
        finalBookingFor = bFor as 'SELF' | 'SOMEONE_ELSE';
      }
    }

    const genderValidation = normalizePatientGender(
      categorySlug,
      targetCatDoc?.name,
      resolvedPatientType,
      resolvedPreferredGender
    );

    if (!genderValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: genderValidation.message || 'Invalid patient gender selection or provider preference.',
      });
    }

    const finalPatientType = genderValidation.patientType;
    const finalPreferredGender = genderValidation.preferredProviderGender;

    let providerUser: any = null;
    let targetProvProfile: any = null;
    if (providerId) {
      providerUser = await User.findById(providerId);
      if (providerUser && providerUser.isBlocked) {
        return res.status(400).json({
          success: false,
          message: 'The selected provider is currently unavailable.',
        });
      }
      targetProvProfile = await ProviderProfile.findOne({ userId: providerId });
      if (!targetProvProfile || !targetProvProfile.isAvailable) {
        return res.status(400).json({
          success: false,
          message: 'The selected provider is currently not available to receive new bookings.',
        });
      }

      // Cash Settlement 24-Hour Restriction Check for directly selected provider
      const directRestricted = await isProviderRestrictedAuthoritative(providerId);
      if (directRestricted.isRestricted) {
        return res.status(400).json({
          success: false,
          message: 'The selected provider is currently not available to receive new bookings.',
        });
      }

      // Safe Gender Eligibility Check for directly selected provider
      if (!isLabCategory && finalPreferredGender) {
        const directEligibility = isProviderGenderEligible({
          categorySlug,
          categoryName: targetCatDoc?.name,
          preferredProviderGender: finalPreferredGender,
          providerGender: targetProvProfile.gender,
        });
        if (!directEligibility.eligible) {
          return res.status(400).json({
            success: false,
            message: directEligibility.reason || 'The selected provider does not match the patient\'s requested gender matching requirements.',
          });
        }
      }
    }

    const customerProfile = await CustomerProfile.findOne({ userId: customerId });

    // Authoritative Blood Test Visit Charges Logic (₹350 Threshold Rule)
    const isBloodTest = isLabCategory || targetCatDoc?.slug === 'lab-test' || targetCatDoc?.slug === 'lab-tests' || targetService.testCategory === 'Blood Test';
    let visitCharges = 0;
    let visitChargeType: 'FREE' | 'PAID' = 'FREE';

    if (isBloodTest) {
      if (targetService.visitChargeType === 'FREE') {
        visitCharges = 0;
        visitChargeType = 'FREE';
      } else {
        // Authoritative ₹350 Rule: Strictly > ₹350 is FREE; <= ₹350 is applicable charge
        const discountedPrice = targetService.basePrice;
        if (discountedPrice > 350) {
          visitCharges = 0;
          visitChargeType = 'FREE';
        } else {
          visitCharges = Number(targetService.visitChargeAmount) || 30;
          visitChargeType = 'PAID';
        }
      }
    }

    let homeFee = 0;
    if (isBloodTest) {
      homeFee = visitCharges;
    }

    // Authoritative Server-Side Plan Resolution
    const requestedPlanRaw = req.body.bookingPlan || req.body.planType || (engagementType === 'REGULAR_RECURRING' ? 'WEEKLY' : 'SINGLE');
    const resolvedBookingPlan = resolveBookingPlan(requestedPlanRaw);

    // Reject non-single plans for Lab Tests
    if (isLabCategory && resolvedBookingPlan !== 'SINGLE') {
      return res.status(400).json({
        success: false,
        message: 'Lab Test services are available only for Single Visit bookings.',
      });
    }

    // Schedule & Visit Count Resolution
    let finalScheduledDates: string[] = [];
    if (Array.isArray(req.body.scheduledDates) && req.body.scheduledDates.length > 0) {
      finalScheduledDates = Array.from(new Set(req.body.scheduledDates.filter((d: any) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort() as string[];
    }

    if (finalScheduledDates.length === 0) {
      const planDurationWeeks = req.body.recurringConfig?.durationWeeks || (resolvedBookingPlan === 'WEEKLY' ? 1 : 4);
      const generated = generatePlanSchedule({
        startDate: bookingDate,
        plan: resolvedBookingPlan,
        durationWeeks: planDurationWeeks,
        daysOfWeek: req.body.recurringConfig?.daysOfWeek,
        frequency: req.body.recurringConfig?.frequency || 'DAILY',
      });
      finalScheduledDates = generated.scheduledDates;
    }

    const scheduledVisitsCount = resolvedBookingPlan === 'SINGLE' ? 1 : finalScheduledDates.length;

    // Fetch Category-Level Pricing Defaults if present in DB
    const categoryConfigDoc = await CategoryPricingConfig.findOne({ categoryId: targetService.categoryId });
    const categoryConfig = categoryConfigDoc ? categoryConfigDoc.toObject() : undefined;

    // Calculate Authoritative Pricing with hierarchy: Service Specific -> Category Default -> System Baseline
    const planPricing = calculatePlanPricing({
      category: targetCatDoc?.slug || targetCatDoc?.name,
      basePrice: targetService.basePrice,
      plan: resolvedBookingPlan,
      scheduledVisitsCount,
      serviceConfig: targetService.toObject(),
      categoryConfig,
    });

    // Handle Optional Coupon Application & Financial Allocation
    let couponDiscount = 0;
    let couponAllocation: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL' = 'CAREPULSE';
    let appliedCouponCode: string | undefined = undefined;

    if (req.body.couponCode) {
      const cCode = String(req.body.couponCode).trim().toUpperCase();
      const couponDoc = await Coupon.findOne({ code: cCode, isActive: true });
      if (couponDoc) {
        const isNotExpired = !couponDoc.expiryDate || new Date() <= new Date(couponDoc.expiryDate);
        const isStarted = !couponDoc.startDate || new Date() >= new Date(couponDoc.startDate);
        const hasUsageLeft = !couponDoc.usageLimit || couponDoc.usedCount < couponDoc.usageLimit;
        const meetsMinAmount = !couponDoc.minBookingAmount || (planPricing.totalPlanPrice >= couponDoc.minBookingAmount);
        const planAllowed = !couponDoc.applicablePlans || couponDoc.applicablePlans.length === 0 || couponDoc.applicablePlans.includes(resolvedBookingPlan as any);

        // Check per-customer limit
        let customerAllowed = true;
        if (customerId && couponDoc.perCustomerLimit && couponDoc.perCustomerLimit > 0) {
          const userRedemptions = await Booking.countDocuments({
            customerId,
            $or: [{ 'pricing.couponCode': cCode }, { 'pricingRules.couponCode': cCode }],
            status: { $nin: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
          });
          if (userRedemptions >= couponDoc.perCustomerLimit) {
            customerAllowed = false;
          }
        }

        if (isNotExpired && isStarted && hasUsageLeft && meetsMinAmount && planAllowed && customerAllowed) {
          // Atomic update to prevent race conditions during concurrent redemptions
          const atomicCoupon = await Coupon.findOneAndUpdate(
            {
              _id: couponDoc._id,
              isActive: true,
              $or: [
                { usageLimit: { $exists: false } },
                { usageLimit: null },
                { usageLimit: 0 },
                { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
              ],
            },
            { $inc: { usedCount: 1 } },
            { new: true }
          );

          if (atomicCoupon) {
            const impact = applyCouponToFinancials({
              customerPrice: planPricing.totalPlanPrice,
              platformCommission: planPricing.totalPlatformCommission,
              providerPayout: planPricing.totalProviderEarnings,
              coupon: atomicCoupon,
            });
            couponDiscount = impact.discountAmount;
            couponAllocation = impact.financialAllocation;
            appliedCouponCode = atomicCoupon.code;
            planPricing.totalPlanPrice = impact.finalCustomerPrice;
            planPricing.totalPlatformCommission = impact.adjustedCommission;
            planPricing.totalProviderEarnings = impact.adjustedProviderPayout;

            // Synchronize per-visit amounts for Single visits
            if (scheduledVisitsCount === 1) {
              planPricing.customerPricePerVisit = impact.finalCustomerPrice;
              planPricing.platformCommissionPerVisit = impact.adjustedCommission;
              planPricing.providerEarningPerVisit = impact.adjustedProviderPayout;
            }
          }
        }
      }
    }

    const totalAmount = planPricing.totalPlanPrice + homeFee;
    const isRecurring = resolvedBookingPlan !== 'SINGLE' || engagementType === 'REGULAR_RECURRING';

    const pricingRulesSnapshot = {
      plan: resolvedBookingPlan,
      serviceCategory: planPricing.serviceCategory,
      customerPricePerVisit: planPricing.customerPricePerVisit,
      platformCommissionPerVisit: planPricing.platformCommissionPerVisit,
      providerEarningPerVisit: planPricing.providerEarningPerVisit,
      discountPercent: planPricing.discountPercent,
      discountAmountPerVisit: planPricing.discountAmountPerVisit,
      scheduledVisitsCount,
      totalPlanPrice: totalAmount,
      totalPlatformCommission: planPricing.totalPlatformCommission,
      totalProviderEarnings: planPricing.totalProviderEarnings,
      couponCode: appliedCouponCode,
      couponDiscount,
      couponAllocation,
      pricingVersion: planPricing.pricingVersion || targetService.pricingVersion || 1,
      startDate: bookingDate,
      endDate: finalScheduledDates[finalScheduledDates.length - 1] || bookingDate,
      rulesAppliedAt: new Date(),
    };

    // SERVER-SIDE CATEGORY SELECTIVE DISCOVERY & MATCHING (RAPIDO STYLE)
    let eligibleProviderResponses: Array<{ providerId: any; status: string; distance: number }> = [];
    let nearbyProviderCount = 0;
    let initialStatus = BookingStatus.REQUESTED;

    if (serviceMode === 'HOME_VISIT') {
      const patientLat = serviceAddress?.latitude;
      const patientLng = serviceAddress?.longitude;

      if (isLabCategory) {
        // LAB TEST REQUEST: Match ONLY verified active Labs offering home sample collection
        const verifiedLabs = await User.find({
          role: UserRole.LAB,
          verificationStatus: VerificationStatus.VERIFIED,
          isActive: true,
          isBlocked: { $ne: true },
        }).select('_id email phone');

        const labUserIds = verifiedLabs.map((u) => u._id);
        const labProfiles = await LabProfile.find({
          userId: { $in: labUserIds },
          homeSampleCollectionAvailable: true,
        });

        const matchingLabs: Array<{ userId: any; distance: number }> = [];
        for (const lProfile of labProfiles) {
          let dist = 1.5;
          if (patientLat && patientLng && lProfile.latitude && lProfile.longitude) {
            dist = calculateHaversineDistance(patientLat, patientLng, lProfile.latitude, lProfile.longitude);
          } else if (lProfile.city && serviceAddress?.city && lProfile.city.toLowerCase() === serviceAddress.city.toLowerCase()) {
            dist = 2.0;
          }

          if (dist <= 15.0 || !patientLat) {
            matchingLabs.push({ userId: lProfile.userId, distance: dist });
          }
        }

        matchingLabs.sort((a, b) => a.distance - b.distance);

        if (labId) {
          const targetLabUser = await User.findById(labId);
          if (targetLabUser && targetLabUser.isBlocked) {
            return res.status(400).json({ success: false, message: 'The selected lab is currently unavailable.' });
          }
          eligibleProviderResponses = [{ providerId: labId, status: 'PENDING', distance: 1.0 }];
          nearbyProviderCount = 1;
        } else {
          eligibleProviderResponses = matchingLabs.map((ml) => ({
            providerId: ml.userId,
            status: 'PENDING',
            distance: ml.distance,
          }));
          nearbyProviderCount = matchingLabs.length;
        }
        initialStatus = nearbyProviderCount > 0 ? BookingStatus.REQUESTED : BookingStatus.NO_PROVIDER_FOUND;
      } else {
        // INDIVIDUAL HEALTHCARE PROVIDER REQUEST (Physiotherapy, Occupational Therapy, Elder Care)
        const verifiedUsers = await User.find({
          role: UserRole.PROVIDER,
          verificationStatus: VerificationStatus.VERIFIED,
          isActive: true,
          isBlocked: { $ne: true },
        }).select('_id fullName email phone photo verificationStatus');

        const providerUserIds = verifiedUsers.map((u) => u._id);
        const providerProfiles = await ProviderProfile.find({
          userId: { $in: providerUserIds },
          homeVisitAvailable: true,
          isAvailable: true,
          isCashSettlementOverdue: { $ne: true },
        });

        const matchingProviders: Array<{ userId: any; distance: number }> = [];

        for (const pProfile of providerProfiles) {
          if (pProfile.isCashSettlementOverdue) {
            continue;
          }
          // STRICT CATEGORY OR SERVICE MATCHING
          const catMatch =
            pProfile.category &&
            (pProfile.category.toString() === serviceCategoryId.toString() ||
              (typeof pProfile.category === 'object' && (pProfile.category as any)._id?.toString() === serviceCategoryId.toString()));
          const srvMatch =
            pProfile.servicesOffered &&
            pProfile.servicesOffered.some(
              (s: any) =>
                s.toString() === serviceId.toString() || (typeof s === 'object' && s._id?.toString() === serviceId.toString())
            );

          if (catMatch || srvMatch) {
            // Strict Provider Gender Compatibility Filtering
            const genderEligible = isProviderGenderEligible({
              categorySlug,
              categoryName: targetCatDoc?.name,
              preferredProviderGender: finalPreferredGender,
              providerGender: pProfile.gender,
            });

            if (!genderEligible.eligible) {
              continue;
            }

            let dist = 1.5;
            if (patientLat && patientLng && pProfile.latitude && pProfile.longitude) {
              dist = calculateHaversineDistance(patientLat, patientLng, pProfile.latitude, pProfile.longitude);
            } else if (pProfile.city && serviceAddress?.city && pProfile.city.toLowerCase() === serviceAddress.city.toLowerCase()) {
              dist = 2.0;
            }

            if (dist <= 5.0 || !patientLat) {
              matchingProviders.push({ userId: pProfile.userId, distance: dist });
            }
          }
        }

        matchingProviders.sort((a, b) => a.distance - b.distance);

        if (providerId) {
          const foundSpec = matchingProviders.find((mp) => mp.userId.toString() === providerId.toString());
          eligibleProviderResponses = [
            {
              providerId,
              status: 'PENDING',
              distance: foundSpec ? foundSpec.distance : 1.0,
            },
          ];
          nearbyProviderCount = 1;
          initialStatus = BookingStatus.SEARCHING;
        } else {
          eligibleProviderResponses = matchingProviders.map((mp) => ({
            providerId: mp.userId,
            status: 'PENDING',
            distance: mp.distance,
          }));
          nearbyProviderCount = matchingProviders.length;
          initialStatus = nearbyProviderCount > 0 ? BookingStatus.SEARCHING : BookingStatus.NO_PROVIDER_FOUND;
        }
      }
    } else {
      initialStatus = BookingStatus.PENDING;
    }

    const serviceOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const policySnapshot = await buildBookingPolicySnapshot();

    // Create Booking Document
    const booking = await Booking.create({
      bookingNumber: generateBookingNumber(),
      bookingSource: BookingSource.ONLINE,
      createdById: customerId,
      customerId,
      customerCarePulseId: (customerUser as any)?.carePulseId,
      policySnapshot,
      customerDetails: {
        name: customerProfile?.fullName || (customerUser as any)?.fullName || customerUser?.email?.split('@')[0] || 'Customer',
        phone: customerUser?.phone || '',
        email: customerUser?.email,
      },
      providerId: providerId || undefined,
      providerCarePulseId: (providerUser as any)?.carePulseId,
      clinicId,
      labId,
      serviceCategoryId,
      serviceId,
      bookingFor: finalBookingFor,
      patientType: finalPatientType,
      preferredProviderGender: finalPreferredGender,
      serviceMode,
      engagementType: engagementType || (resolvedBookingPlan !== 'SINGLE' ? 'REGULAR_RECURRING' : 'ONE_TIME'),
      bookingPlan: resolvedBookingPlan,
      planType: resolvedBookingPlan,
      pricingRules: pricingRulesSnapshot,

      isRecurringParent: isRecurring,
      planStatus: isRecurring ? PlanStatus.ACTIVE : undefined,
      recurringConfig: isRecurring
        ? {
            frequency: recurringConfig?.frequency || 'DAILY',
            startDate: bookingDate,
            endDate: finalScheduledDates[finalScheduledDates.length - 1],
            durationWeeks: recurringConfig?.durationWeeks || (resolvedBookingPlan === 'WEEKLY' ? 1 : 4),
            preferredTimeSlot: timeSlot,
            daysOfWeek: recurringConfig?.daysOfWeek || [],
            totalSessionsExpected: scheduledVisitsCount,
          }
        : undefined,

      serviceAddress,
      bookingDate,
      timeSlot,
      pricing: {
        baseFee: planPricing.customerPricePerVisit,
        homeCollectionFee: homeFee,
        visitCharges: visitCharges,
        visitChargeType: visitChargeType,
        discountFee: planPricing.discountAmountPerVisit * scheduledVisitsCount,
        totalAmount,
        perVisitPrice: planPricing.customerPricePerVisit,
        scheduledVisitsCount,
        discountPercent: planPricing.discountPercent,
        platformFee: planPricing.totalPlatformCommission,
        platformCommission: planPricing.totalPlatformCommission,
        providerAmount: planPricing.totalProviderEarnings,
        commissionType: (resolvedBookingPlan === 'SINGLE' && (targetCatDoc?.slug?.includes('elder') || targetCatDoc?.slug?.includes('lab'))) ? 'PERCENTAGE' : 'FIXED',
        commissionRate: planPricing.discountPercent,
        commissionFixedAmount: planPricing.platformCommissionPerVisit,
        couponCode: appliedCouponCode,
        couponDiscount,
        couponAllocation,
        pricingVersion: pricingRulesSnapshot.pricingVersion,
      },
      nearbyProviderCount,
      providerResponses: eligibleProviderResponses,
      paymentStatus: 'PENDING',
      status: initialStatus,
      serviceOtp,
      serviceOtpHash: serviceOtp,
      statusHistory: [
        {
          status: initialStatus,
          changedBy: customerId as any,
          timestamp: new Date(),
          notes: isRecurring
            ? `${resolvedBookingPlan === 'WEEKLY' ? 'Weekly' : 'Monthly'} Hiring Plan created with ${scheduledVisitsCount} scheduled visits.`
            : `Service request created. Discovered ${nearbyProviderCount} nearby providers within 5 km. Payment pending until service completion.`,
        },
      ],
      rebookedFromBookingId: validRebookedFromId,
      notes,
    });

    let sessionEngineResult = null;
    if (isRecurring) {
      sessionEngineResult = await generateRecurringSessions({
        parentBooking: booking,
        durationWeeks: recurringConfig?.durationWeeks || (resolvedBookingPlan === 'WEEKLY' ? 1 : 4),
        specificDates: finalScheduledDates,
      });
    }

    // Broadcast Notifications & Real-Time Socket Events to Eligible Nearby Providers
    for (const pResp of eligibleProviderResponses) {
      await createNotification(
        pResp.providerId,
        'New Nearby Service Request',
        `New ${serviceMode.replace('_', ' ')} request #${booking.bookingNumber} for ${targetService.name} within ${pResp.distance} km.`,
        'BOOKING_CREATED',
        booking._id.toString()
      );

      try {
        const socketPayload = {
          _id: booking._id.toString(),
          bookingId: booking._id.toString(),
          bookingNumber: booking.bookingNumber,
          serviceCategory: {
            id: (targetCatDoc as any)?._id?.toString() || serviceCategoryId,
            name: targetCatDoc?.name || 'Healthcare Service',
            slug: targetCatDoc?.slug || '',
          },
          service: {
            id: (targetService as any)?._id?.toString() || serviceId,
            name: targetService?.name || 'Medical Service',
          },
          serviceCategoryId: (targetCatDoc as any) || { _id: serviceCategoryId, name: (targetCatDoc as any)?.name || 'Healthcare Category' },
          serviceId: (targetService as any) || { _id: serviceId, name: (targetService as any)?.name || 'Medical Service' },
          patientType: finalPatientType || booking.patientType || null,
          bookingFor: finalBookingFor || booking.bookingFor || 'SELF',
          customerDetails: booking.customerDetails,
          serviceAddress: booking.serviceAddress,
          distanceKm: pResp.distance !== undefined ? pResp.distance : null,
          pricing: booking.pricing,
          totalAmount: booking.pricing?.totalAmount || targetService.basePrice,
          serviceMode: booking.serviceMode,
          bookingDate: booking.bookingDate,
          timeSlot: booking.timeSlot,
          notes: booking.notes || '',
          status: booking.status,
          requestedAt: new Date().toISOString(),
          createdAt: booking.createdAt || new Date().toISOString(),
        };
        emitNewBookingRequest(pResp.providerId.toString(), socketPayload);
      } catch (err) {
        console.warn('[Socket.IO] Error emitting new booking request:', err);
      }
    }

    // Dispatch Instant Mobile Push Notifications to all verified, active, Ready-to-Work providers
    const eligibleProviderUserIds = eligibleProviderResponses.map((r) => r.providerId);
    if (eligibleProviderUserIds.length > 0) {
      const categoryDisplayName = targetCatDoc?.name || 'Healthcare Service';
      try {
        sendBookingRequestPushNotifications({
          booking,
          categoryName: categoryDisplayName,
          recipientUserIds: eligibleProviderUserIds,
        }).catch((err) => {
          console.warn('[PushNotification] Safe push dispatch warning in booking creation:', err?.message);
        });
      } catch (pushErr: any) {
        console.warn('[PushNotification] Error scheduling booking request push:', pushErr?.message);
      }
    }

    return res.status(201).json({
      success: true,
      message: isRecurring
        ? `Personal/Regular Hiring Plan created. Generated ${sessionEngineResult?.totalGenerated} recurring sessions.`
        : `Service request created successfully. Finding nearby specialists within 5 km.`,
      booking,
      recurringSessionsInfo: sessionEngineResult,
    });
  } catch (error) {
    next(error);
  }
};

// Create Manual Booking (Admin/Staff)
export const createManualBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const createdById = req.user!.id;
    const {
      customerId,
      customerDetails,
      customerName,
      customerPhone,
      customerEmail,
      providerId,
      assignedProviderId,
      clinicId,
      labId,
      serviceCategoryId,
      serviceId,
      serviceMode,
      engagementType,
      recurringConfig,
      serviceAddress,
      bookingDate,
      timeSlot,
      notes,
    } = req.body;

    const targetService = await Service.findById(serviceId);
    if (!targetService || !targetService.isActive) {
      return res.status(400).json({ success: false, message: 'Invalid or inactive service' });
    }

    if (customerId) {
      const custUser = await User.findById(customerId);
      if (custUser && custUser.isBlocked) {
        return res.status(400).json({ success: false, message: 'Cannot create booking for a blocked customer account.' });
      }
    }

    const targetProviderId = providerId || assignedProviderId;
    if (targetProviderId) {
      const provUser = await User.findById(targetProviderId);
      if (provUser && provUser.isBlocked) {
        return res.status(400).json({ success: false, message: 'Cannot assign a blocked provider.' });
      }

      // Cash Settlement 24-Hour Restriction Check for manual assignment
      const directRestricted = await isProviderRestrictedAuthoritative(targetProviderId);
      if (directRestricted.isRestricted) {
        return res.status(400).json({
          success: false,
          message: 'The selected provider is currently restricted from receiving new bookings due to overdue platform settlement.',
        });
      }
    }

    if (clinicId) {
      const clinicUser = await User.findById(clinicId);
      if (clinicUser && clinicUser.isBlocked) {
        return res.status(400).json({ success: false, message: 'Cannot assign a blocked clinic.' });
      }
    }

    if (labId) {
      const labUser = await User.findById(labId);
      if (labUser && labUser.isBlocked) {
        return res.status(400).json({ success: false, message: 'Cannot assign a blocked lab.' });
      }
    }

    const totalAmount = targetService.basePrice;
    const isRecurring = engagementType === 'REGULAR_RECURRING';
    const policySnapshot = await buildBookingPolicySnapshot();

    const booking = await Booking.create({
      bookingNumber: generateBookingNumber(),
      bookingSource: BookingSource.MANUAL,
      createdById,
      customerId,
      customerDetails,
      policySnapshot,
      providerId,
      clinicId,
      labId,
      serviceCategoryId,
      serviceId,
      serviceMode,
      engagementType: engagementType || 'ONE_TIME',

      isRecurringParent: isRecurring,
      planStatus: isRecurring ? PlanStatus.ACTIVE : undefined,
      recurringConfig: isRecurring
        ? {
            frequency: recurringConfig?.frequency || 'DAILY',
            startDate: bookingDate,
            durationWeeks: recurringConfig?.durationWeeks || 2,
            preferredTimeSlot: timeSlot,
            daysOfWeek: recurringConfig?.daysOfWeek || [],
          }
        : undefined,

      serviceAddress,
      bookingDate,
      timeSlot,
      pricing: {
        baseFee: targetService.basePrice,
        homeCollectionFee: 0,
        discountFee: 0,
        totalAmount,
      },
      status: BookingStatus.ACCEPTED,
      statusHistory: [
        {
          status: BookingStatus.ACCEPTED,
          changedBy: createdById as any,
          timestamp: new Date(),
          notes: 'Manual booking created by admin/staff',
        },
      ],
      notes,
    });

    return res.status(201).json({ success: true, message: 'Manual booking created successfully', booking });
  } catch (error) {
    next(error);
  }
};

// Get My Bookings (Customer / Provider)
export const getMyBookings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    const filter: any = {};
    if (role === UserRole.CUSTOMER) filter.customerId = userId;
    else if (role === UserRole.PROVIDER) {
      filter.$or = [
        { providerId: userId },
        { assignedProviderId: userId },
        { 'providerResponses.providerId': userId },
        {
          providerId: { $in: [null, undefined] },
          status: { $in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
          serviceMode: 'HOME_VISIT',
        },
      ];
    } else if (role === UserRole.CLINIC) filter.clinicId = userId;
    else if (role === UserRole.LAB) filter.labId = userId;

    const bookings = await Booking.find(filter)
      .populate('customerId', 'fullName phone email')
      .populate('serviceCategoryId')
      .populate('serviceId')
      .populate('providerId', 'fullName photo qualification experienceYears verificationStatus')
      .populate('clinicId')
      .populate('labId')
      .sort({ createdAt: -1 });

    return res.json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    next(error);
  }
};

// Get Provider Specific Bookings & Live Broadcast Requests (Category Selective Match)
export const getProviderBookings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await User.findById(userId).lean();
    const isVerified = user?.verificationStatus === VerificationStatus.VERIFIED;
    const verificationStatus = user?.verificationStatus || VerificationStatus.PENDING_VERIFICATION;

    // Strict Rule: Unverified providers cannot view or accept patient requests
    if (!isVerified) {
      return res.json({
        success: true,
        isVerified: false,
        verificationStatus,
        rejectionReason: user?.rejectionReason,
        count: 0,
        bookings: [],
      });
    }

    const providerProfile = await ProviderProfile.findOne({ userId }).lean();
    const isAvailable = Boolean(providerProfile?.isAvailable);
    const availabilityStatus = providerProfile?.availabilityStatus || (isAvailable ? 'available' : 'offline');

    // Find Lab Tests category ID to exclude lab test requests from individual provider feeds
    const labCatDoc = await ServiceCategory.findOne({ slug: { $in: ['lab-test', 'lab-tests'] } }).lean();
    const labCatId = labCatDoc?._id;

    const providerCategory = providerProfile?.category;
    const servicesOffered = providerProfile?.servicesOffered || [];

    // Current date string (YYYY-MM-DD in Asia/Kolkata) to prevent past expired orders from showing
    const todayStr = getISTDates().todayStr;

    // Clean up expired unassigned requests from past days
    await Booking.updateMany(
      {
        providerId: { $in: [null, undefined] },
        status: { $in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
        bookingDate: { $lt: todayStr },
      },
      {
        $set: {
          status: BookingStatus.CANCELLED,
          cancellationReason: 'Expired: Unassigned before scheduled date',
        },
      }
    );

    const unassignedFilter: any = {
      providerId: { $in: [null, undefined] },
      status: { $in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
      serviceMode: 'HOME_VISIT',
      bookingDate: { $gte: todayStr }, // Only current and future bookings!
    };

    if (labCatId) {
      unassignedFilter.serviceCategoryId = { $ne: labCatId };
    }

    if (providerCategory || servicesOffered.length > 0) {
      unassignedFilter.$or = [
        ...(providerCategory ? [{ serviceCategoryId: providerCategory }] : []),
        ...(servicesOffered.length > 0 ? [{ serviceId: { $in: servicesOffered } }] : []),
      ];
    }

    // Authoritative Provider Cash Settlement Overdue Restriction Check
    const provRestriction = await isProviderRestrictedAuthoritative(userId);
    const isRestricted = provRestriction.isRestricted;

    // Existing / accepted bookings are ALWAYS retained regardless of availability or restriction
    const orConditions: any[] = [
      { providerId: userId },
      { assignedProviderId: userId },
      {
        providerResponses: {
          $elemMatch: {
            providerId: userId,
            status: { $in: ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] },
          },
        },
      },
    ];

    // New unassigned / broadcast requests are ONLY shown when provider is Ready to Work (isAvailable: true) AND NOT restricted
    if (isAvailable && !isRestricted) {
      orConditions.push({ 'providerResponses.providerId': userId });
      orConditions.push(unassignedFilter);
    }

    const bookings = await Booking.find({
      $or: orConditions,
    })
      .populate('customerId', 'fullName phone email')
      .populate('serviceCategoryId')
      .populate('serviceId')
      .sort({ createdAt: -1 });

    // Exclude cancelled bookings and any requests that this provider has declined/rejected
    const activeBookings = bookings.filter((b: any) => {
      if (b.status === BookingStatus.CANCELLED) {
        return false;
      }
      const myResp = b.providerResponses?.find(
        (r: any) => r.providerId?.toString() === userId.toString()
      );
      if (myResp && (myResp.status === 'REJECTED' || myResp.status === 'CANCELLED')) {
        return false;
      }
      if (b.status === 'REJECTED' && b.providerId?.toString() !== userId.toString()) {
        return false;
      }
      return true;
    });

    const bookingIds = activeBookings.map((b: any) => b._id);
    const settlements = await Settlement.find({ bookingId: { $in: bookingIds } }).lean();
    const settlementMap = new Map<string, any>();
    settlements.forEach((s) => settlementMap.set(s.bookingId.toString(), s));

    const payments = await Payment.find({ bookingId: { $in: bookingIds } }).lean();
    const paymentMap = new Map<string, any>();
    payments.forEach((p: any) => paymentMap.set(p.bookingId.toString(), p));

    const enrichedBookings = activeBookings.map((bDoc: any) => {
      const b = bDoc.toObject ? bDoc.toObject() : { ...bDoc };
      const s = settlementMap.get(b._id.toString());
      const p = paymentMap.get(b._id.toString());

      const grossAmount = b.pricing?.totalAmount || 0;
      const categorySource = b.serviceCategoryId || b.serviceCategory || b.serviceMode;
      const commCalc = calculateCommission(categorySource, grossAmount);

      const platformFee = s ? (s.platformFee ?? s.platformCommission ?? commCalc.platformCommission) : commCalc.platformCommission;
      const netEarning = s ? (s.netEarning ?? s.providerAmount ?? commCalc.providerAmount) : (grossAmount - platformFee);

      const isCash = s
        ? (s.paymentMethod === 'CASH' || s.paymentMethod === 'CASH_OFFLINE' || (s.platformSettlementStatus && s.platformSettlementStatus !== 'NOT_APPLICABLE'))
        : (p?.paymentMethod === 'CASH' || p?.paymentMethod === 'CASH_OFFLINE' || b.paymentMethod === 'CASH');

      b.paymentMethod = s?.paymentMethod || p?.paymentMethod || (isCash ? 'CASH' : 'ONLINE');
      b.netEarning = netEarning;
      b.providerAmount = netEarning;
      b.platformFee = platformFee;
      b.platformCommission = platformFee;
      b.commissionType = commCalc.commissionType;
      b.commissionRate = commCalc.commissionRate;
      b.commissionFixedAmount = commCalc.commissionFixedAmount;
      b.categoryName = commCalc.categoryName;
      b.platformPayableAmount = s?.platformPayableAmount ?? (isCash ? platformFee : 0);
      b.platformSettlementStatus = s?.platformSettlementStatus ?? (isCash ? 'DUE' : 'NOT_APPLICABLE');
      return b;
    });

    return res.json({
      success: true,
      isAvailable,
      availabilityStatus,
      isRestricted,
      restrictionReason: isRestricted ? RESTRICTION_REASON : null,
      count: enrichedBookings.length,
      bookings: enrichedBookings,
    });
  } catch (error) {
    next(error);
  }
};

export const getClinicBookings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const bookings = await Booking.find({ clinicId: userId })
      .populate('customerId', 'fullName phone email')
      .populate('serviceCategoryId')
      .populate('serviceId')
      .sort({ createdAt: -1 });

    return res.json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    next(error);
  }
};

export const getLabBookings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const labCatDoc = await ServiceCategory.findOne({ slug: { $in: ['lab-test', 'lab-tests'] } }).lean();

    const labFilter: any = {
      $or: [
        { labId: userId },
        { 'providerResponses.providerId': userId },
      ],
    };

    // Include unassigned lab test requests
    if (labCatDoc) {
      labFilter.$or.push({
        labId: { $in: [null, undefined] },
        serviceCategoryId: labCatDoc._id,
        status: { $in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
        serviceMode: 'HOME_VISIT',
      });
    }

    const bookings = await Booking.find(labFilter)
      .populate('customerId', 'fullName phone email')
      .populate('serviceCategoryId')
      .populate('serviceId')
      .sort({ createdAt: -1 });

    return res.json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    next(error);
  }
};

// Get Single Booking Details
export const getBookingById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id)
      .populate('customerId', 'fullName phone email')
      .populate('serviceCategoryId')
      .populate('serviceId')
      .populate('providerId', 'fullName photo qualification experienceYears verificationStatus')
      .populate('clinicId')
      .populate('labId');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const customerIdStr = ((booking.customerId as any)?._id || booking.customerId)?.toString();
    const isCustomer = customerIdStr === userId;
    const isProvider =
      (booking.providerId && (booking.providerId as any)._id?.toString() === userId) ||
      (booking.providerResponses && booking.providerResponses.some((r: any) => r.providerId.toString() === userId));
    const isClinic = booking.clinicId && (booking.clinicId as any)._id?.toString() === userId;
    const isLab = booking.labId && (booking.labId as any)._id?.toString() === userId;
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isClinic && !isLab && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Ensure OTP exists for this booking so customer always has a valid start OTP
    if (!booking.serviceOtp) {
      const generatedOtp = Math.floor(1000 + Math.random() * 9000).toString();
      booking.serviceOtp = generatedOtp;
      booking.serviceOtpHash = generatedOtp;
      await Booking.findByIdAndUpdate(booking._id, { serviceOtp: generatedOtp, serviceOtpHash: generatedOtp });
    }

    // Do NOT expose OTP to provider/clinic/lab; only to customer/admin
    const bookingObj = booking.toObject();
    if (!isCustomer && !isAdmin) {
      delete (bookingObj as any).serviceOtp;
      delete (bookingObj as any).serviceOtpHash;
    }

    // Attach provider profile with resolved photo and clean public details
    let resolvedProvProf: any = null;
    if (booking.providerId) {
      const provUserId = (booking.providerId as any)._id || booking.providerId;
      const provProf = await ProviderProfile.findOne({ userId: provUserId })
        .select('-selfieDocId -aadhaarDocId -panDocId -degreeDocId -studentIdDocId -experienceCertDocId -labCertDocId -aadhaarNumber -panNumber')
        .populate('category', 'name slug')
        .populate('servicesOffered')
        .lean();
      if (provProf) {
        provProf.photo = resolveProviderPhotoUrl(provProf) || undefined;
        delete (provProf as any).profilePhotoDocId;
        resolvedProvProf = provProf;
        (bookingObj as any).providerProfile = provProf;
        (bookingObj as any).providerPhotoSnapshot = booking.providerPhotoSnapshot || provProf.photo;
        if ((bookingObj as any).providerId && typeof (bookingObj as any).providerId === 'object') {
          (bookingObj as any).providerId.photo = booking.providerPhotoSnapshot || provProf.photo || (bookingObj as any).providerId.photo || undefined;
          (bookingObj as any).providerId.qualification = provProf.qualification || (bookingObj as any).providerId.qualification;
          (bookingObj as any).providerId.experienceYears = provProf.experienceYears ?? (bookingObj as any).providerId.experienceYears;
          (bookingObj as any).providerId.rating = provProf.rating ?? 4.9;
          (bookingObj as any).providerId.reviewCount = provProf.reviewCount ?? 0;
          (bookingObj as any).providerId.fullName = sanitizeProviderName(provProf.fullName || (bookingObj as any).providerId.fullName);
        }
      }
    }

    // Build authoritative assignedProfessional snapshot ("Who Is Coming" — exact visiting specialist)
    if (!(bookingObj as any).assignedProfessional) {
      if (booking.assignedEmployeeDetails && booking.assignedEmployeeDetails.name) {
        (bookingObj as any).assignedProfessional = {
          source: 'LAB_EMPLOYEE',
          professionalId: booking.assignedEmployeeId?.toString() || '',
          fullName: booking.assignedEmployeeDetails.name,
          photo: booking.assignedEmployeeDetails.photo || undefined,
          category: 'Phlebotomist',
          qualification: booking.assignedEmployeeDetails.qualification || 'Certified Phlebotomist',
          experienceYears: booking.assignedEmployeeDetails.experienceYears ?? 1,
          specialization: booking.assignedEmployeeDetails.specialization || 'Home Blood Sample Collection',
          phone: booking.assignedEmployeeDetails.phone,
          isVerified: booking.assignedEmployeeDetails.verificationStatus !== 'REJECTED',
          rating: 4.8,
          reviewCount: 0,
          employeeCode: booking.assignedEmployeeDetails.employeeId,
        };
      } else if (resolvedProvProf) {
        const catName = (resolvedProvProf.category as any)?.name || (booking.serviceCategoryId as any)?.name || 'Healthcare Specialist';
        (bookingObj as any).assignedProfessional = {
          source: 'INDIVIDUAL_PROVIDER',
          professionalId: ((booking.providerId as any)?._id || booking.providerId)?.toString() || '',
          fullName: sanitizeProviderName(resolvedProvProf.fullName || (booking.providerId as any)?.fullName),
          photo: booking.providerPhotoSnapshot || resolvedProvProf.photo || undefined,
          category: catName,
          qualification: resolvedProvProf.qualification || 'Certified Healthcare Specialist',
          experienceYears: resolvedProvProf.experienceYears ?? 0,
          specialization: catName,
          isVerified: true,
          rating: resolvedProvProf.rating ?? 4.9,
          reviewCount: resolvedProvProf.reviewCount ?? 0,
        };
      }
    }

    let childSessions: any[] = [];
    if (booking.isRecurringParent) {
      childSessions = await Booking.find({ parentBookingId: booking._id }).sort({ bookingDate: 1 });
    }

    return res.json({ success: true, booking: bookingObj, childSessions });
  } catch (error) {
    next(error);
  }
};

// Active Booking Query for Both Customer and Provider Roles (Active Booking Persistence until PAID / CANCELLED)
export const getCustomerActiveBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const isProvider = userRole === UserRole.PROVIDER;

    let activeFilter: any;
    if (isProvider) {
      activeFilter = {
        $or: [
          { providerId: userId },
          { assignedProviderId: userId },
          { 'providerResponses': { $elemMatch: { providerId: userId, status: 'ACCEPTED' } } },
        ],
        status: {
          $nin: [BookingStatus.CANCELLED, BookingStatus.REJECTED, BookingStatus.NO_PROVIDER_FOUND, BookingStatus.PAID],
        },
        $and: [
          {
            $or: [
              {
                status: {
                  $in: [
                    BookingStatus.ACCEPTED,
                    BookingStatus.IN_PROGRESS,
                    BookingStatus.PAYMENT_PENDING,
                  ],
                },
              },
              {
                status: BookingStatus.COMPLETED,
                paymentStatus: { $ne: 'PAID' },
              },
            ],
          },
        ],
      };
    } else {
      activeFilter = {
        customerId: userId,
        status: {
          $nin: [BookingStatus.CANCELLED, BookingStatus.REJECTED, BookingStatus.NO_PROVIDER_FOUND, BookingStatus.PAID],
        },
        $and: [
          {
            $or: [
              {
                status: {
                  $in: [
                    BookingStatus.SEARCHING,
                    BookingStatus.REQUESTED,
                    BookingStatus.ACCEPTED,
                    BookingStatus.IN_PROGRESS,
                    BookingStatus.PAYMENT_PENDING,
                  ],
                },
              },
              {
                status: BookingStatus.COMPLETED,
                paymentStatus: { $ne: 'PAID' },
              },
            ],
          },
        ],
      };
    }

    // Find the latest active booking that is in an ongoing, non-terminal state
    const activeBooking = await Booking.findOne(activeFilter)
      .sort({ createdAt: -1 })
      .populate('serviceId')
      .populate('serviceCategoryId')
      .populate('providerId', 'fullName photo phone qualification experienceYears verificationStatus')
      .populate('customerId', 'fullName photo phone email');

    // Query for recently rejected request if not active
    let recentRejected: any = null;
    if (!isProvider && (!activeBooking || !['ACCEPTED', 'IN_PROGRESS'].includes(activeBooking.status))) {
      recentRejected = await Booking.findOne({
        customerId: userId,
        status: BookingStatus.REJECTED,
      })
        .sort({ updatedAt: -1, createdAt: -1 })
        .populate('serviceId')
        .populate('serviceCategoryId')
        .populate('providerId', 'fullName photo phone qualification experienceYears verificationStatus carePulseId')
        .populate('customerId', 'fullName photo phone email carePulseId');
    }

    if (!activeBooking) {
      return res.json({
        success: true,
        hasActive: false,
        booking: null,
        rejectedBooking: recentRejected || null,
      });
    }

    // Dynamic nearby provider count calculation if in SEARCHING / REQUESTED status
    let nearbyProviderCount = activeBooking.nearbyProviderCount || activeBooking.providerResponses?.length || 0;
    if ((!nearbyProviderCount || nearbyProviderCount === 0) && (activeBooking.status === BookingStatus.REQUESTED || activeBooking.status === BookingStatus.SEARCHING)) {
      const verifiedUsers = await User.find({
        role: UserRole.PROVIDER,
        verificationStatus: VerificationStatus.VERIFIED,
        isActive: true,
        isBlocked: { $ne: true },
      }).select('_id');
      const providerUserIds = verifiedUsers.map((u) => u._id);
      const provProfiles = await ProviderProfile.find({
        userId: { $in: providerUserIds },
        homeVisitAvailable: true,
        isAvailable: true,
      });
      const catId = (activeBooking.serviceCategoryId as any)?._id || activeBooking.serviceCategoryId;
      const srvId = (activeBooking.serviceId as any)?._id || activeBooking.serviceId;
      const matching = provProfiles.filter((p) => {
        const catMatch = p.category && (p.category.toString() === catId?.toString() || (p.category as any)?._id?.toString() === catId?.toString());
        const srvMatch = p.servicesOffered && p.servicesOffered.some((s: any) => s.toString() === srvId?.toString() || s?._id?.toString() === srvId?.toString());
        return catMatch || srvMatch;
      });
      nearbyProviderCount = matching.length;
    }

    const isCustomer = userRole === UserRole.CUSTOMER || activeBooking.customerId?.toString() === userId || (activeBooking.customerId as any)?._id?.toString() === userId;
    const isAcceptedOrLater = [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(activeBooking.status as BookingStatus);
    const serviceOtp = (isCustomer && isAcceptedOrLater) || userRole === UserRole.ADMIN ? activeBooking.serviceOtp : undefined;

    let providerContact: any = null;
    let customerContact: any = null;
    let resolvedAssignedProvider: any = activeBooking.providerId;

    if (isAcceptedOrLater) {
      if (activeBooking.providerId) {
        const provId = (activeBooking.providerId as any)._id || activeBooking.providerId;
        const provUser = await User.findById(provId).select('phone carePulseId email');
        const provProf = await ProviderProfile.findOne({ userId: provId });
        const resolvedPhoto = provProf ? resolveProviderPhotoUrl(provProf) : null;

        providerContact = {
          id: provId,
          name: sanitizeProviderName(provProf?.fullName || (activeBooking.providerId as any)?.fullName || 'Healthcare Specialist'),
          phone: provUser?.phone || (activeBooking.providerId as any)?.phone || '',
          photo: resolvedPhoto || (activeBooking.providerId as any)?.photo || null,
          carePulseId: provUser?.carePulseId || activeBooking.providerCarePulseId || 'CP-PRV',
          qualification: provProf?.qualification || '',
          rating: provProf?.rating || 4.9,
          reviewCount: provProf?.reviewCount || 0,
        };

        const ap = activeBooking.providerId;
        const apObj = typeof ap === 'object' && (ap as any).toObject ? (ap as any).toObject() : typeof ap === 'object' ? { ...ap } : { _id: ap };
        if (provProf) {
          apObj.photo = resolvedPhoto || apObj.photo || null;
          apObj.qualification = provProf.qualification || apObj.qualification;
          apObj.experienceYears = provProf.experienceYears ?? apObj.experienceYears;
          apObj.rating = provProf.rating ?? 4.9;
          apObj.reviewCount = provProf.reviewCount ?? 0;
          apObj.fullName = sanitizeProviderName(provProf.fullName || apObj.fullName);
        }
        resolvedAssignedProvider = apObj;
      }

      if (activeBooking.customerId) {
        const custId = (activeBooking.customerId as any)._id || activeBooking.customerId;
        const custUser = await User.findById(custId).select('phone carePulseId email');
        const custProf = await CustomerProfile.findOne({ userId: custId });
        customerContact = {
          id: custId,
          name: custProf?.fullName || activeBooking.customerDetails?.name || 'Customer',
          phone: custUser?.phone || activeBooking.customerDetails?.phone || '',
          photo: null,
          carePulseId: custUser?.carePulseId || activeBooking.customerCarePulseId || 'CP-CUS',
          address: activeBooking.serviceAddress,
        };
      }
    }

    return res.json({
      success: true,
      hasActive: true,
      booking: {
        _id: activeBooking._id,
        bookingNumber: activeBooking.bookingNumber,
        status: activeBooking.status,
        paymentStatus: activeBooking.paymentStatus,
        serviceMode: activeBooking.serviceMode,
        serviceId: activeBooking.serviceId,
        serviceCategoryId: activeBooking.serviceCategoryId,
        serviceAddress: activeBooking.serviceAddress,
        bookingDate: activeBooking.bookingDate,
        timeSlot: activeBooking.timeSlot,
        pricing: activeBooking.pricing,
        nearbyProviderCount,
        assignedProvider: resolvedAssignedProvider,
        providerCarePulseId: activeBooking.providerCarePulseId,
        customerCarePulseId: activeBooking.customerCarePulseId,
        customer: activeBooking.customerId,
        customerDetails: activeBooking.customerDetails,
        providerContact,
        customerContact,
        liveTracking: isAcceptedOrLater ? activeBooking.liveTracking : undefined,
        serviceOtp,
        serviceStartedAt: activeBooking.serviceStartedAt,
        serviceCompletedAt: activeBooking.serviceCompletedAt,
        createdAt: activeBooking.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get Customer's Previously Booked Providers for Rebooking (Relevant category, deduplicated, ordered by latest booking)
export const getPreviouslyBookedProviders = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user!.id;
    let { categoryId, serviceId, latitude, longitude, city, excludeProviderIds, preferredProviderGender, patientType } = req.query;

    const excludedSet = new Set<string>();
    if (excludeProviderIds) {
      if (Array.isArray(excludeProviderIds)) {
        excludeProviderIds.forEach((id: any) => excludedSet.add(id.toString()));
      } else if (typeof excludeProviderIds === 'string') {
        excludeProviderIds.split(',').forEach((id: string) => {
          if (id.trim()) excludedSet.add(id.trim());
        });
      }
    }

    // If serviceId is provided without categoryId, resolve categoryId from Service
    if (serviceId && !categoryId) {
      const srv = await Service.findById(serviceId).lean();
      if (srv) {
        categoryId = srv.categoryId?.toString();
      }
    }

    const pastFilter: any = {
      customerId,
      status: { $in: [BookingStatus.COMPLETED, BookingStatus.PAID] },
      $or: [
        { providerId: { $exists: true, $ne: null } },
        { assignedProviderId: { $exists: true, $ne: null } },
      ],
    };

    if (categoryId) {
      pastFilter.serviceCategoryId = categoryId;
    }

    // Sort by latest completed/created booking first
    const pastBookings = await Booking.find(pastFilter)
      .sort({ createdAt: -1, bookingDate: -1 })
      .populate('providerId', 'fullName photo phone verificationStatus isActive isBlocked carePulseId')
      .populate('assignedProviderId', 'fullName photo phone verificationStatus isActive isBlocked carePulseId')
      .populate('serviceCategoryId', 'name slug')
      .populate('serviceId', 'name basePrice durationMinutes')
      .lean();

    // Deduplicate by provider while keeping the most recent booking first
    const seenProviderIds = new Set<string>();
    const providerList: any[] = [];

    const custLat = latitude ? parseFloat(latitude as string) : undefined;
    const custLng = longitude ? parseFloat(longitude as string) : undefined;
    const custCity = typeof city === 'string' ? city.trim().toLowerCase() : undefined;
    const effectivePrefGender = preferredProviderGender || (patientType === 'MALE' ? 'MALE' : patientType === 'FEMALE' ? 'FEMALE' : undefined);

    for (const b of pastBookings) {
      const provUser = (b.providerId || b.assignedProviderId) as any;
      if (!provUser) continue;
      const provUserId = provUser._id?.toString() || provUser.toString();

      if (!provUserId || seenProviderIds.has(provUserId) || excludedSet.has(provUserId)) continue;
      seenProviderIds.add(provUserId);

      // Verify provider is verified, active and not blocked
      if (
        provUser.isBlocked ||
        !provUser.isActive ||
        provUser.verificationStatus !== VerificationStatus.VERIFIED
      ) {
        continue;
      }

      // Fetch Provider Profile for extra fields (rating, experience, availability, location, gender)
      const pProfile = await ProviderProfile.findOne({ userId: provUserId }).lean();
      if (!pProfile) continue;

      // Exclude providers who are restricted due to overdue platform dues
      if (pProfile.isCashSettlementOverdue) {
        continue;
      }

      // Safe Gender Matching Rule Enforcement for Rebooking Suggestions
      if (effectivePrefGender && typeof effectivePrefGender === 'string') {
        const catSlug = (b.serviceCategoryId as any)?.slug || '';
        const catName = (b.serviceCategoryId as any)?.name || '';
        const genderEligible = isProviderGenderEligible({
          categorySlug: catSlug,
          categoryName: catName,
          preferredProviderGender: effectivePrefGender as any,
          providerGender: pProfile.gender,
        });
        if (!genderEligible.eligible) continue;
      }

      // Distance calculation
      let dist: number | undefined;
      let isNearby = true;
      if (custLat && custLng && pProfile.latitude && pProfile.longitude) {
        dist = Number(calculateHaversineDistance(custLat, custLng, pProfile.latitude, pProfile.longitude).toFixed(1));
        isNearby = dist <= 5.0;
      } else if (pProfile.city && custCity) {
        const cityMatch = pProfile.city.toLowerCase() === custCity;
        dist = cityMatch ? 2.5 : 8.0;
        isNearby = dist <= 5.0;
      } else {
        dist = 2.5;
        isNearby = true;
      }

      providerList.push({
        providerId: provUserId,
        profileId: pProfile._id,
        fullName: sanitizeProviderName(pProfile.fullName || provUser.fullName),
        photo: resolveProviderPhotoUrl(pProfile) || provUser.photo || null,
        gender: pProfile.gender || 'UNDISCLOSED',
        verificationStatus: provUser.verificationStatus,
        isVerified: true,
        qualification: pProfile.qualification || 'Certified Specialist',
        experienceYears: pProfile.experienceYears || 0,
        experienceText: pProfile.experienceYears ? `${pProfile.experienceYears}+ Yrs Exp` : undefined,
        rating: pProfile.rating ?? 5.0,
        reviewCount: pProfile.reviewCount ?? 0,
        bio: pProfile.bio || '',
        chargesPerSession: pProfile.chargesPerSession || 500,
        isAvailable: Boolean(pProfile.isAvailable),
        availabilityStatus: pProfile.availabilityStatus || (pProfile.isAvailable ? 'available' : 'offline'),
        distanceKm: dist,
        distanceText: dist !== undefined ? `${dist} km away` : undefined,
        isNearby,
        category: {
          id: (b.serviceCategoryId as any)?._id || b.serviceCategoryId,
          name: sanitizeCategoryName((b.serviceCategoryId as any)?.name),
        },
        lastService: {
          id: (b.serviceId as any)?._id || b.serviceId,
          name: (b.serviceId as any)?.name,
          basePrice: (b.serviceId as any)?.basePrice,
        },
        lastBookingDate: b.bookingDate,
        lastBookingId: b._id,
      });
    }

    return res.json({
      success: true,
      count: providerList.length,
      providers: providerList,
    });
  } catch (error) {
    next(error);
  }
};

// Live Booking Status Query (For Real-Time Patient Status Dashboard)
export const getLiveBookingStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id)
      .populate('serviceId')
      .populate('serviceCategoryId')
      .populate('providerId', 'fullName photo phone qualification experienceYears verificationStatus');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider =
      (booking.providerId && (booking.providerId as any)._id?.toString() === userId) ||
      (booking.providerResponses && booking.providerResponses.some((r: any) => r.providerId.toString() === userId));
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const responses = booking.providerResponses || [];
    const acceptedCount = responses.filter((r: any) => r.status === 'ACCEPTED').length;
    const rejectedCount = responses.filter((r: any) => r.status === 'REJECTED').length;
    const waitingCount = responses.filter((r: any) => r.status === 'PENDING').length;

    // Real-time nearby provider count calculation
    let nearbyProviderCount = booking.nearbyProviderCount || responses.length;
    if ((!nearbyProviderCount || nearbyProviderCount === 0) && (booking.status === BookingStatus.REQUESTED || booking.status === BookingStatus.SEARCHING)) {
      const verifiedUsers = await User.find({
        role: UserRole.PROVIDER,
        verificationStatus: VerificationStatus.VERIFIED,
        isActive: true,
        isBlocked: { $ne: true },
      }).select('_id');
      const providerUserIds = verifiedUsers.map((u) => u._id);
      const provProfiles = await ProviderProfile.find({
        userId: { $in: providerUserIds },
        homeVisitAvailable: true,
        isAvailable: true,
      });
      const catId = (booking.serviceCategoryId as any)?._id || booking.serviceCategoryId;
      const srvId = (booking.serviceId as any)?._id || booking.serviceId;
      const matching = provProfiles.filter((p) => {
        const catMatch = p.category && (p.category.toString() === catId?.toString() || (p.category as any)?._id?.toString() === catId?.toString());
        const srvMatch = p.servicesOffered && p.servicesOffered.some((s: any) => s.toString() === srvId?.toString() || s?._id?.toString() === srvId?.toString());
        return catMatch || srvMatch;
      });
      nearbyProviderCount = matching.length;
    }

    // OTP is only relevant and revealed once a provider has ACCEPTED the request
    const isAcceptedOrLater = [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(booking.status as BookingStatus);
    const serviceOtp = (isCustomer && isAcceptedOrLater) || isAdmin ? booking.serviceOtp : undefined;

    return res.json({
      success: true,
      booking: {
        _id: booking._id,
        bookingNumber: booking.bookingNumber,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        serviceMode: booking.serviceMode,
        serviceId: booking.serviceId,
        serviceCategoryId: booking.serviceCategoryId,
        patientType: booking.patientType,
        preferredProviderGender: booking.preferredProviderGender,
        serviceAddress: booking.serviceAddress,
        bookingDate: booking.bookingDate,
        timeSlot: booking.timeSlot,
        pricing: booking.pricing,
        nearbyProviderCount,
        acceptedCount,
        rejectedCount,
        waitingCount,
        assignedProvider: booking.providerId,
        assignedEmployeeDetails: booking.assignedEmployeeDetails || null,
        assignedProfessional: booking.assignedProfessional || null,
        serviceOtp,
        serviceStartedAt: booking.serviceStartedAt,
        serviceCompletedAt: booking.serviceCompletedAt,
        paidAt: booking.paidAt,
        createdAt: booking.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Dedicated Action: ACCEPT BOOKING (Atomic Race-Condition Prevention)
export const acceptBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User account not active or disabled' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        isBlocked: true,
        message: `Your provider account has been blocked by an administrator. Reason: ${user.blockedReason || 'Policy violation'}. You cannot accept booking requests.`,
      });
    }

    if (userRole !== UserRole.ADMIN && user.verificationStatus !== VerificationStatus.VERIFIED) {
      return res.status(403).json({ success: false, message: 'Your account must be VERIFIED by Admin before accepting requests.' });
    }

    const targetBooking = await Booking.findById(id).populate('serviceCategoryId');
    if (!targetBooking) {
      return res.status(404).json({ success: false, message: 'Booking request not found.' });
    }

    // Safety Against Race Conditions: Check latest provider availability from database
    if (userRole === UserRole.PROVIDER) {
      // 1. Authoritative Cash Settlement Overdue Check
      const restrictionCheck = await isProviderRestrictedAuthoritative(userId);
      if (restrictionCheck.isRestricted) {
        return res.status(403).json({
          success: false,
          isRestricted: true,
          message: RESTRICTION_REASON,
        });
      }

      const providerProfile = await ProviderProfile.findOne({ userId });
      if (!providerProfile || !providerProfile.isAvailable) {
        return res.status(400).json({
          success: false,
          message: 'You are currently marked as Not Available. Please turn ON "Ready to Work" before accepting requests.',
        });
      }

      // STRICT BACKEND SAME-GENDER ACCEPTANCE ENFORCEMENT
      const catDoc: any = targetBooking.serviceCategoryId;
      const catSlug = catDoc?.slug || '';
      const catName = catDoc?.name || '';
      const genderCheck = isProviderGenderEligible({
        categorySlug: catSlug,
        categoryName: catName,
        preferredProviderGender: targetBooking.preferredProviderGender,
        providerGender: providerProfile.gender,
      });

      if (!genderCheck.eligible) {
        return res.status(403).json({
          success: false,
          message: genderCheck.reason || 'You cannot accept this booking because your profile gender does not match the patient\'s requested provider gender preference.',
        });
      }
    }

    // Generate ONE fixed 4-digit OTP for this booking
    const serviceOtp = Math.floor(1000 + Math.random() * 9000).toString();

    // ATOMIC UPDATE: Ensures only ONE provider can accept
    const booking = await Booking.findOneAndUpdate(
      {
        _id: id,
        status: { $in: [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING] },
        $or: [{ providerId: null }, { providerId: { $exists: false } }, { providerId: userId }, { 'providerResponses.providerId': userId }],
      },
      {
        $set: {
          status: BookingStatus.ACCEPTED,
          providerId: userId,
          assignedProviderId: userId,
          serviceOtp,
          serviceOtpHash: serviceOtp,
        },
      },
      { new: true }
    );

    if (!booking) {
      return res.status(409).json({
        success: false,
        message: 'Request is no longer available or has already been accepted by another provider.',
      });
    }

    if (booking.providerResponses && booking.providerResponses.length > 0) {
      booking.providerResponses.forEach((resp: any) => {
        if (resp.providerId.toString() === userId) {
          resp.status = 'ACCEPTED';
          resp.respondedAt = new Date();
        } else if (resp.status === 'PENDING') {
          resp.status = 'CANCELLED';
        }
      });
    } else {
      booking.providerResponses = [
        {
          providerId: userId as any,
          status: 'ACCEPTED',
          respondedAt: new Date(),
        },
      ];
    }

    if (user?.carePulseId) {
      booking.providerCarePulseId = user.carePulseId;
    }

    // Capture permanent snapshot of provider profile photo & verified identity at the moment of acceptance
    const acceptedProviderProfile = await ProviderProfile.findOne({ userId }).populate('category', 'name');
    if (acceptedProviderProfile) {
      const snapPhoto = resolveProviderPhotoUrl(acceptedProviderProfile);
      if (snapPhoto) {
        booking.providerPhotoSnapshot = snapPhoto;
      }
      const catName = (acceptedProviderProfile.category as any)?.name || 'Healthcare Specialist';
      booking.assignedProfessional = {
        source: 'INDIVIDUAL_PROVIDER',
        professionalId: userId,
        fullName: sanitizeProviderName(acceptedProviderProfile.fullName || (user as any).fullName),
        photo: snapPhoto || undefined,
        category: catName,
        qualification: acceptedProviderProfile.qualification || 'Certified Specialist',
        experienceYears: acceptedProviderProfile.experienceYears || 0,
        specialization: catName,
        isVerified: true,
        rating: acceptedProviderProfile.rating ?? 4.9,
        reviewCount: acceptedProviderProfile.reviewCount ?? 0,
        assignedAt: new Date(),
      };
    }

    booking.liveTracking = {
      isSharingActive: true,
      lastActiveAt: new Date(),
    };

    booking.statusHistory.push({
      status: BookingStatus.ACCEPTED,
      changedBy: userId as any,
      timestamp: new Date(),
      notes: `Accepted by provider (${(user as any).fullName || user.email})`,
    });

    await booking.save();
    await booking.populate(['customerId', 'serviceCategoryId', 'serviceId']);

    // Real-time socket event emission for instant connected state
    try {
      await emitBookingAccepted(booking, user, acceptedProviderProfile);

      // Notify other dispatched providers that this request has been claimed
      if (booking.providerResponses && booking.providerResponses.length > 0) {
        const otherProviderIds = booking.providerResponses
          .map((r: any) => r.providerId?.toString())
          .filter((id: string) => id && id !== userId.toString());
        if (otherProviderIds.length > 0) {
          emitBookingClaimed(otherProviderIds, {
            bookingId: booking._id.toString(),
            acceptedByProviderId: userId.toString(),
          });
        }
      }
    } catch (e) {
      console.warn('Socket emit on accept/claim booking failed:', e);
    }

    await createNotification(
      booking.customerId,
      'Provider Accepted Your Request!',
      `A verified specialist has accepted your request #${booking.bookingNumber}. OTP: ${serviceOtp}`,
      'BOOKING_ACCEPTED',
      booking._id.toString()
    );

    return res.json({ success: true, message: 'Request accepted successfully', booking });
  } catch (error) {
    next(error);
  }
};

// Dedicated Action: REJECT BOOKING
export const rejectBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const rejectionReason = req.body.rejectionReason || req.body.reason;
    const userId = req.user!.id;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking request record not found' });
    }

    let updated = false;
    if (booking.providerResponses && booking.providerResponses.length > 0) {
      booking.providerResponses.forEach((resp: any) => {
        if (resp.providerId.toString() === userId) {
          resp.status = 'REJECTED';
          resp.respondedAt = new Date();
          resp.rejectionReason = rejectionReason || 'Provider declined request';
          updated = true;
        }
      });
    }

    if (!updated) {
      if (!booking.providerResponses) {
        booking.providerResponses = [];
      }
      booking.providerResponses.push({
        providerId: userId as any,
        status: 'REJECTED',
        respondedAt: new Date(),
        rejectionReason: rejectionReason || 'Provider declined request',
      });
      updated = true;
    }

    booking.rejectedAt = new Date();
    booking.rejectedBy = userId as any;
    booking.rejectionReason = rejectionReason || 'Provider declined request';

    const isDirectRequest = Boolean(
      (booking.providerId && booking.providerId.toString() === userId) ||
      (booking.assignedProviderId && booking.assignedProviderId.toString() === userId)
    );

    // Check if ALL providers rejected
    const responses = booking.providerResponses || [];
    const allRejected =
      responses.length > 0 &&
      responses.every((r: any) => r.status === 'REJECTED' || r.status === 'CANCELLED');

    if (isDirectRequest || allRejected || booking.nearbyProviderCount === 1) {
      booking.status = BookingStatus.REJECTED;
      booking.statusHistory.push({
        status: BookingStatus.REJECTED,
        changedBy: userId as any,
        timestamp: new Date(),
        notes: rejectionReason || 'Provider rejected booking request',
      });
    } else {
      // In multi-provider broadcast, unassign this provider so others can respond
      if (booking.providerId?.toString() === userId || booking.assignedProviderId?.toString() === userId) {
        booking.providerId = undefined;
        booking.assignedProviderId = undefined;
        booking.status = BookingStatus.REQUESTED;
      }
    }

    await booking.save();

    // Broadcast rejection event to socket room if initialized
    try {
      const io = (await import('../services/socketService')).getSocketIO();
      if (io) {
        io.to(`booking:${id}`).emit('booking:rejected', {
          bookingId: id,
          status: BookingStatus.REJECTED,
          rejectedBy: userId,
          reason: rejectionReason || 'Provider declined request',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (_) {}

    // Send customer notification
    try {
      const provProfile = await ProviderProfile.findOne({ userId });
      const provName = provProfile?.fullName || 'Healthcare Specialist';
      await createNotification(
        booking.customerId.toString(),
        'Booking Request Declined',
        `${provName} has declined your booking request. You can find another available provider or choose from previously booked providers.`,
        'BOOKING_REJECTED',
        booking._id.toString()
      );
    } catch (_) {}

    return res.json({ success: true, message: 'Request rejected', booking });
  } catch (error) {
    next(error);
  }
};

// Dedicated Action: START SERVICE (OTP Verification Required)
export const startBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { otp } = req.body;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isAssigned =
      userRole === UserRole.ADMIN ||
      (booking.providerId && booking.providerId.toString() === userId) ||
      (booking.assignedProviderId && booking.assignedProviderId.toString() === userId);

    if (!isAssigned) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.status !== BookingStatus.ACCEPTED) {
      return res.status(400).json({
        success: false,
        message: `Cannot start service. Current status is '${booking.status}'. Required status: ACCEPTED.`,
      });
    }

    // Verify 4-digit OTP
    const cleanOtp = String(otp || '').trim();
    if (!cleanOtp || (booking.serviceOtp && cleanOtp !== booking.serviceOtp)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP. Please enter the OTP shown to the patient.',
      });
    }

    booking.status = BookingStatus.IN_PROGRESS;
    booking.serviceStartedAt = new Date();
    if (booking.liveTracking) {
      booking.liveTracking.isSharingActive = true;
      booking.liveTracking.lastActiveAt = new Date();
    }
    booking.statusHistory.push({
      status: BookingStatus.IN_PROGRESS,
      changedBy: userId as any,
      timestamp: new Date(),
      notes: 'Service session started after OTP verification',
    });

    await booking.save();

    try {
      emitBookingStarted(booking._id.toString());
    } catch (e) {
      console.warn('Socket emit on start booking failed:', e);
    }

    await createNotification(
      booking.customerId,
      'Service In Progress',
      `Your healthcare service session #${booking.bookingNumber} is now IN PROGRESS.`,
      'BOOKING_STARTED',
      booking._id.toString()
    );

    return res.json({ success: true, message: 'Service started successfully', booking });
  } catch (error) {
    next(error);
  }
};

// Dedicated Action: COMPLETE SERVICE (Enforces Status Progression & Enables Payment)
export const completeBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isAssigned =
      userRole === UserRole.ADMIN ||
      (booking.providerId && booking.providerId.toString() === userId) ||
      (booking.assignedProviderId && booking.assignedProviderId.toString() === userId);

    if (!isAssigned) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.status !== BookingStatus.IN_PROGRESS) {
      return res.status(400).json({
        success: false,
        message: `Cannot complete service before starting it. Current status is '${booking.status}'. Required status: IN_PROGRESS.`,
      });
    }

    // Stop live tracking sharing and clear ephemeral locations
    if (booking.liveTracking) {
      booking.liveTracking.isSharingActive = false;
      booking.liveTracking.providerLocation = undefined;
      booking.liveTracking.customerLocation = undefined;
    }

    try {
      emitBookingCompleted(booking._id.toString());
    } catch (e) {
      console.warn('Socket emit on complete booking failed:', e);
    }

    if (booking.paymentStatus === 'PAID') {
      booking.status = BookingStatus.COMPLETED;
      booking.serviceCompletedAt = new Date();
      booking.statusHistory.push({
        status: BookingStatus.COMPLETED,
        changedBy: userId as any,
        timestamp: new Date(),
        notes: 'Service work completed by provider. Booking marked COMPLETED as payment was already fulfilled.',
      });

      await booking.save();
      await createEarningLedgerRecord(booking._id.toString());

      await createNotification(
        booking.customerId,
        'Service Completed',
        `Your healthcare service session #${booking.bookingNumber} was completed successfully. Thank you!`,
        'BOOKING_COMPLETED',
        booking._id.toString()
      );

      return res.json({ success: true, message: 'Service marked as completed.', booking });
    } else {
      booking.status = BookingStatus.PAYMENT_PENDING;
      booking.paymentStatus = 'PENDING';
      booking.serviceCompletedAt = new Date();
      booking.statusHistory.push({
        status: BookingStatus.PAYMENT_PENDING,
        changedBy: userId as any,
        timestamp: new Date(),
        notes: 'Service work completed by provider. Post-service payment is now due.',
      });

      await booking.save();

      await createNotification(
        booking.customerId,
        'Service Completed - Payment Due',
        `Your healthcare service session #${booking.bookingNumber} was completed. Total Due: ₹${booking.pricing.totalAmount}. Please complete payment now.`,
        'BOOKING_COMPLETED',
        booking._id.toString()
      );

      return res.json({ success: true, message: 'Service marked as completed. Payment is now due.', booking });
    }
  } catch (error) {
    next(error);
  }
};

// Generic Update Booking Status
export const updateBookingStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isAuthorized =
      userRole === UserRole.ADMIN ||
      booking.customerId.toString() === userId ||
      (booking.providerId && booking.providerId.toString() === userId) ||
      (booking.clinicId && booking.clinicId.toString() === userId) ||
      (booking.labId && booking.labId.toString() === userId) ||
      booking.createdById.toString() === userId;

    if (!isAuthorized) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const currentStatus = booking.status;
    const allowedNextStatuses = ALLOWED_TRANSITIONS[currentStatus] || [];

    if (userRole !== UserRole.ADMIN && !allowedNextStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from '${currentStatus}' to '${status}'.`,
      });
    }

    booking.status = status;
    booking.statusHistory.push({
      status,
      changedBy: userId as any,
      timestamp: new Date(),
      notes: notes || `Status updated to ${status}`,
    });

    await booking.save();
    return res.json({ success: true, message: `Booking status updated to ${status}`, booking });
  } catch (error) {
    next(error);
  }
};

// Provider marks arrival at patient's registered location (locks normal patient self-cancellation while keeping complaints open)
export const markProviderArrived = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isAssigned =
      userRole === UserRole.ADMIN ||
      (booking.providerId && booking.providerId.toString() === userId) ||
      (booking.assignedProviderId && booking.assignedProviderId.toString() === userId) ||
      (booking.clinicId && booking.clinicId.toString() === userId) ||
      (booking.labId && booking.labId.toString() === userId);

    if (!isAssigned) {
      return res.status(403).json({ success: false, message: 'Access denied. You are not assigned to this booking.' });
    }

    if (booking.status !== BookingStatus.ACCEPTED) {
      return res.status(400).json({
        success: false,
        message: `Provider arrival can only be marked when booking is ACCEPTED (current: ${booking.status}).`,
      });
    }

    if (!booking.providerArrivedAt) {
      booking.providerArrivedAt = new Date();
      booking.statusHistory.push({
        status: booking.status,
        changedBy: userId as any,
        timestamp: booking.providerArrivedAt,
        notes: 'Healthcare provider marked arrived at patient location.',
      });
      await booking.save();

      await createNotification(
        booking.customerId,
        'Healthcare Provider Arrived',
        `Your healthcare provider has arrived at your location for booking #${booking.bookingNumber}. Please verify identity and share the Start Service OTP when ready.`,
        'PROVIDER_ARRIVED',
        booking._id.toString()
      );
    }

    return res.json({
      success: true,
      message: 'Provider arrival recorded.',
      providerArrivedAt: booking.providerArrivedAt,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

// Cancel Booking (Supports Customer cancellation for REQUESTED, SEARCHING, PENDING, ACCEPTED prior to provider arrival; Blocks arrived / IN_PROGRESS)
export const cancelBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const reasonText = (req.body.cancellationReason || req.body.reason || 'User requested cancellation').trim();
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = Boolean(booking.providerId && booking.providerId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied. You can only cancel your own booking.' });
    }

    // Customer Cancellation Policy:
    // Allowed: REQUESTED, SEARCHING, PENDING (₹0 free), ACCEPTED (before provider arrives)
    // NOT Allowed normally: Once provider has arrived at patient's location, OR IN_PROGRESS, OR COMPLETED/PAID
    // (Patient always keeps the right to raise a complaint / non-arrival dispute & refund request!)
    if (isCustomer && !isAdmin) {
      if (booking.status === BookingStatus.ACCEPTED && booking.providerArrivedAt) {
        return res.status(400).json({
          success: false,
          code: 'PROVIDER_ARRIVED_USE_DISPUTE',
          canRaiseComplaint: true,
          message:
            'Normal cancellation is disabled because your healthcare provider has already arrived at your location. If the provider has not arrived or there is an issue, please raise a complaint and request a refund via Help & Support.',
        });
      }

      const allowedCustomerStatuses = [
        BookingStatus.REQUESTED,
        BookingStatus.SEARCHING,
        BookingStatus.PENDING,
        BookingStatus.ACCEPTED,
      ];

      if (!allowedCustomerStatuses.includes(booking.status as BookingStatus)) {
        if (booking.status === BookingStatus.IN_PROGRESS) {
          return res.status(400).json({
            success: false,
            code: 'SERVICE_IN_PROGRESS_USE_DISPUTE',
            canRaiseComplaint: true,
            message: 'Cannot cancel an appointment once the service session has started (OTP verified). You may still raise a complaint or contact Help & Support.',
          });
        }
        if ([BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.PAID].includes(booking.status as BookingStatus)) {
          return res.status(400).json({
            success: false,
            message: 'Cannot cancel an appointment after the service has been completed.',
          });
        }
        if (booking.status === BookingStatus.CANCELLED) {
          return res.status(400).json({
            success: false,
            message: 'This appointment has already been cancelled.',
          });
        }
        return res.status(400).json({
          success: false,
          message: `Cancellation is not permitted for current status '${booking.status}'.`,
        });
      }
    } else {
      // Admin or Provider cancelling
      if (booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.PAID) {
        return res.status(400).json({ success: false, message: 'Cannot cancel a completed or paid booking.' });
      }
    }

    const previousStatus = booking.status;
    const now = new Date();

    // Atomic update prevents race conditions with concurrent provider acceptance or service start
    const allowedStatuses = isCustomer && !isAdmin
      ? [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING, BookingStatus.ACCEPTED]
      : [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING, BookingStatus.ACCEPTED];

    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: id,
        status: { $in: allowedStatuses },
      },
      {
        $set: {
          status: BookingStatus.CANCELLED,
          cancellationReason: reasonText,
          cancelledAt: now,
          cancelledBy: userId as any,
          cancelledByRole: isCustomer ? 'CUSTOMER' : userRole === UserRole.ADMIN ? 'ADMIN' : 'PROVIDER',
          'liveTracking.isSharingActive': false,
        },
        $push: {
          statusHistory: {
            status: BookingStatus.CANCELLED,
            changedBy: userId as any,
            timestamp: now,
            notes: `Cancelled by ${isCustomer ? 'Customer' : userRole} from ${previousStatus}. Reason: ${reasonText}`,
          },
        },
      },
      { new: true }
    );

    if (!updatedBooking) {
      const refreshed = await Booking.findById(id);
      if (refreshed?.status === BookingStatus.IN_PROGRESS) {
        return res.status(400).json({
          success: false,
          message: 'Cannot cancel an appointment once the service session has started (OTP verified). Please contact support for assistance.',
        });
      }
      if ([BookingStatus.COMPLETED, BookingStatus.PAYMENT_PENDING, BookingStatus.PAID].includes(refreshed?.status as any)) {
        return res.status(400).json({
          success: false,
          message: 'Cannot cancel an appointment after the service has been completed.',
        });
      }
      if (refreshed?.status === BookingStatus.CANCELLED) {
        return res.status(400).json({
          success: false,
          message: 'This appointment has already been cancelled.',
        });
      }
      return res.status(400).json({
        success: false,
        message: `Cancellation is not permitted for current status '${refreshed?.status}'.`,
      });
    }

    // Cancel all provider responses on this booking
    if (updatedBooking.providerResponses && updatedBooking.providerResponses.length > 0) {
      updatedBooking.providerResponses.forEach((resp: any) => {
        if (resp.status === 'ACCEPTED' || resp.status === 'PENDING') {
          resp.status = 'CANCELLED';
        }
      });
      await updatedBooking.save();
    }

    try {
      const dispatchedProviderIds = (updatedBooking.providerResponses || [])
        .map((r: any) => r.providerId?.toString())
        .filter(Boolean);
      if (updatedBooking.providerId) {
        dispatchedProviderIds.push(updatedBooking.providerId.toString());
      }
      emitBookingCancelled(updatedBooking._id.toString(), reasonText, dispatchedProviderIds);
    } catch (e) {
      console.warn('Socket emit on cancel booking failed:', e);
    }

    // If an assigned provider existed and customer cancelled, notify the provider immediately
    if (updatedBooking.providerId && isCustomer) {
      await createNotification(
        updatedBooking.providerId,
        'Appointment Cancelled by Customer',
        `Customer has cancelled appointment #${updatedBooking.bookingNumber}. Reason: ${reasonText}`,
        'BOOKING_CANCELLED',
        updatedBooking._id.toString()
      );
    }

    // If cancelled by provider or admin, notify the customer
    if (!isCustomer) {
      await createNotification(
        updatedBooking.customerId,
        'Appointment Cancelled',
        `Your appointment #${updatedBooking.bookingNumber} was cancelled by ${userRole === UserRole.ADMIN ? 'support' : 'the healthcare specialist'}. Reason: ${reasonText}`,
        'BOOKING_CANCELLED',
        updatedBooking._id.toString()
      );
    }

    return res.json({
      success: true,
      message: 'Appointment cancelled successfully.',
      booking: updatedBooking,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reschedule an individual appointment session safely
 */
export const rescheduleBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { bookingDate: newDate, timeSlot: newSlot, reason } = req.body;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = Boolean(booking.providerId && booking.providerId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied. You can only reschedule your own appointment.' });
    }

    const reschedulableStatuses = [
      BookingStatus.REQUESTED,
      BookingStatus.SEARCHING,
      BookingStatus.PENDING,
      BookingStatus.ACCEPTED,
    ];

    if (!reschedulableStatuses.includes(booking.status as BookingStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot reschedule appointment with status '${booking.status}'. Rescheduling is only permitted before service session starts.`,
      });
    }

    // Check slot conflict on new slot
    if (booking.providerId || booking.clinicId || booking.labId) {
      const conflict = await checkSlotConflict(
        { providerId: booking.providerId, clinicId: booking.clinicId, labId: booking.labId },
        newDate,
        newSlot.startTime,
        booking._id.toString()
      );
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: 'The requested time slot conflicts with an existing booking. Please select another slot.',
        });
      }
    }

    const oldDate = booking.bookingDate;
    const oldSlot = booking.timeSlot;

    booking.rescheduledFrom = {
      bookingDate: oldDate,
      timeSlot: oldSlot,
      rescheduledAt: new Date(),
      reason: reason || 'Customer requested rescheduling',
    };
    booking.bookingDate = newDate;
    booking.timeSlot = newSlot;

    booking.statusHistory.push({
      status: booking.status,
      changedBy: userId as any,
      timestamp: new Date(),
      notes: `Appointment rescheduled from ${oldDate} (${oldSlot.startTime}-${oldSlot.endTime}) to ${newDate} (${newSlot.startTime}-${newSlot.endTime}). Reason: ${reason || 'Schedule update'}`,
    });

    await booking.save();

    // Notify other party
    const targetNotifyUser = isCustomer ? booking.providerId : booking.customerId;
    if (targetNotifyUser) {
      await createNotification(
        targetNotifyUser,
        'Appointment Rescheduled',
        `Booking #${booking.bookingNumber} has been rescheduled to ${newDate} at ${newSlot.startTime}.`,
        'BOOKING_UPDATED',
        booking._id.toString()
      );
    }

    return res.json({
      success: true,
      message: 'Appointment rescheduled successfully.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get Authoritative Server-Side Pricing Quote & Schedule
 */
export const getPricingQuote = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const {
      serviceId,
      serviceCategoryId,
      plan: planInput = 'SINGLE',
      startDate = new Date().toISOString().slice(0, 10),
      durationWeeks,
      daysOfWeek,
      frequency,
      scheduledVisitsCount: visitsInput,
      couponCode,
    } = { ...req.query, ...req.body };

    let categoryIdentifier = serviceCategoryId || '';
    let basePrice = 450;
    let targetServiceDoc: any = null;

    if (serviceId) {
      targetServiceDoc = await Service.findById(serviceId).populate('categoryId');
      if (targetServiceDoc) {
        basePrice = targetServiceDoc.basePrice;
        categoryIdentifier = (targetServiceDoc.categoryId as any)?.slug || (targetServiceDoc.categoryId as any)?.name || categoryIdentifier;
      }
    } else if (serviceCategoryId) {
      const cat = await ServiceCategory.findById(serviceCategoryId);
      if (cat) {
        categoryIdentifier = cat.slug || cat.name;
        if (cat.slug.includes('physio')) basePrice = 450;
        else if (cat.slug.includes('occupat')) basePrice = 550;
        else if (cat.slug.includes('elder')) basePrice = 1100;
        else if (cat.slug.includes('lab')) basePrice = 1000;
      }
    }

    const resolvedPlan = resolveBookingPlan(planInput);

    let finalDates: string[] = [];
    if (Array.isArray(req.body?.scheduledDates) && req.body.scheduledDates.length > 0) {
      finalDates = req.body.scheduledDates;
    } else {
      const gen = generatePlanSchedule({
        startDate: String(startDate),
        plan: resolvedPlan,
        durationWeeks: Number(durationWeeks) || (resolvedPlan === 'WEEKLY' ? 1 : 4),
        daysOfWeek,
        frequency,
      });
      finalDates = gen.scheduledDates;
    }

    const count = visitsInput ? Number(visitsInput) : finalDates.length;

    let categoryConfig: any = undefined;
    if (targetServiceDoc?.categoryId) {
      const catCfgDoc = await CategoryPricingConfig.findOne({ categoryId: (targetServiceDoc.categoryId as any)._id || targetServiceDoc.categoryId });
      if (catCfgDoc) categoryConfig = catCfgDoc.toObject();
    }

    const quote = calculatePlanPricing({
      category: categoryIdentifier,
      basePrice,
      plan: resolvedPlan,
      scheduledVisitsCount: count,
      serviceConfig: targetServiceDoc ? targetServiceDoc.toObject() : undefined,
      categoryConfig,
    });

    // Check optional coupon
    let couponImpact = null;
    if (couponCode) {
      const cCode = String(couponCode).trim().toUpperCase();
      const couponDoc = await Coupon.findOne({ code: cCode, isActive: true });
      if (couponDoc) {
        const isNotExpired = !couponDoc.expiryDate || new Date() <= new Date(couponDoc.expiryDate);
        const isStarted = !couponDoc.startDate || new Date() >= new Date(couponDoc.startDate);
        const hasUsageLeft = !couponDoc.usageLimit || couponDoc.usedCount < couponDoc.usageLimit;
        const meetsMinAmount = !couponDoc.minBookingAmount || (quote.totalPlanPrice >= couponDoc.minBookingAmount);
        const planAllowed = !couponDoc.applicablePlans || couponDoc.applicablePlans.length === 0 || couponDoc.applicablePlans.includes(resolvedPlan as any);

        if (isNotExpired && isStarted && hasUsageLeft && meetsMinAmount && planAllowed) {
          couponImpact = applyCouponToFinancials({
            customerPrice: quote.totalPlanPrice,
            platformCommission: quote.totalPlatformCommission,
            providerPayout: quote.totalProviderEarnings,
            coupon: couponDoc,
          });
        }
      }
    }

    return res.json({
      success: true,
      quote: {
        ...quote,
        scheduledDates: finalDates,
        startDate: finalDates[0] || startDate,
        endDate: finalDates[finalDates.length - 1] || startDate,
        couponImpact,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Helper: Calculate IST Date Boundaries
const getISTDates = () => {
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  
  // Yesterday
  const y = new Date(now.getTime() - 86400000);
  const yesterdayStr = y.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  // Parse today YYYY-MM-DD
  const [year, month, day] = todayStr.split('-').map(Number);

  // IST Date object at 12:00 UTC to prevent date boundary shifts
  const istTodayObj = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const dayOfWeek = istTodayObj.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  // This Week Mon & Sun
  const monObj = new Date(istTodayObj.getTime() - diffToMon * 86400000);
  const thisWeekStartStr = monObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  
  const sunObj = new Date(monObj.getTime() + 6 * 86400000);
  const thisWeekEndStr = sunObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  // Last Week Mon & Sun
  const lastMonObj = new Date(monObj.getTime() - 7 * 86400000);
  const lastSunObj = new Date(sunObj.getTime() - 7 * 86400000);
  const lastWeekStartStr = lastMonObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const lastWeekEndStr = lastSunObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  // This Month Start & End
  const thisMonthStartStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDayOfThisMonth = new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
  const thisMonthEndStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDayOfThisMonth).padStart(2, '0')}`;

  // Last Month Start & End
  const lastMonthYear = month === 1 ? year - 1 : year;
  const lastMonthNum = month === 1 ? 12 : month - 1;
  const lastMonthStartStr = `${lastMonthYear}-${String(lastMonthNum).padStart(2, '0')}-01`;
  const lastDayOfLastMonth = new Date(Date.UTC(lastMonthYear, lastMonthNum, 0, 12, 0, 0)).getUTCDate();
  const lastMonthEndStr = `${lastMonthYear}-${String(lastMonthNum).padStart(2, '0')}-${String(lastDayOfLastMonth).padStart(2, '0')}`;

  // This Year Start & End
  const thisYearStartStr = `${year}-01-01`;
  const thisYearEndStr = `${year}-12-31`;

  return {
    todayStr,
    yesterdayStr,
    thisWeekStartStr,
    thisWeekEndStr,
    lastWeekStartStr,
    lastWeekEndStr,
    thisMonthStartStr,
    thisMonthEndStr,
    lastMonthStartStr,
    lastMonthEndStr,
    thisYearStartStr,
    thisYearEndStr,
    currentYear: year,
  };
};

// Provider Earnings & Booking Analytics Controller
export const getProviderAnalytics = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id; // Authenticated Provider User ID (IDOR Protected!)

    // Query parameters
    const { date, range, fromDate, toDate } = req.query;

    const dates = getISTDates();

    // Query provider's assigned or accepted bookings
    const bookings = await Booking.find({
      $or: [
        { providerId: userId },
        { assignedProviderId: userId },
      ],
    })
      .populate('serviceId', 'name')
      .populate('customerId', 'fullName phone email')
      .sort({ bookingDate: -1, createdAt: -1 })
      .lean();

    const bookingIds = bookings.map((b: any) => b._id);

    // Fetch existing Settlement entries for this provider and their bookings
    const settlements = await Settlement.find({
      $or: [
        { entityUserId: userId },
        { bookingId: { $in: bookingIds } },
      ],
    }).lean();
    const settlementMap = new Map<string, any>();
    settlements.forEach((s) => {
      settlementMap.set(s.bookingId.toString(), s);
    });

    // Fetch existing Payment entries for cash / method verification
    const payments = await Payment.find({ bookingId: { $in: bookingIds } }).lean();
    const paymentMap = new Map<string, any>();
    payments.forEach((p: any) => {
      paymentMap.set(p.bookingId.toString(), p);
    });

    // Plan Breakdown Tracking
    const planBreakdown = {
      SINGLE: { totalBookings: 0, completedVisits: 0, upcomingVisits: 0, totalEarnings: 0, platformCommission: 0 },
      WEEKLY: { totalBookings: 0, completedVisits: 0, upcomingVisits: 0, totalEarnings: 0, platformCommission: 0 },
      MONTHLY: { totalBookings: 0, completedVisits: 0, upcomingVisits: 0, totalEarnings: 0, platformCommission: 0 },
    };

    let totalUpcomingVisits = 0;

    // Helper: Calculate gross, platform fee & net earning for a booking
    const getBookingEarningDetails = (b: any) => {
      const plan = resolveBookingPlan(b.bookingPlan || b.planType || b.pricingRules?.plan || 'SINGLE');
      const perVisitGross = b.pricing?.perVisitPrice || b.pricingRules?.customerPricePerVisit || b.pricing?.totalAmount || 0;
      const grossAmount = perVisitGross;
      const settlement = settlementMap.get(b._id.toString());
      const payment = paymentMap.get(b._id.toString());
      
      const categorySource = b.serviceCategoryId || b.serviceCategory || b.serviceMode;
      const commCalc = calculateCommission(categorySource, grossAmount, plan);

      const platformFee = settlement
        ? (settlement.platformFee ?? settlement.platformCommission ?? commCalc.platformCommission)
        : (b.pricing?.platformCommission !== undefined && b.pricing?.platformCommission > 0 && !b.isRecurringParent
            ? b.pricing.platformCommission
            : commCalc.platformCommission);
      const netEarning = settlement
        ? (settlement.netEarning ?? settlement.providerAmount ?? commCalc.providerAmount)
        : (b.pricing?.providerAmount !== undefined && b.pricing?.providerAmount > 0 && !b.isRecurringParent
            ? b.pricing.providerAmount
            : (grossAmount - platformFee));

      // Earning eligibility check: Must be COMPLETED or PAID, and paymentStatus must be PAID
      const isEligible = (b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID) && 
                         (b.paymentStatus === PaymentStatus.PAID || b.status === BookingStatus.PAID);

      const isUpcoming = [BookingStatus.REQUESTED, BookingStatus.SEARCHING, BookingStatus.PENDING, BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(b.status as any);
      const isCancelled = b.status === BookingStatus.CANCELLED || b.status === BookingStatus.REJECTED || b.status === BookingStatus.NO_SHOW;

      const isCash = settlement
        ? (settlement.paymentMethod === 'CASH' || settlement.paymentMethod === 'CASH_OFFLINE' || (settlement.platformSettlementStatus && settlement.platformSettlementStatus !== 'NOT_APPLICABLE'))
        : (payment?.paymentMethod === 'CASH' || payment?.paymentMethod === 'CASH_OFFLINE' || b.paymentMethod === 'CASH');

      const cashCollected = (isEligible && isCash) ? grossAmount : 0;
      const platformPayable = (isEligible && isCash) ? platformFee : 0;
      const platformStatus = settlement?.platformSettlementStatus || (isEligible && isCash ? 'DUE' : 'NOT_APPLICABLE');

      return {
        grossAmount,
        perVisitGross,
        platformFee,
        platformCommission: platformFee,
        netEarning: isEligible ? netEarning : 0,
        providerAmount: isEligible ? netEarning : 0,
        providerEarningApplicable: netEarning,
        commissionType: commCalc.commissionType,
        commissionRate: commCalc.commissionRate,
        commissionFixedAmount: commCalc.commissionFixedAmount,
        categoryName: commCalc.categoryName,
        plan,
        isEligible,
        isUpcoming,
        isCancelled,
        isCash,
        cashCollected,
        platformPayable,
        platformStatus,
      };
    };

    // Overall KPI Summary
    let totalEarnings = 0; // Lifetime Net Provider Earnings
    let totalGrossEarnings = 0; // Lifetime Gross Booking Value (completed/paid)
    let totalPlatformChargesDeducted = 0; // Lifetime Platform Commission Deducted
    let todayEarnings = 0;
    let todayGrossEarnings = 0;
    let todayPlatformCharges = 0;
    let thisWeekEarnings = 0;
    let thisMonthEarnings = 0;
    let yearlyEarnings = 0;

    let totalBookings = bookings.length;
    let todayBookings = 0;
    let thisWeekBookings = 0;
    let thisMonthBookings = 0;
    let yearlyBookings = 0;

    let completedBookingsCount = 0;
    let cancelledBookingsCount = 0;

    let totalCashCollected = 0;
    let totalPlatformAmountDue = 0;
    let totalPlatformAmountSubmitted = 0;
    let totalPlatformAmountPaid = 0;
    let totalPlatformAmountVerified = 0;
    let cashBookingsCount = 0;

    const normalizeISTDateStr = (val: any): string => {
      if (!val) return '';
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
      }
      const parsed = new Date(val);
      if (Number.isNaN(parsed.getTime())) return '';
      return parsed.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    };

    let todayCompletedBookings = 0;

    bookings.forEach((b: any) => {
      const { grossAmount, netEarning, isEligible, isUpcoming, isCash, cashCollected, platformPayable, platformStatus, plan, platformFee } = getBookingEarningDetails(b);
      const bDate = normalizeISTDateStr(b.bookingDate);

      const isCompleted = b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID;
      const isCancelled = b.status === BookingStatus.CANCELLED || b.status === BookingStatus.REJECTED || b.status === BookingStatus.NO_SHOW;

      // Track by plan
      if (planBreakdown[plan]) {
        planBreakdown[plan].totalBookings++;
        if (isCompleted && isEligible) {
          planBreakdown[plan].completedVisits++;
          planBreakdown[plan].totalEarnings += netEarning;
          planBreakdown[plan].platformCommission += platformFee;
        } else if (isUpcoming) {
          planBreakdown[plan].upcomingVisits++;
        }
      }

      if (isUpcoming) {
        totalUpcomingVisits++;
      }

      if (isCompleted && isEligible) {
        completedBookingsCount++;
        totalEarnings += netEarning;
        totalGrossEarnings += grossAmount;
        totalPlatformChargesDeducted += platformFee;
        if (isCash) {
          cashBookingsCount++;
          totalCashCollected += cashCollected;
          if (platformStatus === 'DUE' || platformStatus === 'OVERDUE') {
            totalPlatformAmountDue += platformPayable;
          } else if (platformStatus === 'SUBMITTED') {
            totalPlatformAmountSubmitted += platformPayable;
            totalPlatformAmountPaid += platformPayable;
          } else if (platformStatus === 'VERIFIED') {
            totalPlatformAmountVerified += platformPayable;
            totalPlatformAmountPaid += platformPayable;
          } else if (platformStatus === 'PAID') {
            totalPlatformAmountPaid += platformPayable;
          }
        }
      }
      if (isCancelled) {
        cancelledBookingsCount++;
      }

      // Today KPI (Asia/Kolkata timezone, excluding cancelled/rejected bookings)
      if (bDate === dates.todayStr) {
        if (!isCancelled) {
          todayBookings++;
        }
        if (isCompleted && isEligible) {
          todayCompletedBookings++;
          todayEarnings += netEarning;
          todayGrossEarnings += grossAmount;
          todayPlatformCharges += platformFee;
        }
      }

      // This Week KPI
      if (bDate >= dates.thisWeekStartStr && bDate <= dates.thisWeekEndStr) {
        if (!isCancelled) thisWeekBookings++;
        if (isEligible) thisWeekEarnings += netEarning;
      }

      // This Month KPI
      if (bDate >= dates.thisMonthStartStr && bDate <= dates.thisMonthEndStr) {
        if (!isCancelled) thisMonthBookings++;
        if (isEligible) thisMonthEarnings += netEarning;
      }

      // This Year KPI
      if (bDate >= dates.thisYearStartStr && bDate <= dates.thisYearEndStr) {
        if (!isCancelled) yearlyBookings++;
        if (isEligible) yearlyEarnings += netEarning;
      }
    });

    // Resolve Requested Range Filter
    let filterStart = dates.todayStr;
    let filterEnd = dates.todayStr;
    let filterLabel = 'Today';

    const rangeType = String(range || '').toLowerCase();

    if (date && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      filterStart = date;
      filterEnd = date;
      filterLabel = date;
    } else if (rangeType === 'today') {
      filterStart = dates.todayStr;
      filterEnd = dates.todayStr;
      filterLabel = 'Today';
    } else if (rangeType === 'yesterday') {
      filterStart = dates.yesterdayStr;
      filterEnd = dates.yesterdayStr;
      filterLabel = 'Yesterday';
    } else if (rangeType === 'this_week') {
      filterStart = dates.thisWeekStartStr;
      filterEnd = dates.thisWeekEndStr;
      filterLabel = 'This Week';
    } else if (rangeType === 'last_week') {
      filterStart = dates.lastWeekStartStr;
      filterEnd = dates.lastWeekEndStr;
      filterLabel = 'Last Week';
    } else if (rangeType === 'this_month') {
      filterStart = dates.thisMonthStartStr;
      filterEnd = dates.thisMonthEndStr;
      filterLabel = 'This Month';
    } else if (rangeType === 'last_month') {
      filterStart = dates.lastMonthStartStr;
      filterEnd = dates.lastMonthEndStr;
      filterLabel = 'Last Month';
    } else if (rangeType === 'this_year' || rangeType === 'yearly') {
      filterStart = dates.thisYearStartStr;
      filterEnd = dates.thisYearEndStr;
      filterLabel = `Year ${dates.currentYear}`;
    } else if (rangeType === 'custom' && fromDate && toDate) {
      filterStart = String(fromDate);
      filterEnd = String(toDate);
      filterLabel = `${fromDate} to ${toDate}`;
    }

    // Filter Bookings for Selected Range (IST normalized)
    const filteredBookings = bookings.filter((b: any) => {
      const bDate = normalizeISTDateStr(b.bookingDate);
      return bDate >= filterStart && bDate <= filterEnd;
    });

    let rangeTotalBookings = filteredBookings.length;
    let rangeCompletedBookings = 0;
    let rangeUpcomingBookings = 0;
    let rangeCancelledBookings = 0;
    let rangeTotalEarnings = 0;
    let rangeTotalGross = 0;
    let rangeTotalPlatformFee = 0;
    let rangeTotalCashCollected = 0;
    let rangePlatformFeeDue = 0;

    const filteredBookingsDetails = filteredBookings.map((b: any) => {
      const {
        grossAmount,
        perVisitGross,
        platformFee,
        netEarning,
        providerEarningApplicable,
        isEligible,
        isUpcoming,
        isCancelled: wasCancelled,
        isCash,
        cashCollected,
        platformPayable,
        platformStatus,
        plan,
      } = getBookingEarningDetails(b);

      const isCompleted = (b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID) && isEligible;
      const isCancelled = b.status === BookingStatus.CANCELLED || b.status === BookingStatus.REJECTED || b.status === BookingStatus.NO_SHOW;
      const outstandingPayment = (b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAYMENT_PENDING) && b.paymentStatus !== PaymentStatus.PAID;

      if (isCompleted) {
        rangeCompletedBookings++;
        rangeTotalEarnings += netEarning;
        rangeTotalGross += grossAmount;
        rangeTotalPlatformFee += platformFee;
        if (isCash) {
          rangeTotalCashCollected += cashCollected;
          if (platformStatus === 'DUE') {
            rangePlatformFeeDue += platformPayable;
          }
        }
      } else if (isUpcoming) {
        rangeUpcomingBookings++;
      }
      if (isCancelled) {
        rangeCancelledBookings++;
      }

      // Mask customer phone for privacy (e.g. 8120***578)
      const rawPhone = b.customerDetails?.phone || '';
      const maskedPhone = rawPhone.length >= 10 
        ? `${rawPhone.slice(0, 4)}***${rawPhone.slice(-3)}`
        : rawPhone;

      return {
        _id: b._id,
        bookingNumber: b.bookingNumber,
        serviceName: b.serviceId?.name || 'Healthcare Service',
        customerName: b.customerDetails?.name || 'Customer',
        customerPhone: maskedPhone,
        patientGender: b.customerDetails?.gender || b.patientGender || null,
        serviceAddress: b.serviceAddress || null,
        bookingDate: normalizeISTDateStr(b.bookingDate) || b.bookingDate,
        timeSlot: b.timeSlot,
        status: b.status,
        paymentStatus: b.paymentStatus || 'PENDING',
        bookingPlan: plan,
        planType: plan,
        isRecurringParent: Boolean(b.isRecurringParent),
        parentBookingId: b.parentBookingId,
        grossAmount,
        customerAmountPerVisit: perVisitGross,
        platformFee,
        commissionPerVisit: platformFee,
        netEarning: isEligible ? netEarning : 0,
        providerEarningsPerVisit: isEligible ? netEarning : providerEarningApplicable,
        isEligible,
        isCompleted,
        isUpcoming,
        isCancelled,
        outstandingPayment,
        isCash,
        cashCollected,
        platformPayableAmount: platformPayable,
        platformSettlementStatus: platformStatus,
      };
    });

    // Build Weekly Day-by-Day Breakdown (Current Week Mon-Sun)
    const daysOfWeekNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const [wYear, wMonth, wDay] = dates.thisWeekStartStr.split('-').map(Number);
    const monDateObj = new Date(Date.UTC(wYear, wMonth - 1, wDay, 12, 0, 0));

    const weeklyBreakdown = daysOfWeekNames.map((dayName, idx) => {
      const dayObj = new Date(monDateObj.getTime() + idx * 86400000);
      const dayStr = dayObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      const dayBookings = bookings.filter((b: any) => b.bookingDate === dayStr);
      let dayCompleted = 0;
      let dayEarnings = 0;

      dayBookings.forEach((b: any) => {
        const { netEarning, isEligible } = getBookingEarningDetails(b);
        if ((b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID) && isEligible) {
          dayCompleted++;
          dayEarnings += netEarning;
        }
      });

      return {
        day: dayName,
        date: dayStr,
        bookings: dayBookings.length,
        completed: dayCompleted,
        earnings: dayEarnings,
      };
    });

    // Build Monthly Day-by-Day Breakdown (Current Month 1st to last day)
    const [mYear, mMonth] = dates.thisMonthStartStr.split('-').map(Number);
    const lastDayOfMonth = new Date(Date.UTC(mYear, mMonth, 0, 12, 0, 0)).getUTCDate();
    const monthlyBreakdown = [];

    const monthNamesShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentMonthAbbr = monthNamesShort[mMonth - 1];

    for (let d = 1; d <= lastDayOfMonth; d++) {
      const dateStr = `${mYear}-${String(mMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayBookings = bookings.filter((b: any) => b.bookingDate === dateStr);
      let dayCompleted = 0;
      let dayEarnings = 0;

      dayBookings.forEach((b: any) => {
        const { netEarning, isEligible } = getBookingEarningDetails(b);
        if ((b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID) && isEligible) {
          dayCompleted++;
          dayEarnings += netEarning;
        }
      });

      monthlyBreakdown.push({
        date: dateStr,
        label: `${currentMonthAbbr} ${d}`,
        bookings: dayBookings.length,
        completed: dayCompleted,
        earnings: dayEarnings,
      });
    }

    // Build Yearly Month-by-Month Breakdown (Jan-Dec of current IST year)
    const yearlyBreakdown = monthNamesShort.map((monthName, idx) => {
      const mPrefix = `${dates.currentYear}-${String(idx + 1).padStart(2, '0')}`;
      const mBookings = bookings.filter((b: any) => normalizeISTDateStr(b.bookingDate).startsWith(mPrefix));
      let mCompleted = 0;
      let mGross = 0;
      let mPlatformFee = 0;
      let mNet = 0;
      mBookings.forEach((b: any) => {
        const { grossAmount, platformFee, netEarning, isEligible } = getBookingEarningDetails(b);
        if ((b.status === BookingStatus.COMPLETED || b.status === BookingStatus.PAID) && isEligible) {
          mCompleted++;
          mGross += grossAmount;
          mPlatformFee += platformFee;
          mNet += netEarning;
        }
      });
      return {
        month: monthName,
        monthPrefix: mPrefix,
        bookings: mBookings.length,
        completed: mCompleted,
        gross: mGross,
        platformCharges: mPlatformFee,
        earnings: mNet,
      };
    });

    // Retrieve authoritative cash settlement status for provider summary
    const statusSummary = await calculateProviderSettlementStatus(userId);

    return res.json({
      success: true,
      summary: {
        totalEarnings,
        netEarnings: totalEarnings,
        totalGrossEarnings,
        totalEarningsTillDate: totalGrossEarnings,
        totalPlatformChargesDeducted,
        todayEarnings,
        todayNetEarnings: todayEarnings,
        todayGrossEarnings,
        todayPlatformCharges,
        thisWeekEarnings,
        thisMonthEarnings,
        yearlyEarnings,
        totalBookings,
        totalBookingsTillDate: totalBookings,
        totalCompletedBookings: completedBookingsCount,
        todayBookings,
        todayCompletedBookings,
        todayDateIST: dates.todayStr,
        thisWeekBookings,
        thisMonthBookings,
        yearlyBookings,
        completedBookingsCount,
        cancelledBookingsCount,
        totalCashCollected: statusSummary.totalCashCollected || totalCashCollected,
        totalPlatformAmountDue: statusSummary.totalPlatformDue,
        platformAmountDue: statusSummary.totalPlatformDue,
        totalPlatformAmountSubmitted,
        totalPlatformAmountVerified,
        totalPlatformAmountPaid,
        cashBookingsCount,
        overdueAmount: statusSummary.overdueAmount,
        overdueCount: statusSummary.overdueCount,
        earliestDeadline: statusSummary.earliestDeadline,
        totalUpcomingVisits,
        planBreakdown,
        remainingSeconds: statusSummary.remainingSeconds,
        isRestricted: statusSummary.isRestricted,
        paymentStatus: statusSummary.paymentStatus,
        restrictionReason: statusSummary.restrictionReason,
      },
      planBreakdown,
      filteredAnalytics: {
        filterLabel,
        filterStart,
        filterEnd,
        totalBookings: rangeTotalBookings,
        completedBookings: rangeCompletedBookings,
        upcomingBookings: rangeUpcomingBookings,
        cancelledBookings: rangeCancelledBookings,
        totalEarnings: rangeTotalEarnings,
        totalGross: rangeTotalGross,
        totalPlatformFee: rangeTotalPlatformFee,
        totalCashCollected: rangeTotalCashCollected,
        platformFeeDue: rangePlatformFeeDue,
        bookingsList: filteredBookingsDetails,
      },
      weeklyBreakdown,
      monthlyBreakdown,
      yearlyBreakdown,
      todayEarnings,
      completedCount: rangeCompletedBookings || completedBookingsCount,
      upcomingCount: rangeUpcomingBookings || totalUpcomingVisits,
      platformAmountDue: statusSummary.totalPlatformDue,
      totalPlatformAmountDue: statusSummary.totalPlatformDue,
      overdueAmount: statusSummary.overdueAmount,
      isRestricted: statusSummary.isRestricted,
      restrictionReason: statusSummary.restrictionReason,
      earliestDeadline: statusSummary.earliestDeadline,
      remainingSeconds: statusSummary.remainingSeconds,
      paymentStatus: statusSummary.paymentStatus,
      totalEarnings,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/bookings/:id/contact
 * Securely shares contact & profile details (phone number, name, photo, CarePulse ID)
 * Strictly accessible ONLY by customer & provider of this booking, and ONLY when ACCEPTED or IN_PROGRESS.
 */
export const getBookingContact = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = Boolean(booking.providerId && booking.providerId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to view contact details for this booking.',
      });
    }

    // Contact sharing is strictly permitted ONLY during ACCEPTED or IN_PROGRESS
    const isContactActive = [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(
      booking.status as BookingStatus
    );

    if (!isContactActive && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: `Contact details are not accessible for booking status: '${booking.status}'. Contact is only shared when booking is ACCEPTED or IN_PROGRESS.`,
      });
    }

    if (isCustomer || (isAdmin && req.query.target === 'provider')) {
      // Customer viewing Provider's contact
      if (!booking.providerId) {
        return res.status(404).json({ success: false, message: 'No provider assigned to this booking yet.' });
      }

      const provUser = await User.findById(booking.providerId).select('phone carePulseId email');
      const provProf = await ProviderProfile.findOne({ userId: booking.providerId });

      return res.json({
        success: true,
        bookingId: booking._id,
        status: booking.status,
        contact: {
          role: UserRole.PROVIDER,
          name: provProf?.fullName || 'Assigned Healthcare Specialist',
          phone: provUser?.phone || '',
          photo: provProf?.photo || null,
          carePulseId: provUser?.carePulseId || booking.providerCarePulseId || 'CP-PRV',
          qualification: provProf?.qualification || 'Specialist',
          experienceYears: provProf?.experienceYears || 0,
          rating: provProf?.rating || 4.9,
          reviewCount: provProf?.reviewCount || 0,
        },
      });
    } else {
      // Provider viewing Customer's contact
      const custUser = await User.findById(booking.customerId).select('phone carePulseId email');
      const custProf = await CustomerProfile.findOne({ userId: booking.customerId });

      return res.json({
        success: true,
        bookingId: booking._id,
        status: booking.status,
        contact: {
          role: UserRole.CUSTOMER,
          name: custProf?.fullName || booking.customerDetails?.name || 'Customer',
          phone: custUser?.phone || booking.customerDetails?.phone || '',
          photo: null,
          carePulseId: custUser?.carePulseId || booking.customerCarePulseId || 'CP-CUS',
          address: booking.serviceAddress,
        },
      });
    }
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/bookings/:id/location
 * Updates live GPS coordinates for provider or customer.
 * Recalculates live distance and broadcasts through Socket.IO.
 */
export const updateBookingLocation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { latitude, longitude, accuracy, heading, speed } = req.body;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!isValidCoordinate(lat, lng)) {
      return res.status(400).json({ success: false, message: 'Invalid GPS coordinates provided' });
    }

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = Boolean(booking.providerId && booking.providerId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized for this booking location update.',
      });
    }

    // Live tracking is strictly active ONLY during ACCEPTED or IN_PROGRESS
    if (![BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(booking.status as BookingStatus) && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: `Live location sharing is not allowed for booking status: '${booking.status}'.`,
      });
    }

    const now = new Date();
    const coordObj = {
      latitude: lat,
      longitude: lng,
      accuracy: accuracy ? Number(accuracy) : undefined,
      heading: heading ? Number(heading) : undefined,
      speed: speed ? Number(speed) : undefined,
      updatedAt: now,
    };

    if (!booking.liveTracking) {
      booking.liveTracking = { isSharingActive: true };
    }
    booking.liveTracking.isSharingActive = true;
    booking.liveTracking.lastActiveAt = now;

    let distanceMeters = 0;

    if (isProvider) {
      booking.liveTracking.providerLocation = coordObj;
      const targetLat = booking.liveTracking.customerLocation?.latitude ?? booking.serviceAddress?.latitude;
      const targetLng = booking.liveTracking.customerLocation?.longitude ?? booking.serviceAddress?.longitude;
      if (targetLat !== undefined && targetLng !== undefined) {
        distanceMeters = calculateDistanceMeters(lat, lng, targetLat, targetLng);
        booking.liveTracking.distanceMeters = distanceMeters;
        booking.liveTracking.distanceFormatted = formatDistance(distanceMeters);
      }
    } else if (isCustomer) {
      booking.liveTracking.customerLocation = coordObj;
      const targetLat = booking.liveTracking.providerLocation?.latitude;
      const targetLng = booking.liveTracking.providerLocation?.longitude;
      if (targetLat !== undefined && targetLng !== undefined) {
        distanceMeters = calculateDistanceMeters(lat, lng, targetLat, targetLng);
        booking.liveTracking.distanceMeters = distanceMeters;
        booking.liveTracking.distanceFormatted = formatDistance(distanceMeters);
      }
    }

    await booking.save();

    const distanceFormatted = booking.liveTracking.distanceFormatted || formatDistance(distanceMeters);

    // Broadcast update to Socket.IO room if initialized
    const io = (await import('../services/socketService')).getSocketIO();
    if (io) {
      io.to(`booking:${id}`).emit('location:update', {
        bookingId: id,
        userId,
        role: userRole,
        latitude: lat,
        longitude: lng,
        accuracy,
        heading,
        speed,
        distanceMeters,
        distanceFormatted,
        timestamp: now.toISOString(),
      });
    }

    return res.json({
      success: true,
      distanceMeters,
      distanceFormatted,
      liveTracking: booking.liveTracking,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/bookings/:id/live-location
 * Retrieves latest live GPS coordinates of the other participant and calculated distance.
 */
export const getBookingLiveLocation = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = Boolean(booking.providerId && booking.providerId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized for this booking live location.',
      });
    }

    const isTrackingActive = [BookingStatus.ACCEPTED, BookingStatus.IN_PROGRESS].includes(
      booking.status as BookingStatus
    );

    if (!isTrackingActive && !isAdmin) {
      return res.status(403).json({
        success: false,
        isSharingActive: false,
        message: `Live location is not accessible for booking status: '${booking.status}'.`,
      });
    }

    const tracking = booking.liveTracking;
    const otherRole = isCustomer ? UserRole.PROVIDER : UserRole.CUSTOMER;
    const otherLocation = isCustomer ? tracking?.providerLocation : tracking?.customerLocation;
    const myLocation = isCustomer ? tracking?.customerLocation : tracking?.providerLocation;

    const lastUpdate = otherLocation?.updatedAt || tracking?.lastActiveAt;
    const isStale = lastUpdate ? isLocationStale(lastUpdate, 120) : true;

    return res.json({
      success: true,
      bookingId: booking._id,
      status: booking.status,
      isSharingActive: tracking?.isSharingActive ?? true,
      otherRole,
      otherLocation: otherLocation || null,
      myLocation: myLocation || null,
      destinationAddress: booking.serviceAddress || null,
      distanceMeters: tracking?.distanceMeters ?? null,
      distanceFormatted: tracking?.distanceFormatted ?? null,
      isStale,
      lastActiveAt: lastUpdate || null,
    });
  } catch (error) {
    next(error);
  }
};


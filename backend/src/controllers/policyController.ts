import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Policy, { PolicyAudience } from '../models/Policy';
import PolicyAcceptance from '../models/PolicyAcceptance';
import Booking from '../models/Booking';
import Payment from '../models/Payment';
import User from '../models/User';
import { AuthRequest } from '../middlewares/auth';
import { BookingStatus, PaymentStatus, UserRole } from '../constants/enums';
import { calculateCancellationRefund } from '../services/cancellationService';
import { createNotification } from '../services/notificationService';

const PATIENT_CANCELLATION_REASONS = [
  'Change of plans / no longer needed',
  'Booked by mistake or wrong time slot',
  'Need to reschedule to another date/time',
  'Found another healthcare provider',
  'Provider delayed / taking too long',
  'Other reason',
];

const PROVIDER_CANCELLATION_REASONS = [
  'Unavoidable medical or personal emergency',
  'Unable to reach patient address',
  'Service equipment unavailable',
  'Patient requested cancellation',
  'Other genuine reason',
];

const LAB_CANCELLATION_REASONS = [
  'Phlebotomist vehicle breakdown or emergency',
  'Patient unreachable after multiple arrival attempts',
  'Special sample equipment/vacutainer unavailable',
  'Patient fasting conditions not met',
  'Other genuine diagnostic reason',
];

const slugifyTitle = (title: string): string =>
  title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `policy-${Date.now()}`;

export const resolveAudienceForRole = (role: UserRole | string): PolicyAudience | null => {
  if (role === UserRole.CUSTOMER) return 'PATIENT';
  if (role === UserRole.PROVIDER) return 'PROVIDER';
  if (role === UserRole.LAB) return 'LAB';
  return null;
};

/**
 * Snapshot active cancellation & refund policy versions onto a booking at creation time
 * so future Admin policy edits never silently alter confirmed bookings.
 */
export const buildBookingPolicySnapshot = async () => {
  try {
    const [cancelPolicy, refundPolicy] = await Promise.all([
      Policy.findOne({ audience: 'PATIENT', slug: 'cancellation-policy', isActive: true })
        .select('title version effectiveDate summary')
        .lean(),
      Policy.findOne({ audience: 'PATIENT', slug: 'refund-policy', isActive: true })
        .select('title version effectiveDate summary')
        .lean(),
    ]);

    return {
      cancellationPolicyVersion: cancelPolicy?.version || '1.0',
      refundPolicyVersion: refundPolicy?.version || '1.0',
      cancellationPolicyTitle: cancelPolicy?.title || 'Cancellation Policy',
      summary:
        cancelPolicy?.summary ||
        'Free cancellation before provider acceptance. Clear charges apply after acceptance until provider arrival.',
      capturedAt: new Date(),
    };
  } catch (err) {
    return {
      cancellationPolicyVersion: '1.0',
      refundPolicyVersion: '1.0',
      cancellationPolicyTitle: 'Cancellation Policy',
      summary: 'Free cancellation before provider acceptance. Clear charges apply after acceptance until provider arrival.',
      capturedAt: new Date(),
    };
  }
};

const attachAcceptanceStatus = async (userId: string, audience: PolicyAudience, policies: any[]) => {
  const acceptances = await PolicyAcceptance.find({ userId })
    .sort({ acceptedAt: -1 })
    .lean();

  const latestByPolicyId = new Map<string, any>();
  const exactVersionSet = new Set<string>();

  for (const acc of acceptances) {
    const pid = acc.policyId.toString();
    exactVersionSet.add(`${pid}:${acc.policyVersion}`);
    if (!latestByPolicyId.has(pid)) {
      latestByPolicyId.set(pid, acc);
    }
  }

  let acceptedCount = 0;
  let pendingReacceptanceCount = 0;

  const enriched = policies.map((policy) => {
    const pid = policy._id.toString();
    const isAccepted = exactVersionSet.has(`${pid}:${policy.version}`);
    const latestAcc = latestByPolicyId.get(pid);
    const needsReacceptance = Boolean(policy.requiresReacceptance && !isAccepted);

    if (isAccepted) acceptedCount += 1;
    if (needsReacceptance) pendingReacceptanceCount += 1;

    return {
      ...policy,
      acceptance: {
        isAccepted,
        acceptedVersion: latestAcc?.policyVersion || null,
        acceptedAt: latestAcc?.acceptedAt || null,
        needsReacceptance,
      },
    };
  });

  return {
    policies: enriched,
    summary: {
      audience,
      totalPolicies: enriched.length,
      acceptedCount,
      unacceptedCount: enriched.length - acceptedCount,
      pendingReacceptanceCount,
      needsReacceptance: pendingReacceptanceCount > 0,
    },
  };
};

/**
 * Automatically records initial mandatory policy acceptance during user registration.
 */
export const recordInitialPolicyAcceptance = async (userId: any, role: string) => {
  try {
    const targetAudience = resolveAudienceForRole(role as UserRole);
    if (!targetAudience) return;

    const policies = await Policy.find({
      audience: { $in: [targetAudience, 'ALL'] },
      isActive: true,
    }).lean();

    const now = new Date();
    await Promise.all(
      policies.map((p) =>
        PolicyAcceptance.findOneAndUpdate(
          { userId, policyId: p._id, policyVersion: p.version },
          {
            $set: {
              role,
              audience: p.audience,
              policySlug: p.slug,
              policyVersion: p.version,
              status: 'ACCEPTED',
              effectiveDate: p.effectiveDate || now,
              acceptedAt: now,
            },
          },
          { upsert: true, new: true }
        )
      )
    );
    console.log(
      `[Policy Acceptance] Auto-accepted ${policies.length} initial policies for new ${role} user ${userId}`
    );
  } catch (err) {
    console.error('[Policy Acceptance Error] Failed to record initial registration acceptance:', err);
  }
};

/**
 * Dispatches notification alerts asynchronously to affected users when a policy has a material update.
 */
const dispatchPolicyUpdateNotifications = async (policy: any) => {
  try {
    const userFilter: any = { isActive: true, isBlocked: { $ne: true } };
    if (policy.audience === 'PATIENT') {
      userFilter.role = UserRole.CUSTOMER;
    } else if (policy.audience === 'PROVIDER') {
      userFilter.role = UserRole.PROVIDER;
    } else if (policy.audience === 'LAB') {
      userFilter.role = UserRole.LAB;
    } else {
      userFilter.role = { $in: [UserRole.CUSTOMER, UserRole.PROVIDER, UserRole.LAB] };
    }

    const affectedUsers = await User.find(userFilter).select('_id role').limit(200).lean();
    const title = `Policy Update: ${policy.title} (v${policy.version})`;
    const message = `Vitlojas has updated the ${policy.title}. Please review the updated terms under Profile → Policies.`;

    for (const u of affectedUsers) {
      await createNotification(u._id, title, message, 'POLICY_UPDATE');
    }
    console.log(
      `[Policy Notification] Dispatched material policy update notices to ${affectedUsers.length} users for policy ${policy.title} (v${policy.version})`
    );
  } catch (err) {
    console.error('[Policy Notification Error] Failed to dispatch update notifications:', err);
  }
};

// GET /api/v1/policies/my
export const getMyPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;
    const requestedAudience = typeof req.query.audience === 'string' ? req.query.audience.toUpperCase() : undefined;

    let audience: PolicyAudience | null = resolveAudienceForRole(role);

    if (role === UserRole.ADMIN) {
      if (requestedAudience === 'PROVIDER') audience = 'PROVIDER';
      else if (requestedAudience === 'LAB') audience = 'LAB';
      else audience = 'PATIENT';
    } else {
      if (!audience) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Policies are strictly isolated to their respective roles.',
        });
      }
      if (requestedAudience && requestedAudience !== audience) {
        return res.status(403).json({
          success: false,
          message: `Access denied. ${role} accounts may only access ${audience} policies.`,
        });
      }
    }

    const policies = await Policy.find({
      audience: { $in: [audience, 'ALL'] },
      isActive: true,
    })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const result = await attachAcceptanceStatus(userId, audience, policies);

    return res.json({
      success: true,
      audience,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/patient (Strictly CUSTOMER or ADMIN)
export const getPatientPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const policies = await Policy.find({
      audience: { $in: ['PATIENT', 'ALL'] },
      isActive: true,
    })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const result = await attachAcceptanceStatus(userId, 'PATIENT', policies);

    return res.json({
      success: true,
      audience: 'PATIENT',
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/provider (Strictly PROVIDER or ADMIN)
export const getProviderPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const policies = await Policy.find({
      audience: { $in: ['PROVIDER', 'ALL'] },
      isActive: true,
    })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const result = await attachAcceptanceStatus(userId, 'PROVIDER', policies);

    return res.json({
      success: true,
      audience: 'PROVIDER',
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/lab (Strictly LAB or ADMIN)
export const getLabPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const policies = await Policy.find({
      audience: { $in: ['LAB', 'ALL'] },
      isActive: true,
    })
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const result = await attachAcceptanceStatus(userId, 'LAB', policies);

    return res.json({
      success: true,
      audience: 'LAB',
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/policies/:id/accept
export const acceptSinglePolicy = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const role = req.user!.role;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid policy ID.' });
    }

    const policy = await Policy.findById(id).lean();
    if (!policy || !policy.isActive) {
      return res.status(404).json({ success: false, message: 'Policy not found or inactive.' });
    }

    const expectedAudience = resolveAudienceForRole(role);
    if (
      role !== UserRole.ADMIN &&
      (!expectedAudience || (policy.audience !== 'ALL' && expectedAudience !== policy.audience))
    ) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot accept a policy intended for a different role.',
      });
    }

    const now = new Date();
    const record = await PolicyAcceptance.findOneAndUpdate(
      { userId, policyId: policy._id, policyVersion: policy.version },
      {
        $set: {
          role,
          audience: policy.audience,
          policySlug: policy.slug,
          status: 'ACCEPTED',
          effectiveDate: policy.effectiveDate || now,
          acceptedAt: now,
        },
      },
      { upsert: true, new: true }
    );

    return res.json({
      success: true,
      message: `${policy.title} (v${policy.version}) accepted.`,
      acceptance: record,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/policies/accept-all
export const acceptAllPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    let audience = resolveAudienceForRole(role);
    if (role === UserRole.ADMIN) {
      const requested = typeof req.body.audience === 'string' ? req.body.audience.toUpperCase() : 'PATIENT';
      if (requested === 'PROVIDER') audience = 'PROVIDER';
      else if (requested === 'LAB') audience = 'LAB';
      else audience = 'PATIENT';
    }

    if (!audience) {
      return res.status(403).json({
        success: false,
        message: 'Access denied for this role.',
      });
    }

    const policies = await Policy.find({
      audience: { $in: [audience, 'ALL'] },
      isActive: true,
    }).lean();
    const now = new Date();

    await Promise.all(
      policies.map((policy) =>
        PolicyAcceptance.findOneAndUpdate(
          { userId, policyId: policy._id, policyVersion: policy.version },
          {
            $set: {
              role,
              audience: policy.audience,
              policySlug: policy.slug,
              status: 'ACCEPTED',
              effectiveDate: policy.effectiveDate || now,
              acceptedAt: now,
            },
          },
          { upsert: true, new: true }
        )
      )
    );

    const friendlyLabel =
      audience === 'PATIENT' ? 'Patient' : audience === 'PROVIDER' ? 'Provider' : 'Lab Owner';

    return res.json({
      success: true,
      message: `Accepted all ${policies.length} active ${friendlyLabel} policies.`,
      acceptedCount: policies.length,
      acceptedAt: now,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/booking-rules/:audience
export const getBookingPolicyRules = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const role = req.user!.role;
    const paramAudience = String(req.params.audience || '').toUpperCase();

    if (!['PATIENT', 'PROVIDER', 'LAB'].includes(paramAudience)) {
      return res.status(400).json({ success: false, message: 'Audience must be PATIENT, PROVIDER or LAB.' });
    }

    if (role !== UserRole.ADMIN) {
      const expectedAudience = resolveAudienceForRole(role);
      if (!expectedAudience || expectedAudience !== paramAudience) {
        return res.status(403).json({
          success: false,
          message: `Access denied. ${role} accounts cannot view ${paramAudience} booking rules.`,
        });
      }
    }

    const slugs =
      paramAudience === 'PATIENT'
        ? ['cancellation-policy', 'refund-policy', 'rescheduling-policy']
        : paramAudience === 'PROVIDER'
        ? [
            'booking-acceptance-policy',
            'provider-cancellation-policy',
            'home-visit-safety-policy',
            'service-completion-policy',
          ]
        : [
            'home-sample-collection-policy',
            'blood-sample-collection-guidelines',
            'patient-cancellation-policy',
            'refund-policy',
          ];

    const policies = await Policy.find({
      audience: paramAudience,
      slug: { $in: slugs },
      isActive: true,
    })
      .sort({ order: 1 })
      .lean();

    return res.json({
      success: true,
      audience: paramAudience,
      policies,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/booking/:bookingId/cancellation-preview
export const getBookingCancellationPreview = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bookingId } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const booking = await Booking.findById(bookingId).lean();
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const isCustomer = booking.customerId?.toString() === userId;
    const isProvider = Boolean(
      (booking.providerId && booking.providerId.toString() === userId) ||
        (booking.assignedProviderId && booking.assignedProviderId.toString() === userId)
    );
    const isLab = Boolean(booking.labId && booking.labId.toString() === userId);
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isLab && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied for this booking.' });
    }

    const payment = await Payment.findOne({ bookingId: booking._id }).lean();
    const totalBookingAmount = booking.pricing?.totalAmount || 0;
    const isPaidOnline = Boolean(
      (payment && payment.status === PaymentStatus.PAID) || booking.paymentStatus === PaymentStatus.PAID
    );
    const paidAmount = isPaidOnline ? payment?.amount || totalBookingAmount : 0;

    const status = booking.status as BookingStatus;
    const beforeProviderAcceptance = [
      BookingStatus.REQUESTED,
      BookingStatus.SEARCHING,
      BookingStatus.PENDING,
    ].includes(status);

    const providerArrived = Boolean((booking as any).providerArrivedAt);
    const serviceStarted = status === BookingStatus.IN_PROGRESS;
    const alreadyEnded = [
      BookingStatus.COMPLETED,
      BookingStatus.PAYMENT_PENDING,
      BookingStatus.PAID,
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ].includes(status);

    const snapshot = (booking as any).policySnapshot || (await buildBookingPolicySnapshot());

    let canCancelNormally = true;
    let blockReason: string | null = null;
    let cancellationCharge = 0;
    let refundEligible = false;
    let refundAmount = 0;
    let refundPercentage = 100;
    let policyNotes = '';

    if (alreadyEnded) {
      canCancelNormally = false;
      blockReason = `This booking is already '${status}' and cannot be cancelled.`;
      policyNotes = blockReason;
    } else if (serviceStarted) {
      canCancelNormally = false;
      blockReason =
        'Normal cancellation is not allowed once the service has started. If there is a problem or incomplete service, you can raise a complaint or request a review via Help & Support.';
      policyNotes = blockReason;
    } else if (isCustomer && !isAdmin && providerArrived) {
      canCancelNormally = false;
      blockReason =
        'Normal cancellation is disabled because your healthcare provider has arrived at your registered location. If the provider has not actually arrived, you can still raise a complaint and request a full refund.';
      policyNotes = blockReason;
    } else if (beforeProviderAcceptance) {
      canCancelNormally = true;
      cancellationCharge = 0;
      refundPercentage = 100;
      refundAmount = paidAmount;
      refundEligible = paidAmount > 0;
      policyNotes = 'Free cancellation before provider acceptance (₹0 cancellation charge). Full 100% refund if prepaid.';
    } else {
      // ACCEPTED and provider has not arrived yet
      const calc = await calculateCancellationRefund(
        booking.bookingDate,
        booking.timeSlot?.startTime || '09:00',
        paidAmount > 0 ? paidAmount : totalBookingAmount,
        isCustomer ? UserRole.CUSTOMER : userRole
      );
      canCancelNormally = true;
      refundPercentage = calc.refundPercentage;
      cancellationCharge = paidAmount > 0 ? calc.cancellationFee : 0;
      refundAmount = paidAmount > 0 ? calc.refundAmount : 0;
      refundEligible = paidAmount > 0 && calc.refundAmount > 0;
      policyNotes =
        paidAmount > 0
          ? calc.policyNotes
          : `${calc.policyNotes} No online payment was captured yet; cancelling before provider arrival will release your slot.`;
    }

    const cancellationReasons = isCustomer
      ? PATIENT_CANCELLATION_REASONS
      : isLab
      ? LAB_CANCELLATION_REASONS
      : PROVIDER_CANCELLATION_REASONS;

    return res.json({
      success: true,
      bookingId: booking._id,
      bookingNumber: booking.bookingNumber,
      bookingStatus: status,
      canCancelNormally,
      blockReason,
      beforeProviderAcceptance,
      providerArrived,
      providerArrivedAt: (booking as any).providerArrivedAt || null,
      serviceStarted,
      canRaiseComplaint: true, // Never block complaint/dispute/non-arrival rights!
      isPaidOnline,
      paidAmount,
      totalBookingAmount,
      cancellationCharge,
      refundEligible,
      refundAmount,
      refundPercentage,
      expectedRefundProcessingTime: '3–5 business days to your original payment method',
      policyNotes,
      policySnapshot: snapshot,
      cancellationReasons,
    });
  } catch (error) {
    next(error);
  }
};

// ===================== ADMIN POLICY MANAGEMENT & AUDIT =====================

// GET /api/v1/policies/admin
export const adminListPolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const filter: any = {};
    const reqAudience = req.query.audience ? String(req.query.audience).toUpperCase() : undefined;
    if (reqAudience && ['PATIENT', 'PROVIDER', 'LAB', 'ALL'].includes(reqAudience)) {
      filter.audience = reqAudience;
    }
    if (req.query.status === 'ACTIVE') filter.isActive = true;
    if (req.query.status === 'INACTIVE') filter.isActive = false;

    const policies = await Policy.find(filter).sort({ audience: 1, order: 1, createdAt: 1 }).lean();

    // Fetch acceptance counts per policy + current version
    const acceptanceStats = await PolicyAcceptance.aggregate([
      {
        $group: {
          _id: { policyId: '$policyId', policyVersion: '$policyVersion' },
          count: { $sum: 1 },
          lastAcceptedAt: { $max: '$acceptedAt' },
        },
      },
    ]);

    const statMap = new Map<string, { count: number; lastAcceptedAt: Date }>();
    for (const row of acceptanceStats) {
      statMap.set(`${row._id.policyId.toString()}:${row._id.policyVersion}`, {
        count: row.count,
        lastAcceptedAt: row.lastAcceptedAt,
      });
    }

    const enriched = policies.map((p) => {
      const stat = statMap.get(`${p._id.toString()}:${p.version}`);
      return {
        ...p,
        currentVersionAcceptances: stat?.count || 0,
        lastAcceptedAt: stat?.lastAcceptedAt || null,
      };
    });

    return res.json({
      success: true,
      count: enriched.length,
      patientCount: enriched.filter((p) => p.audience === 'PATIENT').length,
      providerCount: enriched.filter((p) => p.audience === 'PROVIDER').length,
      labCount: enriched.filter((p) => p.audience === 'LAB').length,
      policies: enriched,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/policies/admin
export const adminCreatePolicy = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const {
      audience,
      title,
      slug,
      category,
      icon,
      summary,
      content,
      bulletPoints,
      order,
      version,
      effectiveDate,
      isActive,
      requiresReacceptance,
    } = req.body;

    const normalizedAudience = String(audience || '').toUpperCase();
    if (!['PATIENT', 'PROVIDER', 'LAB', 'ALL'].includes(normalizedAudience)) {
      return res
        .status(400)
        .json({ success: false, message: 'Audience must be PATIENT, PROVIDER, LAB, or ALL.' });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Policy title is required.' });
    }
    if (!summary || !String(summary).trim()) {
      return res.status(400).json({ success: false, message: 'Policy summary is required.' });
    }
    if (!content || !String(content).trim()) {
      return res.status(400).json({ success: false, message: 'Policy content is required.' });
    }

    const finalSlug = slug ? slugifyTitle(String(slug)) : slugifyTitle(String(title));
    const existing = await Policy.findOne({ audience: normalizedAudience, slug: finalSlug }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `A ${normalizedAudience} policy with slug '${finalSlug}' already exists.`,
      });
    }

    const maxOrderDoc = await Policy.findOne({ audience: normalizedAudience })
      .sort({ order: -1 })
      .select('order')
      .lean();
    const nextOrder = typeof order === 'number' ? order : (maxOrderDoc?.order || 0) + 1;

    const cleanBullets = Array.isArray(bulletPoints)
      ? bulletPoints.map((b: any) => String(b).trim()).filter(Boolean)
      : [];

    const now = new Date();
    const parsedEffectiveDate = effectiveDate ? new Date(effectiveDate) : now;

    const policy = await Policy.create({
      audience: normalizedAudience,
      slug: finalSlug,
      title: String(title).trim(),
      category: category ? String(category).trim().toUpperCase() : 'GENERAL',
      icon: icon ? String(icon).trim() : 'file-text',
      summary: String(summary).trim(),
      content: String(content).trim(),
      bulletPoints: cleanBullets,
      order: nextOrder,
      version: version ? String(version).trim() : '1.0',
      effectiveDate: isNaN(parsedEffectiveDate.getTime()) ? now : parsedEffectiveDate,
      lastUpdatedAt: now,
      isActive: typeof isActive === 'boolean' ? isActive : true,
      requiresReacceptance: Boolean(requiresReacceptance),
      updatedByAdminId: req.user!.id as any,
    });

    return res.status(201).json({
      success: true,
      message: 'Policy created and published successfully.',
      policy,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/policies/admin/:id
export const adminUpdatePolicy = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid policy ID.' });
    }

    const policy = await Policy.findById(id);
    if (!policy) {
      return res.status(404).json({ success: false, message: 'Policy not found.' });
    }

    const {
      title,
      category,
      icon,
      summary,
      content,
      bulletPoints,
      order,
      version,
      effectiveDate,
      isActive,
      requiresReacceptance,
    } = req.body;

    const oldVersion = policy.version;
    const oldRequiresReacceptance = policy.requiresReacceptance;

    if (title !== undefined && String(title).trim()) policy.title = String(title).trim();
    if (category !== undefined && String(category).trim()) policy.category = String(category).trim().toUpperCase();
    if (icon !== undefined && String(icon).trim()) policy.icon = String(icon).trim();
    if (summary !== undefined && String(summary).trim()) policy.summary = String(summary).trim();
    if (content !== undefined && String(content).trim()) policy.content = String(content).trim();
    if (Array.isArray(bulletPoints)) {
      policy.bulletPoints = bulletPoints.map((b: any) => String(b).trim()).filter(Boolean);
    }
    if (typeof order === 'number' && !isNaN(order)) policy.order = order;
    if (version !== undefined && String(version).trim()) {
      policy.version = String(version).trim();
    }
    if (effectiveDate !== undefined) {
      const d = new Date(effectiveDate);
      if (!isNaN(d.getTime())) policy.effectiveDate = d;
    }
    if (typeof isActive === 'boolean') policy.isActive = isActive;
    if (typeof requiresReacceptance === 'boolean') policy.requiresReacceptance = requiresReacceptance;

    policy.lastUpdatedAt = new Date();
    policy.updatedByAdminId = req.user!.id as any;

    await policy.save();

    // Material update check: If version changed or reacceptance is requested, dispatch notifications
    const isMaterialUpdate =
      (policy.requiresReacceptance && !oldRequiresReacceptance) ||
      (policy.version !== oldVersion && policy.requiresReacceptance);

    if (isMaterialUpdate) {
      dispatchPolicyUpdateNotifications(policy);
    }

    return res.json({
      success: true,
      message: 'Policy updated successfully. Changes are live immediately.',
      policy,
      notificationDispatched: isMaterialUpdate,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/policies/admin/:id/status
export const adminTogglePolicyStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid policy ID.' });
    }

    const policy = await Policy.findById(id);
    if (!policy) {
      return res.status(404).json({ success: false, message: 'Policy not found.' });
    }

    const nextState = typeof req.body.isActive === 'boolean' ? req.body.isActive : !policy.isActive;
    policy.isActive = nextState;
    policy.lastUpdatedAt = new Date();
    policy.updatedByAdminId = req.user!.id as any;
    await policy.save();

    return res.json({
      success: true,
      message: `Policy ${nextState ? 'activated' : 'deactivated'} successfully.`,
      policy,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/policies/admin/acceptance-report
export const adminGetAcceptanceReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const roleFilter = req.query.role ? String(req.query.role).toUpperCase().trim() : undefined;
    const audienceFilter = req.query.audience ? String(req.query.audience).toUpperCase().trim() : undefined;
    const policyId = req.query.policyId ? String(req.query.policyId).trim() : undefined;
    const versionFilter = req.query.version ? String(req.query.version).trim() : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));
    const skip = (page - 1) * limit;

    // 1. Overall Acceptance Metrics by Role
    const [
      totalAcceptances,
      customerAcceptanceCount,
      providerAcceptanceCount,
      labAcceptanceCount,
      totalCustomers,
      totalProviders,
      totalLabs,
    ] = await Promise.all([
      PolicyAcceptance.countDocuments(),
      PolicyAcceptance.countDocuments({ role: UserRole.CUSTOMER }),
      PolicyAcceptance.countDocuments({ role: UserRole.PROVIDER }),
      PolicyAcceptance.countDocuments({ role: UserRole.LAB }),
      User.countDocuments({ role: UserRole.CUSTOMER, isActive: true }),
      User.countDocuments({ role: UserRole.PROVIDER, isActive: true }),
      User.countDocuments({ role: UserRole.LAB, isActive: true }),
    ]);

    // Unique user counts
    const [uniqueCustomerUsers, uniqueProviderUsers, uniqueLabUsers] = await Promise.all([
      PolicyAcceptance.distinct('userId', { role: UserRole.CUSTOMER }),
      PolicyAcceptance.distinct('userId', { role: UserRole.PROVIDER }),
      PolicyAcceptance.distinct('userId', { role: UserRole.LAB }),
    ]);

    // 2. Policy-wise and Version-wise Statistics
    const policyStatsAggregate = await PolicyAcceptance.aggregate([
      {
        $group: {
          _id: {
            policyId: '$policyId',
            policySlug: '$policySlug',
            policyVersion: '$policyVersion',
            audience: '$audience',
          },
          totalAccepted: { $sum: 1 },
          lastAcceptedAt: { $max: '$acceptedAt' },
        },
      },
      { $sort: { '_id.audience': 1, '_id.policySlug': 1, '_id.policyVersion': -1 } },
    ]);

    // Fetch policy titles
    const allPolicies = await Policy.find().select('_id title audience version').lean();
    const policyTitleMap = new Map<string, string>();
    for (const p of allPolicies) {
      policyTitleMap.set(p._id.toString(), p.title);
    }

    const policyStats = policyStatsAggregate.map((row) => ({
      policyId: row._id.policyId,
      policyTitle: policyTitleMap.get(row._id.policyId.toString()) || row._id.policySlug,
      policySlug: row._id.policySlug,
      policyVersion: row._id.policyVersion,
      audience: row._id.audience,
      totalAccepted: row.totalAccepted,
      lastAcceptedAt: row.lastAcceptedAt,
    }));

    // 3. User Acceptance Audit Trail with Filtering & Pagination
    const queryFilter: any = {};
    if (roleFilter && Object.values(UserRole).includes(roleFilter as UserRole)) {
      queryFilter.role = roleFilter;
    }
    if (audienceFilter && ['PATIENT', 'PROVIDER', 'LAB', 'ALL'].includes(audienceFilter)) {
      queryFilter.audience = audienceFilter;
    }
    if (policyId && mongoose.Types.ObjectId.isValid(policyId)) {
      queryFilter.policyId = new mongoose.Types.ObjectId(policyId);
    }
    if (versionFilter) {
      queryFilter.policyVersion = versionFilter;
    }

    if (search) {
      const matchingUsers = await User.find({
        $or: [
          { fullName: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ],
      })
        .select('_id')
        .lean();

      const userIds = matchingUsers.map((u) => u._id);
      queryFilter.$or = [
        { userId: { $in: userIds } },
        { policySlug: { $regex: search, $options: 'i' } },
      ];
    }

    const totalAuditCount = await PolicyAcceptance.countDocuments(queryFilter);
    const auditRecords = await PolicyAcceptance.find(queryFilter)
      .sort({ acceptedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'fullName phone email role carePulseId')
      .populate('policyId', 'title version effectiveDate')
      .lean();

    const formattedAuditTrail = auditRecords.map((rec: any) => ({
      _id: rec._id,
      userId: rec.userId?._id || rec.userId,
      userFullName: rec.userId?.fullName || 'Vitlojas User',
      userPhone: rec.userId?.phone || '—',
      userEmail: rec.userId?.email || '—',
      userCarePulseId: rec.userId?.carePulseId || '—',
      role: rec.role,
      audience: rec.audience,
      policyId: rec.policyId?._id || rec.policyId,
      policyTitle: rec.policyId?.title || policyTitleMap.get(rec.policyId?.toString()) || rec.policySlug,
      policySlug: rec.policySlug,
      policyVersion: rec.policyVersion,
      status: rec.status || 'ACCEPTED',
      effectiveDate: rec.effectiveDate || rec.policyId?.effectiveDate || rec.acceptedAt,
      acceptedAt: rec.acceptedAt,
    }));

    return res.json({
      success: true,
      summary: {
        totalAcceptances,
        customerAcceptanceRecords: customerAcceptanceCount,
        providerAcceptanceRecords: providerAcceptanceCount,
        labAcceptanceRecords: labAcceptanceCount,
        uniqueCustomersAccepted: uniqueCustomerUsers.length,
        uniqueProvidersAccepted: uniqueProviderUsers.length,
        uniqueLabsAccepted: uniqueLabUsers.length,
        totalRegisteredCustomers: totalCustomers,
        totalRegisteredProviders: totalProviders,
        totalRegisteredLabs: totalLabs,
        pendingCustomers: Math.max(0, totalCustomers - uniqueCustomerUsers.length),
        pendingProviders: Math.max(0, totalProviders - uniqueProviderUsers.length),
        pendingLabs: Math.max(0, totalLabs - uniqueLabUsers.length),
      },
      policyStats,
      auditTrail: formattedAuditTrail,
      pagination: {
        page,
        limit,
        total: totalAuditCount,
        totalPages: Math.ceil(totalAuditCount / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

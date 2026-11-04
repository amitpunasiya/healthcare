import { Response, NextFunction } from 'express';
import Settlement from '../models/Settlement';
import Booking from '../models/Booking';
import Payment from '../models/Payment';
import ProviderProfile from '../models/ProviderProfile';
import { AuthRequest } from '../middlewares/auth';
import { UserRole, SettlementStatus, PaymentStatus, PaymentMethod, PlatformSettlementStatus, BookingStatus } from '../constants/enums';
import { calculateCommission } from '../utils/commissionCalculator';
import crypto from 'crypto';
import { env } from '../config/env';
import {
  calculateProviderSettlementStatus,
  processPlatformSettlementPayment,
  RESTRICTION_REASON,
} from '../services/cashSettlementService';

// Helper: Generate Earning Ledger Entry when Booking is COMPLETED
export const createEarningLedgerRecord = async (bookingId: string) => {
  try {
    const booking = await Booking.findById(bookingId).populate('serviceCategoryId');
    if (!booking) return null;

    const entityUserId = booking.providerId || booking.assignedProviderId || booking.clinicId || booking.labId;
    if (!entityUserId) return null;

    let entityRole = UserRole.PROVIDER;
    if (booking.clinicId) entityRole = UserRole.CLINIC;
    else if (booking.labId) entityRole = UserRole.LAB;

    const payment = await Payment.findOne({ bookingId: booking._id });
    const plan = booking.bookingPlan || (booking as any).planType || booking.pricingRules?.plan || 'SINGLE';
    const perVisitAmount = booking.pricing?.perVisitPrice || booking.pricingRules?.customerPricePerVisit || booking.pricing?.totalAmount || 0;
    const grossAmount = perVisitAmount;

    // Secure category-wise commission calculation taking plan into account
    const categorySource = booking.serviceCategoryId || booking.serviceMode;
    const commResult = calculateCommission(categorySource, grossAmount, plan);

    // Respect existing stored booking pricing for historical integrity (including 0 commission from coupons)
    const platformFee = (booking.pricing?.platformCommission !== undefined && !booking.isRecurringParent)
      ? booking.pricing.platformCommission
      : commResult.platformCommission;
    const platformCommission = platformFee;
    const taxAmount = 0;
    const providerAmount = (booking.pricing?.providerAmount !== undefined && !booking.isRecurringParent)
      ? booking.pricing.providerAmount
      : commResult.providerAmount;
    const netEarning = providerAmount;

    const isCash = payment ? (payment.paymentMethod === PaymentMethod.CASH || payment.paymentMethod === PaymentMethod.CASH_OFFLINE) : false;

    const now = new Date();
    const cashRecordedAt = (payment && payment.paidAt) ? new Date(payment.paidAt) : now;
    const paymentDeadline = isCash ? new Date(cashRecordedAt.getTime() + 24 * 60 * 60 * 1000) : undefined;

    const cashCollectedByProvider = isCash ? grossAmount : 0;
    const platformPayableAmount = isCash ? platformFee : 0;
    const platformSettlementStatus = isCash ? PlatformSettlementStatus.DUE : PlatformSettlementStatus.NOT_APPLICABLE;

    const settlementId = `STL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const existing = await Settlement.findOne({ bookingId: booking._id });
    if (existing) {
      if (isCash && (existing.platformSettlementStatus === PlatformSettlementStatus.NOT_APPLICABLE || !existing.platformSettlementStatus)) {
        existing.paymentMethod = payment ? payment.paymentMethod : PaymentMethod.CASH;
        existing.cashCollectedByProvider = grossAmount;
        existing.platformPayableAmount = existing.platformFee || platformFee;
        existing.platformSettlementStatus = PlatformSettlementStatus.DUE;
        existing.cashRecordedAt = cashRecordedAt;
        existing.paymentDeadline = paymentDeadline;
        await existing.save();
        await calculateProviderSettlementStatus(entityUserId);
      }
      return existing;
    }

    const record = await Settlement.create({
      settlementId,
      bookingId: booking._id,
      paymentId: payment ? payment._id : booking._id,
      entityRole,
      entityUserId,
      grossAmount,
      platformFee,
      platformCommission,
      taxAmount,
      netEarning,
      providerAmount,
      bookingPlan: plan,
      perVisitAmount,
      perVisitCommission: platformFee,
      perVisitProviderEarning: providerAmount,
      commissionType: commResult.commissionType,
      commissionRate: commResult.commissionRate,
      commissionFixedAmount: commResult.commissionFixedAmount,
      categoryName: commResult.categoryName,
      categorySlug: commResult.categorySlug,
      paymentMethod: payment ? payment.paymentMethod : (isCash ? PaymentMethod.CASH : PaymentMethod.RAZORPAY),
      cashCollectedByProvider,
      platformPayableAmount,
      platformSettlementStatus,
      cashRecordedAt: isCash ? cashRecordedAt : undefined,
      paymentDeadline,
      status: SettlementStatus.PENDING,
    });

    // Update booking pricing with calculated commission metadata
    if (booking.pricing) {
      booking.pricing.platformFee = platformFee;
      booking.pricing.platformCommission = platformCommission;
      booking.pricing.providerAmount = providerAmount;
      booking.pricing.commissionType = commResult.commissionType;
      booking.pricing.commissionRate = commResult.commissionRate;
      booking.pricing.commissionFixedAmount = commResult.commissionFixedAmount;
      await booking.save();
    }

    if (isCash) {
      await calculateProviderSettlementStatus(entityUserId);
    }

    return record;
  } catch (error) {
    console.error('Failed to generate earning ledger record', error);
    return null;
  }
};

// 1. Get Provider / Clinic / Lab Own Earnings Dashboard
export const getMyEarnings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const entityUserId = req.user!.id;
    const role = req.user!.role;

    if (role !== UserRole.PROVIDER && role !== UserRole.CLINIC && role !== UserRole.LAB && role !== UserRole.ADMIN) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const filter: any = { entityUserId };
    const settlements = await Settlement.find(filter)
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'serviceId' },
          { path: 'serviceCategoryId' },
          { path: 'customerId', select: 'name phone email' },
        ],
      })
      .sort({ createdAt: -1 });

    const totalGross = settlements.reduce((acc, s) => acc + s.grossAmount, 0);
    const totalPlatformFee = settlements.reduce((acc, s) => acc + s.platformFee, 0);
    const totalNetEarnings = settlements.reduce((acc, s) => acc + s.netEarning, 0);

    const pendingSettlementAmount = settlements
      .filter((s) => s.status === SettlementStatus.PENDING)
      .reduce((acc, s) => acc + s.netEarning, 0);

    const settledAmount = settlements
      .filter((s) => s.status === SettlementStatus.SETTLED)
      .reduce((acc, s) => acc + s.netEarning, 0);

    // Cash Payment Platform Payables summary
    const statusSummary = await calculateProviderSettlementStatus(entityUserId);
    const cashSettlements = settlements.filter(s => s.platformSettlementStatus && s.platformSettlementStatus !== PlatformSettlementStatus.NOT_APPLICABLE);
    const totalPlatformFeePaid = cashSettlements
      .filter(s => s.platformSettlementStatus === PlatformSettlementStatus.PAID || s.platformSettlementStatus === PlatformSettlementStatus.VERIFIED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);
    const totalPlatformFeeSubmitted = cashSettlements
      .filter(s => s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    return res.json({
      success: true,
      summary: {
        totalGross,
        totalPlatformFee,
        totalNetEarnings,
        pendingSettlementAmount,
        settledAmount,
        totalBookings: settlements.length,
        totalCashCollected: statusSummary.totalCashCollected,
        totalPlatformFeeDue: statusSummary.totalPlatformDue,
        totalPlatformFeeSubmitted,
        totalPlatformFeePaid,
        overdueAmount: statusSummary.overdueAmount,
        overdueCount: statusSummary.overdueCount,
        earliestDeadline: statusSummary.earliestDeadline,
        remainingSeconds: statusSummary.remainingSeconds,
        isRestricted: statusSummary.isRestricted,
        paymentStatus: statusSummary.paymentStatus,
        restrictionReason: statusSummary.restrictionReason,
        cashBookingsCount: cashSettlements.length,
      },
      settlements,
    });
  } catch (error) {
    next(error);
  }
};

// 1B. Get Provider Cash Platform Payables Ledger
export const getMyCashPayables = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const entityUserId = req.user!.id;

    // Refresh provider's authoritative restriction & settlement calculations
    const statusSummary = await calculateProviderSettlementStatus(entityUserId);

    const filter: any = {
      entityUserId,
      platformSettlementStatus: {
        $in: [
          PlatformSettlementStatus.DUE,
          PlatformSettlementStatus.OVERDUE,
          PlatformSettlementStatus.SUBMITTED,
          PlatformSettlementStatus.VERIFIED,
          PlatformSettlementStatus.PAID,
          PlatformSettlementStatus.DISPUTED,
        ],
      },
    };

    const cashSettlements = await Settlement.find(filter)
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'serviceId', select: 'name' },
          { path: 'customerId', select: 'name phone email' },
        ],
      })
      .sort({ createdAt: -1 });

    const totalPlatformFeePaid = cashSettlements
      .filter((s) => s.platformSettlementStatus === PlatformSettlementStatus.PAID || s.platformSettlementStatus === PlatformSettlementStatus.VERIFIED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    const totalPlatformFeeSubmitted = cashSettlements
      .filter((s) => s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    return res.json({
      success: true,
      summary: {
        totalCashCollected: statusSummary.totalCashCollected,
        totalPlatformFeeDue: statusSummary.totalPlatformDue,
        totalPlatformFeePaid,
        totalPlatformFeeSubmitted,
        overdueAmount: statusSummary.overdueAmount,
        overdueCount: statusSummary.overdueCount,
        earliestDeadline: statusSummary.earliestDeadline,
        remainingSeconds: statusSummary.remainingSeconds,
        isRestricted: statusSummary.isRestricted,
        paymentStatus: statusSummary.paymentStatus,
        restrictionReason: statusSummary.restrictionReason,
        cashBookingsCount: cashSettlements.length,
        lastUpdated: new Date().toISOString(),
      },
      cashSettlements,
    });
  } catch (error) {
    next(error);
  }
};

// 1C. Provider / Admin: Pay or Claim Platform Amount Due
export const payPlatformFee = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const entityUserId = req.user!.id;
    const userRole = req.user!.role;
    const {
      txnReference,
      settlementIds,
      gateway,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    let isVerified = false;
    let verificationSource: 'ADMIN' | 'GATEWAY' | 'MANUAL_CLAIM' = 'MANUAL_CLAIM';

    // 1. Authorized Admin Direct Settlement / Verification
    if (userRole === UserRole.ADMIN) {
      isVerified = true;
      verificationSource = 'ADMIN';
    }
    // 2. Cryptographic Payment Gateway Verification (Razorpay)
    else if (gateway === 'RAZORPAY' && razorpay_order_id && razorpay_payment_id && razorpay_signature) {
      // Replay prevention: Check if razorpay_payment_id has already been recorded
      const existingPayment = await Settlement.findOne({
        platformPaymentTxnId: razorpay_payment_id,
        platformSettlementStatus: {
          $in: [PlatformSettlementStatus.PAID, PlatformSettlementStatus.VERIFIED],
        },
      });
      if (existingPayment) {
        return res.status(400).json({
          success: false,
          message: 'Replay detected: Razorpay payment ID has already been processed previously.',
        });
      }

      if (!env.RAZORPAY_KEY_SECRET) {
        return res.status(400).json({
          success: false,
          message: 'Payment gateway secret not configured on server.',
        });
      }

      // Order ownership and settlement association
      const associatedSettlements = await Settlement.find({
        entityUserId,
        platformOrderId: razorpay_order_id,
        platformSettlementStatus: {
          $in: [PlatformSettlementStatus.DUE, PlatformSettlementStatus.OVERDUE, PlatformSettlementStatus.SUBMITTED],
        },
      });

      if (associatedSettlements.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Payment verification failed: Razorpay order ID is not associated with any outstanding platform dues for this provider.',
        });
      }

      // Expected amount verification
      const expectedAmount = associatedSettlements.reduce(
        (sum, s) => sum + (s.platformPayableAmount ?? s.platformFee ?? 0),
        0
      );
      if (associatedSettlements[0].platformOrderAmount && associatedSettlements[0].platformOrderAmount !== expectedAmount) {
        return res.status(400).json({
          success: false,
          message: 'Payment verification failed: Order amount mismatch.',
        });
      }

      // Cryptographic HMAC-SHA256 signature verification
      const generatedSignature = crypto
        .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (generatedSignature !== razorpay_signature) {
        return res.status(400).json({
          success: false,
          message: 'Payment verification failed: Invalid Razorpay cryptographic signature.',
        });
      }

      isVerified = true;
      verificationSource = 'GATEWAY';
    }
    // 3. Unverified manual claim submitted by provider:
    // Arbitrary transaction reference alone is marked as SUBMITTED (Pending Admin Review),
    // and strictly does NOT falsely mark as paid or lift restrictions.

    let paymentResult = await processPlatformSettlementPayment({
      providerUserId: entityUserId,
      settlementIds,
      txnReference: razorpay_payment_id || txnReference,
      notes: isVerified
        ? `Platform fee verified and cleared via ${verificationSource} (Ref: ${razorpay_payment_id || txnReference || 'DIRECT'})`
        : `Payment reference submitted by provider; pending Admin verification (Ref: ${txnReference || 'UNVERIFIED'})`,
      isVerified,
      verificationSource,
    });

    // Fallback: If no settlement records exist yet, sync completed/paid cash bookings for this provider
    if (!paymentResult.success && paymentResult.count === 0) {
      const unlinkedBookings = await Booking.find({
        $or: [{ providerId: entityUserId }, { assignedProviderId: entityUserId }],
        status: { $in: [BookingStatus.COMPLETED, BookingStatus.PAID] },
        paymentStatus: PaymentStatus.PAID,
      });

      for (const b of unlinkedBookings) {
        await createEarningLedgerRecord(b._id.toString());
      }

      paymentResult = await processPlatformSettlementPayment({
        providerUserId: entityUserId,
        settlementIds,
        txnReference: razorpay_payment_id || txnReference,
        notes: isVerified
          ? `Platform fee verified and cleared via ${verificationSource} (Ref: ${razorpay_payment_id || txnReference || 'DIRECT'})`
          : `Payment reference submitted by provider; pending Admin verification (Ref: ${txnReference || 'UNVERIFIED'})`,
        isVerified,
        verificationSource,
      });
    }

    if (!paymentResult.success) {
      return res.status(400).json({
        success: false,
        message: paymentResult.message || 'No outstanding cash platform fee due found for payment.',
      });
    }

    return res.json({
      success: true,
      message: paymentResult.message,
      reference: paymentResult.reference,
      count: paymentResult.count,
      totalAmountPaid: paymentResult.totalAmountPaid,
      status: paymentResult.status,
      verified: paymentResult.verified,
      isRestricted: paymentResult.isRestricted,
      restored: paymentResult.restored,
      remainingOverdue: paymentResult.remainingOverdue,
      remainingDue: paymentResult.remainingDue,
    });
  } catch (error) {
    next(error);
  }
};

// 1D. Provider: Create Razorpay Order for Platform Fee Online Payment
export const createPlatformFeeOrder = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const entityUserId = req.user!.id;
    const { settlementIds } = req.body;

    const filter: any = {
      entityUserId,
      platformSettlementStatus: {
        $in: [PlatformSettlementStatus.DUE, PlatformSettlementStatus.OVERDUE, PlatformSettlementStatus.SUBMITTED],
      },
    };
    if (settlementIds && Array.isArray(settlementIds) && settlementIds.length > 0) {
      filter._id = { $in: settlementIds };
    }

    const settlements = await Settlement.find(filter);
    if (settlements.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No outstanding platform fee dues found to pay.',
      });
    }

    const totalAmount = settlements.reduce(
      (sum, s) => sum + (s.platformPayableAmount ?? s.platformFee ?? 0),
      0
    );

    if (totalAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'No outstanding platform fee dues found to pay.',
      });
    }

    const gatewayOrderId = `order_fee_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

    // Associate order ID, expected amount, and currency with the settlement records for verification
    for (const s of settlements) {
      s.platformOrderId = gatewayOrderId;
      s.platformOrderAmount = totalAmount;
      s.platformOrderCurrency = 'INR';
      await s.save();
    }

    return res.json({
      success: true,
      orderId: gatewayOrderId,
      amount: totalAmount * 100, // in paise for Razorpay
      currency: 'INR',
      keyId: env.RAZORPAY_KEY_ID || '',
      settlementIds: settlements.map((s) => s._id),
      totalDue: totalAmount,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Admin: Get Master Settlements Ledger
export const getAdminSettlements = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, entityRole } = req.query;

    const filter: any = {};
    if (status) filter.status = status;
    if (entityRole) filter.entityRole = entityRole;

    const settlements = await Settlement.find(filter)
      .populate('entityUserId', 'email phone role fullName carePulseId')
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'serviceId' },
          { path: 'serviceCategoryId' },
          { path: 'customerId', select: 'name phone email' },
        ],
      })
      .sort({ createdAt: -1 });

    const totalGross = settlements.reduce((acc, s) => acc + s.grossAmount, 0);
    const totalPlatformFees = settlements.reduce((acc, s) => acc + s.platformFee, 0);
    const totalNetPayable = settlements.reduce((acc, s) => acc + s.netEarning, 0);

    const pendingPayable = settlements
      .filter((s) => s.status === SettlementStatus.PENDING)
      .reduce((acc, s) => acc + s.netEarning, 0);

    const settledTotal = settlements
      .filter((s) => s.status === SettlementStatus.SETTLED)
      .reduce((acc, s) => acc + s.netEarning, 0);

    return res.json({
      success: true,
      summary: {
        totalGross,
        totalPlatformFees,
        totalNetPayable,
        pendingPayable,
        settledTotal,
        count: settlements.length,
      },
      settlements,
    });
  } catch (error) {
    next(error);
  }
};

// 2B. Admin: Get Provider Platform Payables Ledger (Cash Collections)
export const getAdminCashPayables = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status } = req.query;

    const filter: any = {
      platformSettlementStatus: { $ne: PlatformSettlementStatus.NOT_APPLICABLE },
    };

    if (status && status !== 'ALL') {
      filter.platformSettlementStatus = status;
    }

    const settlements = await Settlement.find(filter)
      .populate('entityUserId', 'fullName email phone role carePulseId isBlocked')
      .populate({
        path: 'bookingId',
        populate: [
          { path: 'serviceId', select: 'name' },
          { path: 'customerId', select: 'fullName name phone email' },
        ],
      })
      .sort({ createdAt: -1 });

    const userIds = settlements.map((s) => (s.entityUserId as any)?._id || s.entityUserId).filter(Boolean);
    const profiles = await ProviderProfile.find({ userId: { $in: userIds } }).select(
      'userId isCashSettlementOverdue cashSettlementRestrictedAt overdueSettlementCount earliestOverdueDeadline'
    );
    const profileMap = new Map<string, any>();
    profiles.forEach((p) => profileMap.set(p.userId.toString(), p));

    const enrichedSettlements = settlements.map((s) => {
      const sObj: any = s.toObject ? s.toObject() : { ...s };
      const uId = (sObj.entityUserId?._id || sObj.entityUserId)?.toString();
      const prof = profileMap.get(uId);
      sObj.isProviderRestricted = prof?.isCashSettlementOverdue || false;
      sObj.restrictedAt = prof?.cashSettlementRestrictedAt || null;
      sObj.overdueSettlementCount = prof?.overdueSettlementCount || 0;
      return sObj;
    });

    const totalCashCollectedAll = settlements.reduce((acc, s) => acc + (s.cashCollectedByProvider || 0), 0);
    const totalPlatformFeeDueAll = settlements
      .filter((s) =>
        s.platformSettlementStatus === PlatformSettlementStatus.DUE ||
        s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE ||
        s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED
      )
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    const totalPlatformFeeSubmittedAll = settlements
      .filter((s) => s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    const totalPlatformFeePaidAll = settlements
      .filter((s) => s.platformSettlementStatus === PlatformSettlementStatus.PAID || s.platformSettlementStatus === PlatformSettlementStatus.VERIFIED)
      .reduce((acc, s) => acc + (s.platformPayableAmount || 0), 0);

    return res.json({
      success: true,
      summary: {
        totalCashCollected: totalCashCollectedAll,
        totalPlatformFeeDue: totalPlatformFeeDueAll,
        totalPlatformFeeSubmitted: totalPlatformFeeSubmittedAll,
        totalPlatformFeePaid: totalPlatformFeePaidAll,
        count: settlements.length,
      },
      settlements: enrichedSettlements,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Admin: Process Settlement Payout (Online Bookings)
export const processSettlement = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { settlementId } = req.params;
    const { settlementReference, notes } = req.body;

    const record = await Settlement.findById(settlementId);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Settlement record not found' });
    }

    if (record.status === SettlementStatus.SETTLED) {
      return res.status(400).json({ success: false, message: 'Settlement record is already marked as SETTLED' });
    }

    record.status = SettlementStatus.SETTLED;
    record.settledAt = new Date();
    record.settlementReference = settlementReference || `TXN-SETTLE-${Date.now()}`;
    record.notes = notes;
    await record.save();

    return res.json({
      success: true,
      message: `Settlement of ₹${record.netEarning} marked as SETTLED successfully`,
      settlement: record,
    });
  } catch (error) {
    next(error);
  }
};

// 3B. Admin: Verify Cash Platform Settlement
export const adminVerifyCashSettlement = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { status, notes, txnReference } = req.body;

    const record = await Settlement.findById(id);
    if (!record) {
      return res.status(404).json({ success: false, message: 'Cash settlement record not found.' });
    }

    // Confirm settlement is an eligible cash platform due
    if (record.platformSettlementStatus === PlatformSettlementStatus.NOT_APPLICABLE) {
      return res.status(400).json({
        success: false,
        message: 'This settlement record is not a cash platform due and cannot be verified through this endpoint.',
      });
    }

    const newStatus = (status || PlatformSettlementStatus.PAID) as PlatformSettlementStatus;

    // Prevent duplicate approval and duplicate ledger updates
    if (
      (newStatus === PlatformSettlementStatus.PAID || newStatus === PlatformSettlementStatus.VERIFIED) &&
      (record.platformSettlementStatus === PlatformSettlementStatus.PAID || record.platformSettlementStatus === PlatformSettlementStatus.VERIFIED)
    ) {
      return res.status(400).json({
        success: false,
        message: 'This settlement has already been approved and marked as PAID/VERIFIED.',
        settlement: record,
      });
    }

    const now = new Date();
    record.platformSettlementStatus = newStatus;
    if (newStatus === PlatformSettlementStatus.PAID || newStatus === PlatformSettlementStatus.VERIFIED) {
      record.paidToPlatformAt = now;
      record.status = SettlementStatus.SETTLED;
      record.settledAt = now;
    }

    // Record the approving admin and verification timestamp in audit trail
    record.verifiedByAdminId = req.user!.id as any;
    record.verifiedAt = now;
    if (txnReference) record.platformPaymentTxnId = txnReference;
    record.notes = notes
      ? `${notes} (Approved by Admin: ${req.user!.id} at ${now.toISOString()})`
      : `Approved by Admin ${req.user!.id} at ${now.toISOString()}`;

    await record.save();

    // Recalculate and restore or update provider restriction status
    if (record.entityUserId) {
      await calculateProviderSettlementStatus(record.entityUserId.toString());
    }

    return res.json({
      success: true,
      message: `Cash platform payable updated to ${newStatus} successfully.`,
      settlement: record,
    });
  } catch (error) {
    next(error);
  }
};

// 7. Handle Razorpay Webhook Event for Platform Fee Settlements (Idempotent & Cryptographically Verified)
export const handleSettlementRazorpayWebhook = async (req: any, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string;
    if (!signature) {
      return res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header.' });
    }

    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      return res.status(400).json({ success: false, message: 'Razorpay webhook secret not configured on server.' });
    }

    // Exact raw body buffer or string for HMAC-SHA256 signature verification
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));

    const expectedSignature = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    const signatureBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const event = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const eventType = event.event;

    // Only process payment capture / order paid events
    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      return res.status(200).json({
        success: true,
        message: `Webhook event '${eventType}' acknowledged without action. Provider restriction remains unchanged.`,
      });
    }

    const paymentEntity = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;
    const amountInPaise = paymentEntity?.amount || orderEntity?.amount;
    const currency = (paymentEntity?.currency || orderEntity?.currency || 'INR').toUpperCase();
    const paymentCaptured = paymentEntity?.status === 'captured' || eventType === 'order.paid';

    if (!orderId || !paymentId) {
      return res.status(400).json({ success: false, message: 'Missing order_id or payment id in webhook payload.' });
    }

    // Never clear restrictions if payment failed or uncaptured
    if (!paymentCaptured) {
      return res.status(200).json({
        success: true,
        message: 'Payment not captured. Provider restriction remains unchanged.',
      });
    }

    // Idempotency: Check if this payment ID was already processed
    const alreadyProcessed = await Settlement.find({
      platformPaymentTxnId: paymentId,
      platformSettlementStatus: {
        $in: [PlatformSettlementStatus.PAID, PlatformSettlementStatus.VERIFIED],
      },
    });

    if (alreadyProcessed.length > 0) {
      return res.status(200).json({
        success: true,
        message: 'Webhook event already processed previously.',
        idempotent: true,
      });
    }

    // Order association: Find settlements linked to this order
    const associatedSettlements = await Settlement.find({
      platformOrderId: orderId,
    });

    if (associatedSettlements.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No settlements found associated with order ID ${orderId}.`,
      });
    }

    // Expected amount & currency validation
    const expectedAmountPaise = associatedSettlements.reduce((sum, s) => {
      const amt = s.platformOrderAmount ?? s.platformPayableAmount ?? s.platformFee ?? 0;
      return sum + Math.round(amt * 100);
    }, 0);

    if (amountInPaise !== expectedAmountPaise) {
      return res.status(400).json({
        success: false,
        message: `Webhook amount mismatch: received ${amountInPaise} paise, expected ${expectedAmountPaise} paise.`,
      });
    }

    const expectedCurrency = (associatedSettlements[0].platformOrderCurrency || 'INR').toUpperCase();
    if (currency !== expectedCurrency) {
      return res.status(400).json({
        success: false,
        message: `Webhook currency mismatch: received ${currency}, expected ${expectedCurrency}.`,
      });
    }

    const now = new Date();
    const providerIdsToRefresh = new Set<string>();

    for (const s of associatedSettlements) {
      s.platformSettlementStatus = PlatformSettlementStatus.PAID;
      s.status = SettlementStatus.SETTLED;
      s.platformPaymentTxnId = paymentId;
      s.paidToPlatformAt = now;
      s.settledAt = now;
      s.notes = `Verified & settled via Razorpay Webhook [${eventType}] (Txn: ${paymentId})`;
      await s.save();

      if (s.entityUserId) {
        providerIdsToRefresh.add(s.entityUserId.toString());
      }
    }

    // Refresh provider eligibility authoritatively
    for (const pId of providerIdsToRefresh) {
      await calculateProviderSettlementStatus(pId);
    }

    return res.status(200).json({
      success: true,
      message: `Successfully verified and settled ${associatedSettlements.length} settlement(s) via webhook.`,
      orderId,
      paymentId,
      settlementIds: associatedSettlements.map((s) => s._id),
    });
  } catch (error) {
    next(error);
  }
};


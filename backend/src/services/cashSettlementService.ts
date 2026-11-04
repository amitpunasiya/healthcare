import mongoose from 'mongoose';
import Settlement from '../models/Settlement';
import ProviderProfile from '../models/ProviderProfile';
import { PlatformSettlementStatus, SettlementStatus } from '../constants/enums';
import { createNotification } from './notificationService';
import { getSocketIO } from './socketService';

export const RESTRICTION_REASON =
  'Your platform cash settlement is overdue. Pay the outstanding amount to receive new booking requests again.';

export interface ProviderCashStatusSummary {
  isRestricted: boolean;
  totalPlatformDue: number;
  overdueAmount: number;
  overdueCount: number;
  totalCashCollected: number;
  earliestDeadline: Date | null;
  remainingSeconds: number;
  paymentStatus: 'PAID' | 'DUE' | 'OVERDUE';
  restrictionReason: string | null;
  activeDuesCount: number;
}

/**
 * Authoritatively calculates and updates the cash settlement status and restriction
 * for a specific healthcare provider.
 */
export const calculateProviderSettlementStatus = async (
  providerUserId: string | mongoose.Types.ObjectId
): Promise<ProviderCashStatusSummary> => {
  const pUserId = typeof providerUserId === 'string' ? providerUserId : providerUserId.toString();
  const now = new Date();

  // Find all unpaid cash settlements (DUE, OVERDUE, or SUBMITTED pending verification)
  const activeSettlements = await Settlement.find({
    entityUserId: pUserId,
    platformSettlementStatus: {
      $in: [
        PlatformSettlementStatus.DUE,
        PlatformSettlementStatus.OVERDUE,
        PlatformSettlementStatus.SUBMITTED,
      ],
    },
  });

  let overdueCount = 0;
  let overdueAmount = 0;
  let totalPlatformDue = 0;
  let earliestDeadline: Date | null = null;

  for (const s of activeSettlements) {
    const dueAmt = s.platformPayableAmount ?? s.platformFee ?? 0;
    totalPlatformDue += dueAmt;

    // Check 24-hour deadline expiration
    const isPastDeadline = s.paymentDeadline && new Date(s.paymentDeadline).getTime() <= now.getTime();

    if (isPastDeadline || s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE) {
      overdueCount++;
      overdueAmount += dueAmt;

      if (s.platformSettlementStatus === PlatformSettlementStatus.DUE) {
        s.platformSettlementStatus = PlatformSettlementStatus.OVERDUE;
        await s.save();
      }
    }

    if (s.paymentDeadline) {
      const dTime = new Date(s.paymentDeadline);
      if (!earliestDeadline || dTime < earliestDeadline) {
        earliestDeadline = dTime;
      }
    }
  }

  const isRestricted = overdueCount > 0;
  const paymentStatus: 'PAID' | 'DUE' | 'OVERDUE' = isRestricted
    ? 'OVERDUE'
    : totalPlatformDue > 0
    ? 'DUE'
    : 'PAID';

  let remainingSeconds = 0;
  if (earliestDeadline) {
    remainingSeconds = Math.max(0, Math.floor((earliestDeadline.getTime() - now.getTime()) / 1000));
  }

  // Update ProviderProfile restriction flags
  const providerProfile = await ProviderProfile.findOne({ userId: pUserId });
  if (providerProfile) {
    const wasRestricted = Boolean(providerProfile.isCashSettlementOverdue);

    providerProfile.isCashSettlementOverdue = isRestricted;
    providerProfile.overdueSettlementCount = overdueCount;
    providerProfile.earliestOverdueDeadline = earliestDeadline;
    providerProfile.cashSettlementRestrictionReason = isRestricted ? RESTRICTION_REASON : undefined;

    if (isRestricted && !wasRestricted) {
      providerProfile.cashSettlementRestrictedAt = now;
      // Trigger instant notifications and real-time socket events
      await notifyProviderRestricted(pUserId, overdueAmount);
    } else if (!isRestricted && wasRestricted) {
      providerProfile.cashSettlementRestrictedAt = null;
      // Trigger restoration notification
      await notifyProviderRestored(pUserId);
    }

    await providerProfile.save();
  }

  return {
    isRestricted,
    totalPlatformDue,
    overdueAmount,
    overdueCount,
    totalCashCollected: activeSettlements.reduce((sum, s) => sum + (s.cashCollectedByProvider || 0), 0),
    earliestDeadline,
    remainingSeconds,
    paymentStatus,
    restrictionReason: isRestricted ? RESTRICTION_REASON : null,
    activeDuesCount: activeSettlements.length,
  };
};

/**
 * Synchronous authoritative verification of whether a provider is restricted.
 * Checks both profile flags and actual un-settled overdue deadlines.
 */
export const isProviderRestrictedAuthoritative = async (
  providerUserId: string | mongoose.Types.ObjectId
): Promise<{ isRestricted: boolean; reason?: string; overdueAmount?: number }> => {
  const pUserId = typeof providerUserId === 'string' ? providerUserId : providerUserId.toString();
  const now = new Date();

  // Fast check on ProviderProfile
  const profile = await ProviderProfile.findOne({ userId: pUserId });
  if (profile && profile.isCashSettlementOverdue) {
    return {
      isRestricted: true,
      reason: RESTRICTION_REASON,
      overdueAmount: profile.overdueSettlementCount,
    };
  }

  // Authoritative fallback: verify if any settlement is past its 24-hour deadline
  const overdueSettlement = await Settlement.findOne({
    entityUserId: pUserId,
    platformSettlementStatus: {
      $in: [
        PlatformSettlementStatus.DUE,
        PlatformSettlementStatus.OVERDUE,
        PlatformSettlementStatus.SUBMITTED,
      ],
    },
    paymentDeadline: { $lte: now },
  });

  if (overdueSettlement) {
    // Synchronize profile restriction immediately
    await calculateProviderSettlementStatus(pUserId);
    return {
      isRestricted: true,
      reason: RESTRICTION_REASON,
      overdueAmount: overdueSettlement.platformPayableAmount ?? overdueSettlement.platformFee,
    };
  }

  return { isRestricted: false };
};

/**
 * Server-side payment processing for platform dues with idempotency.
 * Restores provider booking eligibility automatically if all overdue dues are settled.
 */
export const processPlatformSettlementPayment = async ({
  providerUserId,
  settlementIds,
  txnReference,
  notes,
  isVerified = false,
  verificationSource = 'MANUAL_CLAIM',
}: {
  providerUserId: string | mongoose.Types.ObjectId;
  settlementIds?: string[];
  txnReference?: string;
  notes?: string;
  isVerified?: boolean;
  verificationSource?: 'ADMIN' | 'GATEWAY' | 'MANUAL_CLAIM';
}) => {
  const pUserId = typeof providerUserId === 'string' ? providerUserId : providerUserId.toString();
  const ref = txnReference?.trim() || `PAY-PLATFORM-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Idempotency: Check if this transaction reference was already recorded as PAID or VERIFIED
  const alreadyProcessed = await Settlement.find({
    entityUserId: pUserId,
    platformPaymentTxnId: ref,
    platformSettlementStatus: {
      $in: [PlatformSettlementStatus.PAID, PlatformSettlementStatus.VERIFIED],
    },
  });

  if (alreadyProcessed.length > 0) {
    const freshStatus = await calculateProviderSettlementStatus(pUserId);
    return {
      success: true,
      alreadyProcessed: true,
      reference: ref,
      count: alreadyProcessed.length,
      totalAmountPaid: alreadyProcessed.reduce(
        (sum, s) => sum + (s.platformPayableAmount ?? s.platformFee ?? 0),
        0
      ),
      isRestricted: freshStatus.isRestricted,
      restored: !freshStatus.isRestricted,
      remainingOverdue: freshStatus.overdueAmount,
      remainingDue: freshStatus.totalPlatformDue,
      message: 'Payment already processed previously.',
    };
  }

  // Filter settlements to settle
  const filter: any = {
    entityUserId: pUserId,
    platformSettlementStatus: {
      $in: [PlatformSettlementStatus.DUE, PlatformSettlementStatus.OVERDUE, PlatformSettlementStatus.SUBMITTED],
    },
  };

  if (settlementIds && Array.isArray(settlementIds) && settlementIds.length > 0) {
    filter._id = { $in: settlementIds };
  }

  const settlementsToPay = await Settlement.find(filter);

  if (settlementsToPay.length === 0) {
    return {
      success: false,
      message: 'No outstanding platform fee dues found to pay.',
      totalAmountPaid: 0,
      count: 0,
    };
  }

  const now = new Date();
  let totalPaid = 0;

  for (const s of settlementsToPay) {
    const amt = s.platformPayableAmount ?? s.platformFee ?? 0;
    if (isVerified) {
      s.platformSettlementStatus = PlatformSettlementStatus.PAID;
      s.platformPaymentTxnId = ref;
      s.paidToPlatformAt = now;
      s.status = SettlementStatus.SETTLED;
      s.settledAt = now;
      s.notes = notes || `Platform commission verified & paid via ${verificationSource} (Ref: ${ref})`;
    } else {
      s.platformSettlementStatus = PlatformSettlementStatus.SUBMITTED;
      s.platformPaymentTxnId = ref;
      s.notes = notes || `Payment reference submitted by provider; pending Admin verification (Ref: ${ref})`;
    }
    await s.save();
    totalPaid += amt;
  }

  // Recalculate status to check if any other overdue dues remain
  const updatedStatus = await calculateProviderSettlementStatus(pUserId);

  if (isVerified) {
    return {
      success: true,
      reference: ref,
      count: settlementsToPay.length,
      totalAmountPaid: totalPaid,
      status: PlatformSettlementStatus.PAID,
      verified: true,
      isRestricted: updatedStatus.isRestricted,
      restored: !updatedStatus.isRestricted,
      remainingOverdue: updatedStatus.overdueAmount,
      remainingDue: updatedStatus.totalPlatformDue,
      message: updatedStatus.isRestricted
        ? `Payment of ₹${totalPaid} recorded. You still have ₹${updatedStatus.overdueAmount} in overdue platform dues.`
        : `Platform fee payment of ₹${totalPaid} verified successfully. Booking eligibility restored!`,
    };
  } else {
    return {
      success: true,
      reference: ref,
      count: settlementsToPay.length,
      totalAmountPaid: totalPaid,
      status: PlatformSettlementStatus.SUBMITTED,
      verified: false,
      isRestricted: updatedStatus.isRestricted,
      restored: false,
      remainingOverdue: updatedStatus.overdueAmount,
      remainingDue: updatedStatus.totalPlatformDue,
      message: `Payment reference ${ref} submitted successfully. Your submission is pending Admin verification. Booking restriction remains in effect until verified.`,
    };
  }
};

/**
 * Background Sweeper Job: Automatically inspects all active dues,
 * transitions expired 24-hour settlements to OVERDUE, and restricts providers.
 */
export const runCashDeadlineSweeper = async () => {
  const now = new Date();
  try {
    // 1. Find all DUE or SUBMITTED settlements where the 24-hour deadline has passed
    const expiredSettlements = await Settlement.find({
      platformSettlementStatus: { $in: [PlatformSettlementStatus.DUE, PlatformSettlementStatus.SUBMITTED] },
      paymentDeadline: { $lte: now },
    });

    const affectedProviderIds = new Set<string>();
    for (const s of expiredSettlements) {
      s.platformSettlementStatus = PlatformSettlementStatus.OVERDUE;
      await s.save();
      if (s.entityUserId) {
        affectedProviderIds.add(s.entityUserId.toString());
      }
    }

    // 2. Recalculate for each affected provider
    for (const pId of affectedProviderIds) {
      await calculateProviderSettlementStatus(pId);
    }

    // 3. Optional: Find settlements approaching deadline (e.g. within 2 hours) to send reminders
    const twoHoursFromNow = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const approachingSettlements = await Settlement.find({
      platformSettlementStatus: PlatformSettlementStatus.DUE,
      paymentDeadline: { $gt: now, $lte: twoHoursFromNow },
    });

    for (const s of approachingSettlements) {
      if (s.entityUserId && s.paymentDeadline) {
        const remainingMinutes = Math.max(1, Math.round((s.paymentDeadline.getTime() - now.getTime()) / 60000));
        await createNotification(
          s.entityUserId,
          'Payment Deadline Approaching',
          `You have a platform commission due of ₹${s.platformPayableAmount || s.platformFee}. Please pay within ${remainingMinutes} minutes to avoid booking restriction.`,
          'CASH_SETTLEMENT_REMINDER',
          s.bookingId
        );
      }
    }
  } catch (err) {
    console.error('[CashDeadlineSweeper Error]:', err);
  }
};

/**
 * Private Helper: Send real-time notification when provider is restricted
 */
const notifyProviderRestricted = async (providerUserId: string, overdueAmount: number) => {
  try {
    await createNotification(
      providerUserId,
      'Booking Requests Restricted',
      RESTRICTION_REASON,
      'CASH_SETTLEMENT_RESTRICTED'
    );

    const io = getSocketIO();
    if (io) {
      io.to(`user:${providerUserId}`).emit('cash_settlement:status_update', {
        isRestricted: true,
        overdueAmount,
        reason: RESTRICTION_REASON,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn('[notifyProviderRestricted warning]:', err);
  }
};

/**
 * Private Helper: Send real-time notification when provider eligibility is restored
 */
const notifyProviderRestored = async (providerUserId: string) => {
  try {
    await createNotification(
      providerUserId,
      'Booking Requests Restored',
      'Your platform cash settlements are up to date. You can now receive new patient booking requests again.',
      'CASH_SETTLEMENT_RESTORED'
    );

    const io = getSocketIO();
    if (io) {
      io.to(`user:${providerUserId}`).emit('cash_settlement:status_update', {
        isRestricted: false,
        overdueAmount: 0,
        message: 'Eligibility restored.',
        timestamp: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn('[notifyProviderRestored warning]:', err);
  }
};

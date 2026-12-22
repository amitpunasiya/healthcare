import { EntityRole, PaymentMethod, PaymentSource, PaymentStatus, PlatformSettlementStatus, PrismaClient, SettlementStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import crypto from 'crypto';

export function toNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export const CASH_SETTLEMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function calculateProviderSettlementStatus(prisma: PrismaClient, entityUserId: string) {
  const rows = await prisma.settlement.findMany({
    where: { entityUserId },
    orderBy: { createdAt: 'desc' },
  });

  const now = Date.now();
  let totalCashCollected = 0;
  let totalPlatformDue = 0;
  let totalPlatformSubmitted = 0;
  let totalPlatformVerified = 0;
  let totalPlatformPaid = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let earliestDeadlineDate: Date | null = null;

  for (const s of rows) {
    const cash = toNum(s.cashCollectedByProvider);
    const payable = toNum(s.platformPayableAmount);
    totalCashCollected += cash;

    if (payable <= 0 || s.platformSettlementStatus === PlatformSettlementStatus.NOT_APPLICABLE) {
      continue;
    }

    if (s.platformSettlementStatus === PlatformSettlementStatus.DUE || s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE) {
      totalPlatformDue += payable;
      const dl = s.paymentDeadline ? new Date(s.paymentDeadline) : null;
      if (dl && (!earliestDeadlineDate || dl.getTime() < earliestDeadlineDate.getTime())) {
        earliestDeadlineDate = dl;
      }
      if ((dl && dl.getTime() <= now) || s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE) {
        overdueAmount += payable;
        overdueCount += 1;
      }
    } else if (s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED) {
      totalPlatformSubmitted += payable;
    } else if (s.platformSettlementStatus === PlatformSettlementStatus.VERIFIED) {
      totalPlatformVerified += payable;
    } else if (s.platformSettlementStatus === PlatformSettlementStatus.PAID) {
      totalPlatformPaid += payable;
    }
  }

  const isRestricted = overdueCount > 0;
  const remainingSeconds = earliestDeadlineDate
    ? Math.max(0, Math.floor((earliestDeadlineDate.getTime() - now) / 1000))
    : null;

  let paymentStatus: string = 'CLEAR';
  if (overdueCount > 0) paymentStatus = 'OVERDUE';
  else if (totalPlatformDue > 0) paymentStatus = 'DUE';
  else if (totalPlatformSubmitted > 0) paymentStatus = 'SUBMITTED';
  else if (totalPlatformPaid > 0 || totalPlatformVerified > 0) paymentStatus = 'PAID';

  return {
    totalCashCollected,
    totalPlatformDue,
    totalPlatformSubmitted,
    totalPlatformVerified,
    totalPlatformPaid,
    overdueAmount,
    overdueCount,
    earliestDeadline: earliestDeadlineDate ? earliestDeadlineDate.toISOString() : null,
    remainingSeconds,
    isRestricted,
    paymentStatus,
    restrictionReason: isRestricted
      ? `Cash settlement of ₹${overdueAmount.toFixed(2)} is overdue (>24 hours). Please clear platform dues to continue accepting bookings.`
      : null,
    settlements: rows.map((s) => ({
      ...s,
      _id: s.id,
      grossAmount: toNum(s.grossAmount),
      platformFee: toNum(s.platformFee),
      platformCommission: toNum(s.platformCommission),
      netEarning: toNum(s.netEarning),
      providerAmount: toNum(s.providerAmount),
      cashCollectedByProvider: toNum(s.cashCollectedByProvider),
      platformPayableAmount: toNum(s.platformPayableAmount),
      commissionRate: toNum(s.commissionRate),
    })),
  };
}

export async function recordCompletedBookingSettlement(
  prisma: PrismaClient,
  input: {
    bookingId: string;
    customerId?: string;
    entityUserId: string;
    entityRole?: EntityRole;
    grossAmount: number;
    platformCommission: number;
    providerAmount: number;
    paymentMethod: PaymentMethod;
    cashCollected: boolean;
    paidAt?: Date | string | null;
  }
) {
  const isCash = input.cashCollected || input.paymentMethod === PaymentMethod.CASH || input.paymentMethod === PaymentMethod.CASH_OFFLINE;
  const now = new Date();

  const existingPayment = await prisma.payment.findFirst({
    where: { bookingId: input.bookingId },
    orderBy: { createdAt: 'desc' },
  });

  // Authoritative Cash Settlement Rule: 24h deadline anchored strictly to payment.paidAt
  const cashRecordedAt = existingPayment?.paidAt
    ? new Date(existingPayment.paidAt)
    : input.paidAt
      ? new Date(input.paidAt)
      : now;
  const deadline = isCash && input.platformCommission > 0
    ? new Date(cashRecordedAt.getTime() + CASH_SETTLEMENT_WINDOW_MS)
    : null;

  const existing = await prisma.settlement.findUnique({ where: { bookingId: input.bookingId } });
  if (existing) {
    if (
      isCash &&
      (existing.platformSettlementStatus === PlatformSettlementStatus.NOT_APPLICABLE ||
        !existing.cashRecordedAt ||
        Math.abs(new Date(existing.cashRecordedAt).getTime() - cashRecordedAt.getTime()) > 1000)
    ) {
      const updatedExisting = await prisma.settlement.update({
        where: { id: existing.id },
        data: {
          paymentMethod: PaymentMethod.CASH,
          cashCollectedByProvider: input.grossAmount,
          platformPayableAmount: toNum(existing.platformCommission) || input.platformCommission,
          platformSettlementStatus:
            (toNum(existing.platformCommission) || input.platformCommission) > 0
              ? PlatformSettlementStatus.DUE
              : PlatformSettlementStatus.NOT_APPLICABLE,
          cashRecordedAt,
          paymentDeadline: deadline,
          status: SettlementStatus.PENDING,
          settledAt: null,
        },
      });
      return { created: false, updated: true, settlement: updatedExisting };
    }
    return { created: false, settlement: existing };
  }

  const settlementId = `STL-${cashRecordedAt.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const created = await prisma.$transaction(async (tx) => {
    if (isCash && !existingPayment && input.customerId) {
      await tx.payment.create({
        data: {
          bookingId: input.bookingId,
          customerId: input.customerId,
          providerId: input.entityRole === EntityRole.PROVIDER ? input.entityUserId : null,
          clinicId: input.entityRole === EntityRole.CLINIC ? input.entityUserId : null,
          labId: input.entityRole === EntityRole.LAB ? input.entityUserId : null,
          amount: input.grossAmount,
          currency: 'INR',
          status: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.CASH,
          paymentSource: PaymentSource.MANUAL,
          paidAt: cashRecordedAt,
          baseFee: input.grossAmount,
          platformFee: input.platformCommission,
          platformCommission: input.platformCommission,
          providerAmount: input.providerAmount,
          totalAmount: input.grossAmount,
        },
      });
    }

    const stl = await tx.settlement.create({
      data: {
        settlementId,
        bookingId: input.bookingId,
        entityRole: input.entityRole || EntityRole.PROVIDER,
        entityUserId: input.entityUserId,
        grossAmount: input.grossAmount,
        platformFee: input.platformCommission,
        platformCommission: input.platformCommission,
        netEarning: input.providerAmount,
        providerAmount: input.providerAmount,
        paymentMethod: isCash ? PaymentMethod.CASH : input.paymentMethod,
        cashCollectedByProvider: isCash ? input.grossAmount : 0,
        platformPayableAmount: isCash ? input.platformCommission : 0,
        platformSettlementStatus:
          isCash && input.platformCommission > 0 ? PlatformSettlementStatus.DUE : PlatformSettlementStatus.NOT_APPLICABLE,
        cashRecordedAt: isCash ? cashRecordedAt : null,
        paymentDeadline: deadline,
        status: isCash ? SettlementStatus.PENDING : SettlementStatus.SETTLED,
        settledAt: isCash ? null : now,
      },
    });

    await writeOutboxEvent(tx, {
      eventType: 'settlement.recorded',
      aggregateId: stl.id,
      payload: {
        settlementId: stl.id,
        bookingId: input.bookingId,
        entityUserId: input.entityUserId,
        isCash,
        cashRecordedAt: isCash ? cashRecordedAt.toISOString() : null,
        platformPayableAmount: isCash ? input.platformCommission : 0,
        paymentDeadline: deadline?.toISOString() || null,
      },
    });

    return stl;
  });

  return { created: true, settlement: created };
}

/**
 * Transitions DUE cash settlements whose paymentDeadline <= now to OVERDUE,
 * writes PaymentAuditLog, and emits idempotent settlement.cash.status_changed outbox events.
 */
export async function sweepOverdueCashSettlements(prisma: PrismaClient): Promise<{ sweptCount: number; affectedProviders: string[] }> {
  const now = new Date();
  const expired = await prisma.settlement.findMany({
    where: {
      platformSettlementStatus: PlatformSettlementStatus.DUE,
      paymentDeadline: { lte: now },
      platformPayableAmount: { gt: 0 },
    },
    orderBy: { paymentDeadline: 'asc' },
    take: 200,
  });

  if (expired.length === 0) {
    return { sweptCount: 0, affectedProviders: [] };
  }

  const byProvider = new Map<string, typeof expired>();
  for (const row of expired) {
    const list = byProvider.get(row.entityUserId) || [];
    list.push(row);
    byProvider.set(row.entityUserId, list);
  }

  await prisma.$transaction(async (tx) => {
    await tx.settlement.updateMany({
      where: {
        id: { in: expired.map((e) => e.id) },
        platformSettlementStatus: PlatformSettlementStatus.DUE,
      },
      data: {
        platformSettlementStatus: PlatformSettlementStatus.OVERDUE,
      },
    });

    for (const [providerUserId, rows] of byProvider.entries()) {
      const overdueAmt = rows.reduce((s, r) => s + toNum(r.platformPayableAmount), 0);
      await tx.paymentAuditLog.create({
        data: {
          actorUserId: providerUserId,
          actorRole: 'SYSTEM',
          action: 'CASH_SETTLEMENT_OVERDUE_AUTO',
          entityType: 'Settlement',
          entityId: rows[0].id,
          reason: `Auto-marked ${rows.length} cash settlement(s) totaling ₹${overdueAmt.toFixed(2)} as OVERDUE (>24h from payment.paidAt)`,
          metadata: { settlementIds: rows.map((r) => r.id), overdueAmount: overdueAmt },
        },
      });

      await writeOutboxEvent(tx, {
        eventType: 'settlement.cash.status_changed',
        aggregateId: providerUserId,
        payload: {
          providerUserId,
          entityUserId: providerUserId,
          settlementIds: rows.map((r) => r.id),
          approved: false,
          isCashSettlementOverdue: true,
          overdueAmount: overdueAmt,
          triggeredAt: now.toISOString(),
        },
      });
    }
  });

  return { sweptCount: expired.length, affectedProviders: Array.from(byProvider.keys()) };
}

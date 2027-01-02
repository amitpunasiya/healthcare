import { PlatformSettlementStatus, PrismaClient, SettlementStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { PaymentAuthRequest } from '../middlewares/contextAuth';
import { calculateProviderSettlementStatus, toNum } from '../services/cashSettlementService';
import { UUID_REGEX, verifyRazorpayWebhookSignature } from '../utils/paymentUtils';

export class SettlementController {
  constructor(private readonly prisma: PrismaClient) {}

  getProviderSettlements = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const entityUserId = req.user!.id;
      const summary = await calculateProviderSettlementStatus(this.prisma, entityUserId);
      const rows = summary.settlements || [];
      const totalGross = rows.reduce((acc, s) => acc + toNum(s.grossAmount), 0);
      const totalPlatformFee = rows.reduce((acc, s) => acc + (toNum(s.platformFee) || toNum(s.platformCommission)), 0);
      const totalNetEarnings = rows.reduce((acc, s) => acc + (toNum(s.netEarning) || Math.max(0, toNum(s.grossAmount) - (toNum(s.platformFee) || toNum(s.platformCommission)))), 0);
      const settledAmount = rows
        .filter((s) => s.status === SettlementStatus.SETTLED && s.paymentMethod !== 'CASH')
        .reduce((acc, s) => acc + (toNum(s.netEarning) || toNum(s.grossAmount)), 0);
      const pendingSettlementAmount = rows
        .filter((s) => s.status === SettlementStatus.PENDING && s.paymentMethod !== 'CASH')
        .reduce((acc, s) => acc + (toNum(s.netEarning) || toNum(s.grossAmount)), 0);
      const totalPlatformFeeDue = toNum(summary.totalPlatformDue);

      return res.json({
        success: true,
        summary: {
          ...summary,
          totalGross,
          totalPlatformFee,
          totalNetEarnings,
          settledAmount,
          pendingSettlementAmount,
          totalPlatformFeeDue,
        },
        settlements: rows,
      });
    } catch (err) {
      return next(err);
    }
  };

  getSettlementSummary = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const entityUserId = req.user!.id;
      const summary = await calculateProviderSettlementStatus(this.prisma, entityUserId);
      return res.json({ success: true, summary });
    } catch (err) {
      return next(err);
    }
  };

  recordPlatformPayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const entityUserId = req.user!.id;
      const { settlementIds, transactionId, platformPaymentTxnId, paymentProofUrl } = req.body || {};
      const txnId = String(platformPaymentTxnId || transactionId || '').trim();
      if (!txnId || txnId.length < 4) {
        return res.status(400).json({ success: false, message: 'Valid transaction reference ID is required' });
      }

      // Idempotency guard: if this exact txnId was already submitted for this provider, return cleanly
      const alreadySubmitted = await this.prisma.settlement.findMany({
        where: { entityUserId, platformPaymentTxnId: txnId },
      });
      if (alreadySubmitted.length > 0) {
        return res.json({
          success: true,
          idempotent: true,
          message: 'Settlement payment already recorded under this transaction reference.',
          updatedCount: alreadySubmitted.length,
        });
      }

      const where: any = {
        entityUserId,
        platformSettlementStatus: { in: [PlatformSettlementStatus.DUE, PlatformSettlementStatus.OVERDUE] },
      };
      if (Array.isArray(settlementIds) && settlementIds.length > 0) {
        const validIds = settlementIds.filter((s: any) => UUID_REGEX.test(String(s)));
        if (validIds.length === 0) {
          return res.status(400).json({ success: false, message: 'No valid settlement UUIDs provided' });
        }
        where.id = { in: validIds };
      }

      const targets = await this.prisma.settlement.findMany({ where });
      if (targets.length === 0) {
        return res.status(400).json({ success: false, message: 'No pending cash dues found to settle' });
      }

      const now = new Date();
      const totalSubmitted = targets.reduce((s, r) => s + toNum(r.platformPayableAmount), 0);

      await this.prisma.$transaction(async (tx) => {
        await tx.settlement.updateMany({
          where: { id: { in: targets.map((t) => t.id) } },
          data: {
            platformSettlementStatus: PlatformSettlementStatus.SUBMITTED,
            platformPaymentTxnId: txnId,
            paidToPlatformAt: now,
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: entityUserId,
            actorRole: req.user!.role.toUpperCase(),
            action: 'CASH_SETTLEMENT_SUBMITTED',
            entityType: 'Settlement',
            entityId: targets[0].id,
            reason: `Submitted ₹${totalSubmitted} across ${targets.length} cash settlement(s) via ${txnId}`,
            metadata: { settlementIds: targets.map((t) => t.id), txnId, totalSubmitted },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'settlement.cash.submitted',
          aggregateId: entityUserId,
          payload: {
            entityUserId,
            txnId,
            settlementIds: targets.map((t) => t.id),
            totalSubmitted,
            submittedAt: now.toISOString(),
          },
        });
      });

      const refreshed = await calculateProviderSettlementStatus(this.prisma, entityUserId);
      return res.json({
        success: true,
        message: 'Platform dues submitted for admin verification',
        updatedCount: targets.length,
        totalSubmitted,
        summary: refreshed,
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminAllSettlements = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
      const where: any = {};
      if (status && status in PlatformSettlementStatus) {
        where.platformSettlementStatus = status as PlatformSettlementStatus;
      }
      const rows = await this.prisma.settlement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      return res.json({
        success: true,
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
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminCashSettlementOverview = async (_req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const cashRows = await this.prisma.settlement.findMany({
        where: { platformPayableAmount: { gt: 0 } },
        orderBy: { createdAt: 'desc' },
      });

      const byProvider = new Map<string, any>();
      const now = Date.now();
      for (const s of cashRows) {
        const entry = byProvider.get(s.entityUserId) || {
          entityUserId: s.entityUserId,
          entityRole: s.entityRole,
          totalDue: 0,
          overdueAmount: 0,
          submittedAmount: 0,
          verifiedAmount: 0,
          isRestricted: false,
        };
        const amt = toNum(s.platformPayableAmount);
        if (s.platformSettlementStatus === PlatformSettlementStatus.DUE || s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE) {
          entry.totalDue += amt;
          if (s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE || (s.paymentDeadline && s.paymentDeadline.getTime() <= now)) {
            entry.overdueAmount += amt;
            entry.isRestricted = true;
          }
        } else if (s.platformSettlementStatus === PlatformSettlementStatus.SUBMITTED) {
          entry.submittedAmount += amt;
        } else if (s.platformSettlementStatus === PlatformSettlementStatus.VERIFIED || s.platformSettlementStatus === PlatformSettlementStatus.PAID) {
          entry.verifiedAmount += amt;
        }
        byProvider.set(s.entityUserId, entry);
      }

      return res.json({
        success: true,
        providers: Array.from(byProvider.values()),
        totalCashSettlements: cashRows.length,
      });
    } catch (err) {
      return next(err);
    }
  };

  adminVerifySettlement = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid settlement UUID' });

      const existing = await this.prisma.settlement.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Settlement record not found' });

      const approve = req.body?.approved !== false && String(req.body?.status || 'VERIFIED').toUpperCase() !== 'REJECTED';
      const notes = req.body?.notes ? String(req.body.notes) : undefined;
      const now = new Date();
      const targetPlatformStatus = approve ? PlatformSettlementStatus.VERIFIED : PlatformSettlementStatus.DUE;

      const updated = await this.prisma.$transaction(async (tx) => {
        const st = await tx.settlement.update({
          where: { id },
          data: {
            platformSettlementStatus: targetPlatformStatus,
            status: approve ? SettlementStatus.SETTLED : SettlementStatus.PENDING,
            verifiedByAdminId: req.user!.id,
            verifiedAt: approve ? now : null,
            settledAt: approve ? now : null,
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: approve ? 'SETTLEMENT_VERIFIED' : 'SETTLEMENT_REJECTED',
            entityType: 'Settlement',
            entityId: st.id,
            reason: notes || (approve ? 'Admin verified cash settlement' : 'Admin rejected settlement proof'),
          },
        });

        return st;
      });

      // Recompute provider restriction state after admin verification and emit Outbox event
      const postSummary = await calculateProviderSettlementStatus(this.prisma, existing.entityUserId);
      await this.prisma.outboxEvent.create({
        data: {
          aggregateId: existing.entityUserId,
          eventType: 'settlement.cash.status_changed',
          payload: {
            providerUserId: existing.entityUserId,
            entityUserId: existing.entityUserId,
            settlementId: updated.id,
            approved: approve,
            isCashSettlementOverdue: postSummary.isRestricted,
            overdueAmount: postSummary.overdueAmount,
          },
        },
      });

      return res.json({
        success: true,
        message: approve ? 'Settlement verified and settled' : 'Settlement returned to due state',
        settlement: {
          ...updated,
          grossAmount: toNum(updated.grossAmount),
          platformCommission: toNum(updated.platformCommission),
          netEarning: toNum(updated.netEarning),
          platformPayableAmount: toNum(updated.platformPayableAmount),
        },
        providerRestrictionStatus: {
          isRestricted: postSummary.isRestricted,
          overdueAmount: postSummary.overdueAmount,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getInternalRestrictionStatus = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { providerUserId } = req.params;
      if (!UUID_REGEX.test(providerUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid providerUserId UUID' });
      }
      const summary = await calculateProviderSettlementStatus(this.prisma, providerUserId);
      return res.json({
        success: true,
        isRestricted: summary.isRestricted,
        restrictionReason: summary.restrictionReason,
        totalPlatformDue: summary.totalPlatformDue,
        overdueAmount: summary.overdueAmount,
        overdueCount: summary.overdueCount,
        earliestDeadline: summary.earliestDeadline,
        remainingSeconds: summary.remainingSeconds,
        paymentStatus: summary.paymentStatus,
      });
    } catch (err) {
      return next(err);
    }
  };

  getMonthlyEarnings = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const entityUserId = req.user!.id;
      const yearParam = req.query.year ? Number(req.query.year) : null;
      const rows = await this.prisma.settlement.findMany({
        where: { entityUserId },
        orderBy: { createdAt: 'desc' },
      });

      const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const byMonth = new Map<string, { month: string; gross: number; platformCommission: number; net: number; bookings: number }>();
      for (const r of rows) {
        const dt = r.createdAt || new Date();
        if (yearParam && Number.isFinite(yearParam) && dt.getFullYear() !== yearParam) continue;
        const key = dt.toISOString().slice(0, 7);
        const cur = byMonth.get(key) || { month: key, gross: 0, platformCommission: 0, net: 0, bookings: 0 };
        cur.gross += toNum(r.grossAmount);
        cur.platformCommission += toNum(r.platformFee) || toNum(r.platformCommission);
        cur.net += toNum(r.netEarning);
        cur.bookings += 1;
        byMonth.set(key, cur);
      }

      const monthlyBreakdown = Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
      const months = monthlyBreakdown.map((m) => {
        const mIdx = Math.max(0, Math.min(11, Number(m.month.slice(5, 7)) - 1));
        return {
          monthIndex: mIdx,
          monthName: MONTH_NAMES[mIdx] || m.month,
          totalBookings: m.bookings,
          totalServiceAmount: m.gross,
          platformFee: m.platformCommission,
          netEarnings: m.net,
        };
      });

      return res.json({
        success: true,
        year: yearParam || new Date().getFullYear(),
        months,
        monthlyBreakdown,
      });
    } catch (err) {
      return next(err);
    }
  };

  createPlatformFeeOrder = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const entityUserId = req.user!.id;
      const summary = await calculateProviderSettlementStatus(this.prisma, entityUserId);
      const amount = req.body?.amount != null ? Number(req.body.amount) : summary.totalPlatformDue;
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ success: false, message: 'No pending platform fee balance found.' });
      }
      const orderId = `order_stl_${Date.now()}`;
      return res.json({
        success: true,
        order: { id: orderId, amount: Math.round(amount * 100), currency: 'INR' },
        totalPlatformDue: summary.totalPlatformDue,
      });
    } catch (err) {
      return next(err);
    }
  };

  processSettlementPayout = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const settlementId = req.params.settlementId || req.params.id;
      if (!UUID_REGEX.test(settlementId)) {
        return res.status(400).json({ success: false, message: 'Invalid settlement UUID' });
      }
      const existing = await this.prisma.settlement.findUnique({ where: { id: settlementId } });
      if (!existing) return res.status(404).json({ success: false, message: 'Settlement record not found' });

      const now = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const st = await tx.settlement.update({
          where: { id: settlementId },
          data: {
            status: SettlementStatus.SETTLED,
            settledAt: now,
            verifiedByAdminId: req.user!.id,
            verifiedAt: now,
          },
        });
        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'ADMIN_SETTLEMENT_PROCESSED',
            entityType: 'Settlement',
            entityId: st.id,
            reason: req.body?.notes ? String(req.body.notes) : 'Admin processed settlement payout',
          },
        });
        return st;
      });
      return res.json({
        success: true,
        message: 'Settlement processed',
        settlement: {
          ...updated,
          _id: updated.id,
          grossAmount: toNum(updated.grossAmount),
          platformCommission: toNum(updated.platformCommission),
          netEarning: toNum(updated.netEarning),
          platformPayableAmount: toNum(updated.platformPayableAmount),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getInternalOwnerFinancials = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Invalid userId UUID' });
      }
      const summary = await calculateProviderSettlementStatus(this.prisma, userId);
      const rows = summary.settlements;
      const totalGross = rows.reduce((s, r) => s + r.grossAmount, 0);
      const totalCommission = rows.reduce((s, r) => s + r.platformCommission, 0);
      const totalNetEarnings = rows.reduce((s, r) => s + r.netEarning, 0);
      return res.json({
        success: true,
        financials: {
          totalGross,
          totalPlatformCommission: totalCommission,
          totalNetEarnings,
          totalPlatformDue: summary.totalPlatformDue,
          overdueAmount: summary.overdueAmount,
          isRestricted: summary.isRestricted,
          settlementsCount: rows.length,
        },
        settlements: rows,
      });
    } catch (err) {
      return next(err);
    }
  };

  handleSettlementWebhook = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const signature = String(req.headers['x-razorpay-signature'] || '').trim();
      if (!signature) {
        return res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header.' });
      }
      const rawBody = (req as any).rawBody
        ? (req as any).rawBody
        : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body || {});

      if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
        return res.status(400).json({ success: false, message: 'Invalid settlement webhook signature.' });
      }

      const event = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const eventType = String(event.event || '');
      if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
        return res.status(200).json({
          success: true,
          message: `Webhook event '${eventType}' acknowledged without settlement state change.`,
        });
      }

      const paymentEntity = event.payload?.payment?.entity;
      const orderEntity = event.payload?.order?.entity;
      const orderId = String(paymentEntity?.order_id || orderEntity?.id || '').trim();
      const paymentId = String(paymentEntity?.id || '').trim();
      const amountInPaise = Number(paymentEntity?.amount || orderEntity?.amount || 0);
      const currency = String(paymentEntity?.currency || orderEntity?.currency || 'INR').toUpperCase();
      const paymentCaptured = paymentEntity?.status === 'captured' || eventType === 'order.paid';

      if (!orderId || !paymentId) {
        return res.status(400).json({ success: false, message: 'Missing order_id or payment id in webhook payload.' });
      }
      if (!paymentCaptured) {
        return res.status(200).json({ success: true, message: 'Payment not captured; settlement unchanged.' });
      }

      const alreadyProcessed = await this.prisma.settlement.findMany({
        where: {
          platformPaymentTxnId: paymentId,
          platformSettlementStatus: { in: [PlatformSettlementStatus.PAID, PlatformSettlementStatus.VERIFIED] },
        },
      });
      if (alreadyProcessed.length > 0) {
        return res.status(200).json({
          success: true,
          idempotent: true,
          message: 'Settlement webhook event already processed previously.',
          settlementIds: alreadyProcessed.map((s) => s.id),
        });
      }

      const associated = await this.prisma.settlement.findMany({
        where: { platformOrderId: orderId },
      });
      if (associated.length === 0) {
        return res.status(404).json({
          success: false,
          message: `No settlements associated with order ID ${orderId}.`,
        });
      }

      const expectedPaise = associated.reduce((sum, s) => {
        const amt = toNum(s.platformOrderAmount) || toNum(s.platformPayableAmount) || toNum(s.platformFee);
        return sum + Math.round(amt * 100);
      }, 0);
      if (amountInPaise !== expectedPaise) {
        return res.status(400).json({
          success: false,
          message: `Webhook amount mismatch: received ${amountInPaise} paise, expected ${expectedPaise} paise.`,
        });
      }

      const expectedCurrency = String(associated[0].platformOrderCurrency || 'INR').toUpperCase();
      if (currency !== expectedCurrency) {
        return res.status(400).json({
          success: false,
          message: `Webhook currency mismatch: received ${currency}, expected ${expectedCurrency}.`,
        });
      }

      const now = new Date();
      const targetIds = associated.map((s) => s.id);
      const affectedProviders = Array.from(new Set(associated.map((s) => s.entityUserId).filter(Boolean)));

      await this.prisma.$transaction(async (tx) => {
        await tx.settlement.updateMany({
          where: { id: { in: targetIds } },
          data: {
            platformSettlementStatus: PlatformSettlementStatus.PAID,
            status: SettlementStatus.SETTLED,
            platformPaymentTxnId: paymentId,
            paidToPlatformAt: now,
            settledAt: now,
            notes: `Verified & settled via Razorpay Webhook [${eventType}] (Txn: ${paymentId})`,
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: affectedProviders[0] || associated[0].id,
            actorRole: 'SYSTEM_WEBHOOK',
            action: 'CASH_SETTLEMENT_WEBHOOK_VERIFIED',
            entityType: 'Settlement',
            entityId: targetIds[0],
            reason: `Webhook verified order ${orderId} (${paymentId}) across ${targetIds.length} settlement(s)`,
            metadata: { eventType, orderId, paymentId, settlementIds: targetIds, amountInPaise },
          },
        });

        for (const providerId of affectedProviders) {
          await writeOutboxEvent(tx, {
            eventType: 'settlement.cash.status_changed',
            aggregateId: providerId,
            payload: {
              providerUserId: providerId,
              orderId,
              paymentId,
              platformSettlementStatus: 'PAID',
              settledViaWebhook: true,
            },
          });
        }
      });

      const summaries = await Promise.all(
        affectedProviders.map((providerId) => calculateProviderSettlementStatus(this.prisma, providerId))
      );

      return res.status(200).json({
        success: true,
        message: `Successfully verified and settled ${associated.length} settlement(s) via webhook.`,
        orderId,
        paymentId,
        settlementIds: targetIds,
        providerStatuses: summaries.map((s) => ({
          isRestricted: s.isRestricted,
          overdueCount: s.overdueCount,
        })),
      });
    } catch (err) {
      return next(err);
    }
  };
}

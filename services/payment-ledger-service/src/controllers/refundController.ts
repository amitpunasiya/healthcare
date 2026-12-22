import crypto from 'crypto';
import { PaymentStatus, PrismaClient, RefundInitiator, RefundStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { PaymentAuthRequest } from '../middlewares/contextAuth';
import { toNum } from '../services/cashSettlementService';
import { serializeRefund, UUID_REGEX } from '../utils/paymentUtils';

export class RefundController {
  constructor(private readonly prisma: PrismaClient) {}

  initiateRefund = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId, paymentId, amount, reason, initiatedBy } = req.body || {};
      if ((!bookingId || !UUID_REGEX.test(String(bookingId))) && (!paymentId || !UUID_REGEX.test(String(paymentId)))) {
        return res.status(400).json({ success: false, message: 'Valid bookingId or paymentId UUID is required' });
      }

      const payment = await this.prisma.payment.findFirst({
        where: paymentId ? { id: String(paymentId) } : { bookingId: String(bookingId) },
        include: { refunds: true },
        orderBy: { createdAt: 'desc' },
      });

      if (!payment) {
        return res.status(404).json({ success: false, message: 'Paid payment record not found for refund' });
      }

      const role = req.user!.role.toUpperCase();
      if (role !== 'ADMIN' && payment.customerId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Not authorized to initiate refund for this payment' });
      }

      if (payment.status === PaymentStatus.PENDING || payment.status === PaymentStatus.FAILED) {
        return res.status(400).json({ success: false, message: 'Cannot refund an unpaid transaction' });
      }
      if (payment.status === PaymentStatus.REFUNDED) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_REFUND_BLOCKED',
          message: 'This payment has already been fully refunded.',
        });
      }

      const alreadyRefunded = (payment.refunds || [])
        .filter((r) => r.status === RefundStatus.PROCESSED || r.status === RefundStatus.PENDING)
        .reduce((s, r) => s + toNum(r.amount), 0);

      const paidTotal = toNum(payment.totalAmount);
      const remainingRefundable = Number(Math.max(0, paidTotal - alreadyRefunded).toFixed(2));
      const requestedAmount = amount !== undefined ? Number(amount) : remainingRefundable;

      if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Refund amount must be positive' });
      }
      if (requestedAmount > remainingRefundable) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_OR_EXCESS_REFUND_BLOCKED',
          message: `Refund exceeds remaining refundable balance (₹${remainingRefundable}).`,
        });
      }

      const initiatorRaw = String(initiatedBy || role).toUpperCase();
      const initiatorEnum = initiatorRaw in RefundInitiator ? (initiatorRaw as RefundInitiator) : RefundInitiator.ADMIN;
      const refundCode = `RFD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const fullRefund = alreadyRefunded + requestedAmount >= paidTotal;

      const created = await this.prisma.$transaction(async (tx) => {
        const r = await tx.refund.create({
          data: {
            refundId: refundCode,
            bookingId: payment.bookingId,
            paymentId: payment.id,
            customerId: payment.customerId,
            amount: requestedAmount,
            currency: payment.currency,
            status: RefundStatus.PROCESSED,
            reason: String(reason || 'Booking cancellation / dispute refund'),
            initiatedBy: initiatorEnum,
            initiatedByUserId: req.user!.id,
            gatewayRefundId: `rfnd_vtl_${crypto.randomBytes(6).toString('hex')}`,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: fullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: role,
            action: 'REFUND_PROCESSED',
            entityType: 'Refund',
            entityId: r.id,
            reason: `Processed ₹${requestedAmount} refund (${refundCode})`,
            metadata: { bookingId: payment.bookingId, fullRefund, requestedAmount },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'refund.processed',
          aggregateId: payment.bookingId,
          payload: {
            refundId: r.id,
            refundCode,
            bookingId: payment.bookingId,
            customerId: payment.customerId,
            amount: requestedAmount,
            fullRefund,
            reason: r.reason,
          },
        });

        return r;
      });

      return res.status(201).json({
        success: true,
        message: 'Refund processed successfully',
        refund: serializeRefund(created),
      });
    } catch (err) {
      return next(err);
    }
  };

  getRefundHistory = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      const { status, bookingId } = req.query;
      const where: any = role === 'ADMIN' ? {} : { customerId: req.user!.id };
      if (status && String(status).toUpperCase() in RefundStatus) {
        where.status = String(status).toUpperCase() as RefundStatus;
      }
      if (bookingId && UUID_REGEX.test(String(bookingId))) {
        where.bookingId = String(bookingId);
      }

      const refunds = await this.prisma.refund.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, count: refunds.length, refunds: refunds.map((r) => serializeRefund(r)) });
    } catch (err) {
      return next(err);
    }
  };

  retryRefund = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { refundId } = req.params;
      if (!UUID_REGEX.test(refundId)) {
        return res.status(400).json({ success: false, message: 'Invalid refundId UUID' });
      }

      const existing = await this.prisma.refund.findUnique({ where: { id: refundId } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Refund record not found' });
      }
      if (existing.status === RefundStatus.PROCESSED) {
        return res.status(400).json({ success: false, message: 'Refund has already been processed.' });
      }

      const payment = await this.prisma.payment.findUnique({ where: { id: existing.paymentId } });
      const gatewayRefundId = existing.gatewayRefundId || `rfnd_retry_${crypto.randomBytes(6).toString('hex')}`;

      const updated = await this.prisma.$transaction(async (tx) => {
        const r = await tx.refund.update({
          where: { id: existing.id },
          data: {
            status: RefundStatus.PROCESSED,
            gatewayRefundId,
            failureReason: null,
          },
        });

        if (payment) {
          const allProcessed = await tx.refund.findMany({
            where: { paymentId: payment.id, status: RefundStatus.PROCESSED },
          });
          const totalRefunded = allProcessed.reduce((s, x) => s + toNum(x.amount), 0);
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: totalRefunded >= toNum(payment.totalAmount) ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
            },
          });
        }

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'REFUND_RETRY_PROCESSED',
            entityType: 'Refund',
            entityId: r.id,
            reason: `Admin retried refund ${r.refundId} -> PROCESSED`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'refund.processed',
          aggregateId: r.bookingId,
          payload: {
            refundId: r.id,
            refundCode: r.refundId,
            bookingId: r.bookingId,
            customerId: r.customerId,
            amount: toNum(r.amount),
            retried: true,
          },
        });

        return r;
      });

      return res.json({
        success: true,
        message: 'Refund retry processed successfully',
        refund: serializeRefund(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  getRefundStatus = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      if (!UUID_REGEX.test(bookingId)) return res.status(400).json({ success: false, message: 'Invalid bookingId UUID' });
      const refunds = await this.prisma.refund.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'desc' },
      });
      if (refunds.length > 0 && req.user!.role.toUpperCase() !== 'ADMIN' && refunds[0].customerId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
      return res.json({
        success: true,
        refunds: refunds.map((r) => serializeRefund(r)),
      });
    } catch (err) {
      return next(err);
    }
  };
}

import { PaymentStatus, PrismaClient, RefundInitiator, RefundStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import crypto from 'crypto';
import { NextFunction, Response } from 'express';
import { paymentConfig } from '../config';
import { PaymentAuthRequest } from '../middlewares/contextAuth';
import { toNum } from '../services/cashSettlementService';
import { callInternalJson, fetchInternalBooking, serializeRefund, UUID_REGEX } from '../utils/paymentUtils';

export class CancellationController {
  constructor(private readonly prisma: PrismaClient) {}

  private async getDefaultPolicy() {
    let policy = await this.prisma.cancellationPolicy.findFirst({ where: { isDefault: true } });
    if (!policy) {
      policy = await this.prisma.cancellationPolicy.create({
        data: {
          policyName: 'Vitlojas Standard Healthcare Cancellation Policy',
          fullRefundHoursBefore: 24,
          partialRefundHoursBefore: 4,
          partialRefundPercentage: 50,
          lateCancellationPercentage: 25,
          providerCancellationRefundPercentage: 100,
          isDefault: true,
        },
      });
    }
    return policy;
  }

  private computeRefundQuote(booking: any, policy: any, cancelledByRole: string) {
    const total = toNum(booking.totalAmount);
    const notYetAccepted = !booking.providerId && !booking.assignedProviderId && ['REQUESTED', 'SEARCHING', 'PENDING'].includes(booking.status);

    if (cancelledByRole === 'PROVIDER' || cancelledByRole === 'LAB' || cancelledByRole === 'ADMIN' || notYetAccepted) {
      return {
        refundPercentage: 100,
        cancellationCharge: 0,
        refundAmount: total,
        ruleApplied: notYetAccepted ? 'BEFORE_ACCEPTANCE_FREE_CANCELLATION' : 'PROVIDER_OR_ADMIN_CANCELLATION_FULL_REFUND',
      };
    }

    const scheduledIso = `${booking.bookingDate}T${String(booking.startTime || '09:00').slice(0, 5)}:00+05:30`;
    const scheduledMs = new Date(scheduledIso).getTime();
    const hoursBefore = Number.isFinite(scheduledMs) ? (scheduledMs - Date.now()) / (1000 * 60 * 60) : 24;

    if (hoursBefore >= policy.fullRefundHoursBefore) {
      return {
        refundPercentage: 100,
        cancellationCharge: 0,
        refundAmount: total,
        ruleApplied: 'FULL_REFUND_WINDOW',
      };
    }
    if (hoursBefore >= policy.partialRefundHoursBefore) {
      const pct = policy.partialRefundPercentage;
      const refundAmount = Number(((total * pct) / 100).toFixed(2));
      return {
        refundPercentage: pct,
        cancellationCharge: Number((total - refundAmount).toFixed(2)),
        refundAmount,
        ruleApplied: 'PARTIAL_REFUND_WINDOW',
      };
    }
    const latePct = policy.lateCancellationPercentage;
    const refundAmount = Number(((total * latePct) / 100).toFixed(2));
    return {
      refundPercentage: latePct,
      cancellationCharge: Number((total - refundAmount).toFixed(2)),
      refundAmount,
      ruleApplied: 'LATE_CANCELLATION_WINDOW',
    };
  }

  previewCancellation = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });
      const bRes = await fetchInternalBooking(id);
      if (!bRes.ok || !bRes.data?.booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }
      const booking = bRes.data.booking;
      const role = req.user!.role.toUpperCase();
      if (role !== 'ADMIN' && booking.customerId !== req.user!.id && booking.providerId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      if (role === 'CUSTOMER' && booking.providerArrivedAt) {
        return res.json({
          success: true,
          canCancelNormally: false,
          code: 'PROVIDER_ARRIVED_USE_DISPUTE',
          message: 'Provider has arrived. Normal cancellation is disabled; please use Complaint & Dispute.',
        });
      }

      const policy = await this.getDefaultPolicy();
      const quote = this.computeRefundQuote(booking, policy, role);
      return res.json({
        success: true,
        canCancelNormally: true,
        paymentStatus: booking.paymentStatus,
        expectedProcessingTime: '3-5 business days to original payment method',
        ...quote,
      });
    } catch (err) {
      return next(err);
    }
  };

  cancelBookingWithRefund = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const reason = String(req.body?.reason || 'Cancelled via cancellation flow');
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid booking UUID' });

      const role = req.user!.role.toUpperCase();
      // Execute authoritative cancellation check in booking-dispatch-service forwarding user identity
      const cancelRes = await callInternalJson<{ success: boolean; booking?: any; code?: string; message?: string }>(
        `${paymentConfig.bookingServiceUrl}/api/v1/bookings/${encodeURIComponent(id)}/cancel`,
        {
          method: 'POST',
          headers: {
            'x-user-id': req.user!.id,
            'x-user-role': role,
          },
          body: JSON.stringify({ reason }),
        }
      );

      if (!cancelRes.ok || !cancelRes.data?.booking) {
        return res.status(cancelRes.status || 400).json({
          success: false,
          code: cancelRes.data?.code,
          message: cancelRes.data?.message || 'Unable to cancel booking',
        });
      }

      const booking = cancelRes.data.booking;
      const payment = await this.prisma.payment.findFirst({
        where: { bookingId: id, status: { in: [PaymentStatus.PAID, PaymentStatus.PARTIALLY_REFUNDED] } },
        include: { refunds: true },
      });

      if (!payment) {
        return res.json({
          success: true,
          message: 'Booking cancelled (no online payment to refund)',
          booking,
          refund: null,
        });
      }

      const existingProcessed = (payment.refunds || []).find((r) => r.status === RefundStatus.PROCESSED);
      if (existingProcessed) {
        return res.json({
          success: true,
          idempotent: true,
          message: 'Booking cancelled and existing refund preserved',
          booking,
          refund: serializeRefund(existingProcessed),
        });
      }

      const policy = await this.getDefaultPolicy();
      const quote = this.computeRefundQuote(booking, policy, role);
      if (quote.refundAmount <= 0) {
        return res.json({
          success: true,
          message: 'Booking cancelled with ₹0 refund per policy',
          booking,
          cancellationCharge: quote.cancellationCharge,
          refund: null,
        });
      }

      const refundCode = `RFD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const initiator = role in RefundInitiator ? (role as RefundInitiator) : RefundInitiator.CUSTOMER;
      const fullRefund = quote.refundAmount >= toNum(payment.totalAmount);

      const refund = await this.prisma.$transaction(async (tx) => {
        const r = await tx.refund.create({
          data: {
            refundId: refundCode,
            bookingId: id,
            paymentId: payment.id,
            customerId: payment.customerId,
            amount: quote.refundAmount,
            currency: payment.currency,
            status: RefundStatus.PROCESSED,
            reason,
            initiatedBy: initiator,
            initiatedByUserId: req.user!.id,
            gatewayRefundId: `rfnd_vtl_${crypto.randomBytes(6).toString('hex')}`,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: { status: fullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED },
        });

        await writeOutboxEvent(tx, {
          eventType: 'refund.processed',
          aggregateId: id,
          payload: {
            refundId: r.id,
            refundCode,
            bookingId: id,
            customerId: payment.customerId,
            amount: quote.refundAmount,
            fullRefund,
            reason,
          },
        });

        return r;
      });

      return res.json({
        success: true,
        message: 'Booking cancelled and refund processed',
        booking,
        cancellationCharge: quote.cancellationCharge,
        ruleApplied: quote.ruleApplied,
        refund: serializeRefund(refund),
      });
    } catch (err) {
      return next(err);
    }
  };
}

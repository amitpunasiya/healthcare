import crypto from 'crypto';
import { EntityRole, PaymentMethod, PaymentSource, PaymentStatus, PlatformSettlementStatus, PrismaClient, SettlementStatus } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { paymentConfig } from '../config';
import { PaymentAuthRequest } from '../middlewares/contextAuth';
import { recordCompletedBookingSettlement, toNum } from '../services/cashSettlementService';
import {
  fetchInternalBooking,
  notifyBookingPaymentPaid,
  serializePayment,
  UUID_REGEX,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/paymentUtils';

export class PaymentController {
  constructor(private readonly prisma: PrismaClient) {}

  private async ensureOnlineSettlementTx(tx: any, pay: any, paidAt: Date) {
    const existingSettlement = await tx.settlement.findUnique({ where: { bookingId: pay.bookingId } });
    if (existingSettlement) return;
    const beneficiaryUserId = pay.providerId || pay.labId || pay.clinicId || pay.customerId;
    const entityRole: EntityRole = pay.labId
      ? EntityRole.LAB
      : pay.clinicId
        ? EntityRole.CLINIC
        : EntityRole.PROVIDER;
    await tx.settlement.create({
      data: {
        settlementId: `STL-${paidAt.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        bookingId: pay.bookingId,
        entityRole,
        entityUserId: beneficiaryUserId,
        grossAmount: pay.totalAmount,
        platformFee: pay.platformFee,
        platformCommission: pay.platformCommission,
        netEarning: pay.providerAmount,
        providerAmount: pay.providerAmount,
        paymentMethod: pay.paymentMethod,
        cashCollectedByProvider: 0,
        platformPayableAmount: 0,
        platformSettlementStatus: PlatformSettlementStatus.NOT_APPLICABLE,
        status: SettlementStatus.SETTLED,
        settledAt: paidAt,
      },
    });
  }

  initiatePayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId, paymentMethod } = req.body || {};
      if (!bookingId || !UUID_REGEX.test(String(bookingId))) {
        return res.status(400).json({ success: false, message: 'Valid bookingId UUID is required' });
      }

      const bRes = await fetchInternalBooking(String(bookingId));
      if (!bRes.ok || !bRes.data?.booking) {
        return res.status(bRes.status === 404 ? 404 : 503).json({
          success: false,
          message: bRes.data?.message || 'Unable to verify booking details',
        });
      }
      const booking = bRes.data.booking;
      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const isParticipant =
        role === 'ADMIN' ||
        booking.customerId === userId ||
        booking.assignedProviderId === userId ||
        booking.providerId === userId ||
        booking.labOwnerUserId === userId ||
        booking.clinicId === userId;
      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Only the booking customer or assigned provider can initiate payment' });
      }

      if (booking.paymentStatus === 'PAID') {
        return res.status(400).json({ success: false, message: 'Booking is already paid' });
      }

      // Preserve rule: Home-visit online payment takes place after service completion unless explicitly pre-paying or lab/clinic
      const isHomeVisit = booking.serviceMode === 'HOME_VISIT';
      const postServiceStatuses = ['IN_PROGRESS', 'PAYMENT_PENDING', 'COMPLETED', 'SAMPLE_COLLECTED', 'REPORTS_PENDING'];
      if (isHomeVisit && !req.body?.allowPrepay && !postServiceStatuses.includes(booking.status)) {
        return res.status(400).json({
          success: false,
          code: 'HOME_VISIT_POST_SERVICE_PAYMENT',
          message: `Online payment for home-visit services opens after service starts/completes (current status: ${booking.status}).`,
        });
      }

      const amount = toNum(booking.totalAmount);
      if (amount <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid payable amount for payment initiation' });
      }

      let gatewayOrderId = `order_vtl_${crypto.randomBytes(8).toString('hex')}`;
      // Razorpay removed (Item 1): online payments use dynamic UPI QR + UTR admin verification.
      const setting = await this.prisma.paymentSetting.upsert({
        where: { id: 'default' },
        create: { id: 'default', upiId: 'vitlojas@upi', merchantName: 'Vitlojas Healthcare' },
        update: {},
      });
      const reference = booking.bookingNumber || booking.id;
      const upiUri = `upi://pay?pa=${encodeURIComponent(setting.upiId)}&pn=${encodeURIComponent(setting.merchantName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(reference)}`;

      const payment = await this.prisma.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            bookingId: booking.id,
            customerId: booking.customerId,
            providerId: booking.assignedProviderId || booking.providerId || null,
            clinicId: booking.clinicId || null,
            labId: booking.labId || null,
            gatewayOrderId,
            amount,
            currency: 'INR',
            status: PaymentStatus.PENDING,
            paymentMethod: PaymentMethod.UPI,
            paymentSource: booking.bookingSource === 'MANUAL' ? PaymentSource.MANUAL : PaymentSource.ONLINE,
            baseFee: toNum(booking.baseFee),
            homeCollectionFee: toNum(booking.homeCollectionFee),
            platformFee: toNum(booking.platformFee),
            platformCommission: toNum(booking.platformCommission),
            providerAmount: toNum(booking.providerAmount),
            commissionType: booking.commissionType || 'PERCENTAGE',
            commissionRate: toNum(booking.commissionRate),
            discountFee: toNum(booking.discountFee),
            totalAmount: amount,
            upiId: setting.upiId,
            upiQrUri: upiUri,
            upiVerificationStatus: 'NONE',
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: role,
            action: 'UPI_PAYMENT_INITIATED',
            entityType: 'Payment',
            entityId: created.id,
            reason: `UPI QR generated for booking ${reference} (₹${amount.toFixed(2)})`,
            metadata: { bookingId: booking.id, gatewayOrderId, amount, upiId: setting.upiId },
          },
        });

        return created;
      });

      return res.status(201).json({
        success: true,
        payment: serializePayment(payment),
        upi: {
          upiId: setting.upiId,
          merchantName: setting.merchantName,
          amount,
          currency: 'INR',
          upiUri,
          reference,
        },
        bank: {
          accountName: process.env.VITLOJAS_BANK_ACCOUNT_NAME || setting.merchantName || 'Vitlojas Healthcare',
          accountNumber: process.env.VITLOJAS_BANK_ACCOUNT_NUMBER || 'Configure in Admin / env',
          ifscCode: process.env.VITLOJAS_BANK_IFSC || 'Configure in Admin / env',
          bankName: process.env.VITLOJAS_BANK_NAME || 'Vitlojas Business Bank Account',
          reference,
          amount,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  getUpiConfig = async (_req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const setting = await this.prisma.paymentSetting.upsert({
        where: { id: 'default' },
        create: { id: 'default', upiId: 'vitlojas@upi', merchantName: 'Vitlojas Healthcare' },
        update: {},
      });
      return res.json({ success: true, config: setting });
    } catch (err) {
      return next(err);
    }
  };

  updateUpiConfig = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const upiId = String(req.body?.upiId || '').trim();
      const merchantName = String(req.body?.merchantName || 'Vitlojas Healthcare').trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(upiId)) {
        return res.status(400).json({ success: false, message: 'Enter a valid UPI ID (e.g., vitlojas@upi).' });
      }
      const updated = await this.prisma.paymentSetting.upsert({
        where: { id: 'default' },
        create: { id: 'default', upiId, merchantName, updatedByAdminId: req.user!.id },
        update: { upiId, merchantName, updatedByAdminId: req.user!.id },
      });
      return res.json({ success: true, message: 'Business UPI settings updated.', config: updated });
    } catch (err) {
      return next(err);
    }
  };

  initiateUpiPayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    return this.initiatePayment(req, res, next);
  };

  submitUpiUtr = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { paymentId, bookingId, utrNumber } = req.body || {};
      const cleanUtr = String(utrNumber || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{8,22}$/.test(cleanUtr)) {
        return res.status(400).json({ success: false, message: 'Enter a valid UTR / UPI Reference Number (8–22 alphanumeric characters).' });
      }

      const targetPayment = paymentId && UUID_REGEX.test(String(paymentId))
        ? await this.prisma.payment.findUnique({ where: { id: String(paymentId) } })
        : bookingId && UUID_REGEX.test(String(bookingId))
          ? await this.prisma.payment.findFirst({ where: { bookingId: String(bookingId) }, orderBy: { createdAt: 'desc' } })
          : null;

      if (!targetPayment) {
        return res.status(404).json({ success: false, message: 'Payment record not found. Generate the UPI QR first.' });
      }

      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const isParticipant =
        role === 'ADMIN' ||
        targetPayment.customerId === userId ||
        targetPayment.providerId === userId ||
        targetPayment.labId === userId ||
        targetPayment.clinicId === userId;
      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Only the booking patient or assigned provider can submit the UTR.' });
      }
      if (targetPayment.status === PaymentStatus.PAID) {
        return res.status(400).json({ success: false, message: 'Payment is already verified and paid.' });
      }

      const rawMethod = String(req.body?.paymentMethod || 'UPI').toUpperCase();
      const resolvedMethod = rawMethod === 'BANK' || rawMethod === 'BANK_TRANSFER' ? PaymentMethod.BANK_TRANSFER : PaymentMethod.UPI;

      const dup = await this.prisma.payment.findFirst({
        where: { utrNumber: cleanUtr, id: { not: targetPayment.id } },
      });
      if (dup) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_UTR',
          message: 'This UTR / UPI reference number has already been submitted for another payment.',
        });
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.payment.update({
          where: { id: targetPayment.id },
          data: {
            utrNumber: cleanUtr,
            paymentMethod: resolvedMethod,
            status: PaymentStatus.PROCESSING,
            upiVerificationStatus: 'PENDING_VERIFICATION',
            verificationNote: 'Verification pending — awaiting admin bank statement check',
          },
        });
        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: role,
            action: 'UPI_UTR_SUBMITTED',
            entityType: 'Payment',
            entityId: saved.id,
            reason: `UTR ${cleanUtr} submitted; marked PENDING_VERIFICATION`,
            metadata: { bookingId: saved.bookingId, utrNumber: cleanUtr },
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'payment.upi_utr_submitted',
          aggregateId: saved.id,
          payload: { paymentId: saved.id, bookingId: saved.bookingId, utrNumber: cleanUtr, amount: toNum(saved.totalAmount) },
        });
        return saved;
      });

      return res.json({
        success: true,
        message: 'UTR submitted. Status: Verification pending until confirmed by Admin.',
        payment: serializePayment(updated),
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_UTR',
          message: 'This UTR / UPI reference number has already been submitted.',
        });
      }
      return next(err);
    }
  };

  getPendingUpiPayments = async (_req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const rows = await this.prisma.payment.findMany({
        where: { upiVerificationStatus: 'PENDING_VERIFICATION' },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      });
      return res.json({ success: true, count: rows.length, payments: rows.map(serializePayment) });
    } catch (err) {
      return next(err);
    }
  };

  verifyUpiPayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const decision = String(req.body?.decision || req.body?.status || '').toUpperCase();
      const note = String(req.body?.note || req.body?.rejectionReason || '').trim();
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Valid payment UUID required.' });
      if (!['APPROVED', 'REJECTED'].includes(decision)) {
        return res.status(400).json({ success: false, message: 'decision must be APPROVED or REJECTED.' });
      }
      if (decision === 'REJECTED' && note.length < 3) {
        return res.status(400).json({ success: false, message: 'A rejection reason is required.' });
      }

      const existing = await this.prisma.payment.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Payment not found.' });
      if (existing.status === PaymentStatus.PAID && decision === 'APPROVED') {
        return res.json({ success: true, message: 'Payment already approved.', payment: serializePayment(existing) });
      }

      const now = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.payment.update({
          where: { id },
          data: {
            status: decision === 'APPROVED' ? PaymentStatus.PAID : PaymentStatus.FAILED,
            upiVerificationStatus: decision,
            verifiedByAdminId: req.user!.id,
            verifiedAt: now,
            paidAt: decision === 'APPROVED' ? now : existing.paidAt,
            failureReason: decision === 'REJECTED' ? note : null,
            verificationNote: note || (decision === 'APPROVED' ? 'Verified on bank statement by Admin' : 'Rejected by Admin'),
          },
        });
        if (decision === 'APPROVED') {
          await this.ensureOnlineSettlementTx(tx, saved, now);
        }
        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: decision === 'APPROVED' ? 'UPI_PAYMENT_APPROVED' : 'UPI_PAYMENT_REJECTED',
            entityType: 'Payment',
            entityId: saved.id,
            reason: note || `Admin marked UPI payment ${decision}`,
            metadata: { bookingId: saved.bookingId, utrNumber: saved.utrNumber },
          },
        });
        await writeOutboxEvent(tx, {
          eventType: decision === 'APPROVED' ? 'payment.verified' : 'payment.upi_rejected',
          aggregateId: saved.id,
          payload: { paymentId: saved.id, bookingId: saved.bookingId, utrNumber: saved.utrNumber, status: saved.status },
        });
        return saved;
      });

      if (decision === 'APPROVED') {
        await notifyBookingPaymentPaid(
          updated.bookingId,
          updated.gatewayOrderId || 'UPI',
          updated.utrNumber || 'UPI_VERIFIED'
        );
      }

      return res.json({
        success: true,
        message: decision === 'APPROVED' ? 'UPI payment verified and marked PAID.' : 'UPI payment rejected.',
        payment: serializePayment(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  verifyPayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const {
        bookingId,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        gatewayOrderId,
        gatewayPaymentId,
        gatewaySignature,
      } = req.body || {};

      const orderId = String(razorpay_order_id || gatewayOrderId || '').trim();
      const paymentIdStr = String(razorpay_payment_id || gatewayPaymentId || '').trim();
      const signatureStr = String(razorpay_signature || gatewaySignature || '').trim();

      if (!orderId || !paymentIdStr || !signatureStr) {
        return res.status(400).json({
          success: false,
          message: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required',
        });
      }

      if (!verifyRazorpayPaymentSignature(orderId, paymentIdStr, signatureStr)) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_PAYMENT_SIGNATURE',
          message: 'Payment signature verification failed.',
        });
      }

      const paymentRecord = await this.prisma.payment.findFirst({
        where: bookingId ? { bookingId: String(bookingId), gatewayOrderId: orderId } : { gatewayOrderId: orderId },
        orderBy: { createdAt: 'desc' },
      });

      if (!paymentRecord) {
        return res.status(404).json({ success: false, message: 'Matching payment order not found' });
      }
      if (req.user!.role.toUpperCase() !== 'ADMIN' && paymentRecord.customerId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Not authorized to verify this payment' });
      }

      // Idempotent guard: already PAID
      if (paymentRecord.status === PaymentStatus.PAID) {
        return res.json({
          success: true,
          idempotent: true,
          message: 'Payment already verified',
          payment: serializePayment(paymentRecord),
        });
      }

      const paidAt = new Date();
      const updated = await this.prisma.$transaction(async (tx) => {
        const pay = await tx.payment.update({
          where: { id: paymentRecord.id },
          data: {
            status: PaymentStatus.PAID,
            gatewayPaymentId: paymentIdStr,
            gatewaySignature: signatureStr,
            paidAt,
          },
        });

        await this.ensureOnlineSettlementTx(tx, pay, paidAt);

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role.toUpperCase(),
            action: 'PAYMENT_VERIFIED',
            entityType: 'Payment',
            entityId: pay.id,
            reason: `Verified payment ${paymentIdStr} for order ${orderId}`,
            metadata: { bookingId: pay.bookingId, gatewayPaymentId: paymentIdStr, amount: toNum(pay.totalAmount) },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'payment.verified',
          aggregateId: pay.bookingId,
          payload: {
            paymentId: pay.id,
            bookingId: pay.bookingId,
            customerId: pay.customerId,
            providerId: pay.providerId,
            amount: toNum(pay.totalAmount),
            gatewayOrderId: orderId,
            gatewayPaymentId: paymentIdStr,
            paidAt: paidAt.toISOString(),
          },
        });

        return pay;
      });

      await notifyBookingPaymentPaid(updated.bookingId, orderId, paymentIdStr).catch(() => {});

      return res.json({
        success: true,
        message: 'Payment verified successfully',
        payment: serializePayment(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  razorpayWebhook = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const sig = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = (req as any).rawBody || JSON.stringify(req.body || {});
      if (!sig || !verifyRazorpayWebhookSignature(rawBody, sig)) {
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
      }

      const eventName = String(req.body?.event || '');
      const entity = req.body?.payload?.payment?.entity || {};
      const orderEntity = req.body?.payload?.order?.entity || {};
      const orderId = entity.order_id ? String(entity.order_id) : orderEntity.id ? String(orderEntity.id) : null;
      const gatewayPaymentId = entity.id ? String(entity.id) : null;
      const webhookEventKey = String(req.headers['x-razorpay-event-id'] || `${eventName}:${gatewayPaymentId || orderId}`);

      if (!orderId) {
        return res.json({ success: true, ignored: true });
      }

      const paymentRecord = await this.prisma.payment.findFirst({
        where: { gatewayOrderId: orderId },
        orderBy: { createdAt: 'desc' },
      });
      if (!paymentRecord) {
        return res.json({ success: true, ignored: true, reason: 'Order not tracked in ledger' });
      }

      const existingLogs: any[] = Array.isArray(paymentRecord.rawWebhookEvents) ? (paymentRecord.rawWebhookEvents as any[]) : [];
      if (existingLogs.some((e) => e.eventKey === webhookEventKey)) {
        return res.json({ success: true, idempotent: true });
      }

      const updatedLogs = [...existingLogs, { eventKey: webhookEventKey, event: eventName, receivedAt: new Date().toISOString() }];

      if (eventName === 'payment.captured' || eventName === 'order.paid') {
        const paidAt = new Date();
        let transitionedToPaid = false;
        await this.prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: paymentRecord.id },
            data: {
              status: PaymentStatus.PAID,
              gatewayPaymentId: gatewayPaymentId || paymentRecord.gatewayPaymentId,
              paidAt: paymentRecord.paidAt || paidAt,
              rawWebhookEvents: updatedLogs as any,
            },
          });

          await this.ensureOnlineSettlementTx(tx, paymentRecord, paidAt);

          if (paymentRecord.status !== PaymentStatus.PAID) {
            transitionedToPaid = true;
            await writeOutboxEvent(tx, {
              eventType: 'payment.verified',
              aggregateId: paymentRecord.bookingId,
              payload: {
                paymentId: paymentRecord.id,
                bookingId: paymentRecord.bookingId,
                customerId: paymentRecord.customerId,
                amount: toNum(paymentRecord.totalAmount),
                gatewayOrderId: orderId,
                gatewayPaymentId,
                paidAt: paidAt.toISOString(),
              },
            });
          }
        });
        if (transitionedToPaid) {
          await notifyBookingPaymentPaid(paymentRecord.bookingId, orderId, gatewayPaymentId || '').catch(() => {});
        }
      } else if (eventName === 'payment.failed') {
        await this.prisma.payment.update({
          where: { id: paymentRecord.id },
          data: {
            status: PaymentStatus.FAILED,
            failureReason: entity.error_description || 'Payment failed at gateway',
            rawWebhookEvents: updatedLogs as any,
          },
        });
      } else {
        await this.prisma.payment.update({
          where: { id: paymentRecord.id },
          data: { rawWebhookEvents: updatedLogs as any },
        });
      }

      return res.json({ success: true, processed: eventName });
    } catch (err) {
      return next(err);
    }
  };

  getPaymentHistory = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const where =
        role === 'ADMIN'
          ? {}
          : role === 'PROVIDER'
            ? { OR: [{ providerId: userId }, { customerId: userId }] }
            : role === 'LAB'
              ? { OR: [{ labId: userId }, { customerId: userId }] }
              : { customerId: userId };

      const payments = await this.prisma.payment.findMany({
        where,
        include: { refunds: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return res.json({
        success: true,
        payments: payments.map((p) => ({
          ...serializePayment(p),
          refunds: (p.refunds || []).map((r) => ({ ...r, amount: toNum(r.amount) })),
        })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getPaymentByBooking = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      if (!UUID_REGEX.test(bookingId)) return res.status(400).json({ success: false, message: 'Invalid bookingId UUID' });
      const payments = await this.prisma.payment.findMany({
        where: { bookingId },
        include: { refunds: true },
        orderBy: { createdAt: 'desc' },
      });

      const role = req.user!.role.toUpperCase();
      const userId = req.user!.id;
      const authorized =
        role === 'ADMIN' ||
        payments.some((p) => p.customerId === userId || p.providerId === userId || p.labId === userId || p.clinicId === userId);
      if (payments.length > 0 && !authorized) {
        return res.status(403).json({ success: false, message: 'Access denied to booking payment details' });
      }

      return res.json({
        success: true,
        payment: payments[0] ? serializePayment(payments[0]) : null,
        payments: payments.map((p) => serializePayment(p)),
      });
    } catch (err) {
      return next(err);
    }
  };

  getAdminRevenueStats = async (_req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const [paidPayments, refunds, settlements] = await Promise.all([
        this.prisma.payment.findMany({ where: { status: { in: [PaymentStatus.PAID, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED] } } }),
        this.prisma.refund.findMany({ where: { status: 'PROCESSED' } }),
        this.prisma.settlement.findMany(),
      ]);

      const totalPaidAmount = paidPayments.reduce((s, p) => s + toNum(p.totalAmount), 0);
      const totalRefundAmount = refunds.reduce((s, r) => s + toNum(r.amount), 0);
      const totalPlatformCommission = settlements.reduce((s, st) => s + toNum(st.platformCommission), 0);
      const totalNetProviderEarnings = settlements.reduce((s, st) => s + toNum(st.netEarning), 0);
      const totalPlatformPayable = settlements
        .filter((s) => s.platformSettlementStatus === PlatformSettlementStatus.DUE || s.platformSettlementStatus === PlatformSettlementStatus.OVERDUE)
        .reduce((sum, s) => sum + toNum(s.platformPayableAmount), 0);

      return res.json({
        success: true,
        reconciliation: {
          paidCount: paidPayments.length,
          refundCount: refunds.length,
          settlementCount: settlements.length,
          totalPaidAmount,
          totalRefundAmount,
          netCollectedAmount: Number((totalPaidAmount - totalRefundAmount).toFixed(2)),
          totalPlatformCommission,
          totalNetProviderEarnings,
          totalPlatformPayable,
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  recordCashPayment = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId, paidAt: rawPaidAt } = req.body || {};
      if (!bookingId || !UUID_REGEX.test(String(bookingId))) {
        return res.status(400).json({ success: false, message: 'Valid bookingId UUID is required' });
      }

      const bRes = await fetchInternalBooking(String(bookingId));
      if (!bRes.ok || !bRes.data?.booking) {
        return res.status(bRes.status === 404 ? 404 : 503).json({
          success: false,
          message: bRes.data?.message || 'Unable to verify booking details',
        });
      }
      const booking = bRes.data.booking;
      if (booking.status === 'CANCELLED' || booking.status === 'REJECTED') {
        return res.status(400).json({ success: false, message: 'Cannot record payment for a cancelled or rejected booking.' });
      }

      const role = req.user!.role.toUpperCase();
      const uid = req.user!.id;
      const isParticipant =
        role === 'ADMIN' ||
        booking.customerId === uid ||
        booking.providerId === uid ||
        booking.assignedProviderId === uid ||
        booking.labOwnerUserId === uid;
      if (!isParticipant) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }

      const paidAt = rawPaidAt ? new Date(rawPaidAt) : new Date();
      const totalAmount = toNum(booking.totalAmount);
      const platformCommission = toNum(booking.platformCommission ?? booking.platformFee);
      const providerAmount = toNum(booking.providerAmount) || Math.max(0, totalAmount - platformCommission);

      const existing = await this.prisma.payment.findFirst({
        where: { bookingId: booking.id },
        orderBy: { createdAt: 'desc' },
      });

      const payment = await this.prisma.$transaction(async (tx) => {
        const pay = existing
          ? await tx.payment.update({
              where: { id: existing.id },
              data: {
                status: PaymentStatus.PAID,
                paymentMethod: PaymentMethod.CASH,
                paymentSource: PaymentSource.MANUAL,
                paidAt: existing.paidAt || paidAt,
                platformFee: platformCommission,
                platformCommission,
                providerAmount,
              },
            })
          : await tx.payment.create({
              data: {
                bookingId: booking.id,
                customerId: booking.customerId,
                providerId: booking.assignedProviderId || booking.providerId || null,
                clinicId: booking.clinicId || null,
                labId: booking.labId || null,
                amount: totalAmount,
                currency: 'INR',
                status: PaymentStatus.PAID,
                paymentMethod: PaymentMethod.CASH,
                paymentSource: PaymentSource.MANUAL,
                paidAt,
                baseFee: toNum(booking.baseFee),
                homeCollectionFee: toNum(booking.homeCollectionFee),
                platformFee: platformCommission,
                platformCommission,
                providerAmount,
                totalAmount,
              },
            });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: uid,
            actorRole: role,
            action: 'CASH_PAYMENT_RECORDED',
            entityType: 'Payment',
            entityId: pay.id,
            reason: `Cash payment of ₹${totalAmount} recorded at ${(pay.paidAt || paidAt).toISOString()}`,
            metadata: { bookingId: booking.id, paidAt: (pay.paidAt || paidAt).toISOString() },
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'payment.verified',
          aggregateId: booking.id,
          payload: {
            paymentId: pay.id,
            bookingId: booking.id,
            customerId: booking.customerId,
            providerId: booking.assignedProviderId || booking.providerId,
            amount: totalAmount,
            paymentMethod: 'CASH',
            paidAt: (pay.paidAt || paidAt).toISOString(),
          },
        });

        return pay;
      });

      const beneficiaryId =
        booking.assignedProviderId || booking.providerId || booking.labOwnerUserId || booking.clinicId || booking.customerId;
      const entityRole: EntityRole = booking.labId
        ? EntityRole.LAB
        : booking.clinicId
          ? EntityRole.CLINIC
          : EntityRole.PROVIDER;

      const stlResult = await recordCompletedBookingSettlement(this.prisma, {
        bookingId: booking.id,
        customerId: booking.customerId,
        entityUserId: beneficiaryId,
        entityRole,
        grossAmount: totalAmount,
        platformCommission,
        providerAmount,
        paymentMethod: PaymentMethod.CASH,
        cashCollected: true,
        paidAt: payment.paidAt || paidAt,
      });

      await notifyBookingPaymentPaid(booking.id, payment.gatewayOrderId || `cash_${payment.id}`, `cash_${payment.id}`).catch(
        () => {}
      );

      return res.json({
        success: true,
        message: 'Cash payment recorded successfully and 24-hour settlement deadline anchored to payment.paidAt.',
        payment: serializePayment(payment),
        settlement: stlResult.settlement
          ? {
              ...stlResult.settlement,
              cashRecordedAt: stlResult.settlement.cashRecordedAt,
              paymentDeadline: stlResult.settlement.paymentDeadline,
              platformPayableAmount: toNum(stlResult.settlement.platformPayableAmount),
            }
          : null,
      });
    } catch (err) {
      return next(err);
    }
  };

  updateManualPaymentStatus = async (req: PaymentAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      if (!UUID_REGEX.test(bookingId)) return res.status(400).json({ success: false, message: 'Invalid bookingId UUID' });
      const statusRaw = String(req.body?.paymentStatus || req.body?.status || 'PAID').toUpperCase();
      const targetStatus = statusRaw in PaymentStatus ? (statusRaw as PaymentStatus) : PaymentStatus.PAID;

      const bRes = await fetchInternalBooking(bookingId);
      const booking = bRes.data?.booking;
      const existing = await this.prisma.payment.findFirst({ where: { bookingId }, orderBy: { createdAt: 'desc' } });
      if (!existing && !booking) {
        return res.status(404).json({ success: false, message: 'Payment and booking not found' });
      }

      const now = new Date();
      const payment = await this.prisma.$transaction(async (tx) => {
        const pay = existing
          ? await tx.payment.update({
              where: { id: existing.id },
              data: {
                status: targetStatus,
                paidAt: targetStatus === PaymentStatus.PAID ? existing.paidAt || now : existing.paidAt,
              },
            })
          : await tx.payment.create({
              data: {
                bookingId,
                customerId: booking.customerId,
                providerId: booking.assignedProviderId || booking.providerId || null,
                amount: toNum(booking.totalAmount),
                totalAmount: toNum(booking.totalAmount),
                platformCommission: toNum(booking.platformCommission),
                providerAmount: toNum(booking.providerAmount),
                status: targetStatus,
                paymentMethod: PaymentMethod.BANK_TRANSFER,
                paymentSource: PaymentSource.MANUAL,
                paidAt: targetStatus === PaymentStatus.PAID ? now : null,
              },
            });

        await tx.paymentAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'ADMIN_MANUAL_PAYMENT_UPDATED',
            entityType: 'Payment',
            entityId: pay.id,
            reason: `Admin set manual payment status -> ${targetStatus}`,
          },
        });

        if (targetStatus === PaymentStatus.PAID) {
          await writeOutboxEvent(tx, {
            eventType: 'payment.verified',
            aggregateId: bookingId,
            payload: {
              paymentId: pay.id,
              bookingId,
              customerId: pay.customerId,
              amount: toNum(pay.totalAmount),
              paidAt: (pay.paidAt || now).toISOString(),
            },
          });
        }
        return pay;
      });

      if (targetStatus === PaymentStatus.PAID) {
        await notifyBookingPaymentPaid(bookingId, payment.gatewayOrderId || 'manual', `manual_${payment.id}`).catch(() => {});
      }

      return res.json({ success: true, payment: serializePayment(payment) });
    } catch (err) {
      return next(err);
    }
  };
}

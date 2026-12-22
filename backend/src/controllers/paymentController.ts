import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import Payment from '../models/Payment';
import Booking from '../models/Booking';
import User from '../models/User';
import { AuthRequest } from '../middlewares/auth';
import { BookingStatus, PaymentStatus, PaymentMethod, PaymentSource, UserRole } from '../constants/enums';
import { createNotification } from '../services/notificationService';
import { createEarningLedgerRecord } from './settlementController';
import { calculateCommission } from '../utils/commissionCalculator';
import { env } from '../config/env';

const RAZORPAY_KEY_ID = env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = env.RAZORPAY_KEY_SECRET;
const RAZORPAY_WEBHOOK_SECRET = env.RAZORPAY_WEBHOOK_SECRET;

// 1. Create Razorpay Order & Payment Record
export const createRazorpayOrder = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user!.id;
    const { bookingId } = req.body;

    const booking = await Booking.findById(bookingId).populate('serviceId').populate('serviceCategoryId');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    if (booking.customerId.toString() !== customerId && req.user!.role !== UserRole.ADMIN) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (booking.status === BookingStatus.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Cannot process payment for a cancelled booking.',
      });
    }

    // Post-Service Payment Enforcement: Home visit payments can only be processed AFTER service completion
    if (booking.serviceMode === 'HOME_VISIT') {
      const isCompleted = booking.serviceCompletedAt && (
        booking.status === BookingStatus.COMPLETED ||
        booking.status === BookingStatus.PAYMENT_PENDING ||
        booking.status === BookingStatus.SAMPLE_COLLECTED ||
        booking.status === BookingStatus.REPORTS_PENDING
      );
      if (!isCompleted) {
        return res.status(400).json({
          success: false,
          message: 'Payment can only be collected AFTER the healthcare service has been completed by the specialist.',
        });
      }
    }

    const totalAmount = booking.pricing.totalAmount;
    const currency = 'INR';
    const gatewayOrderId = `order_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

    // Category-wise commission calculation
    const categorySource = booking.serviceCategoryId || booking.serviceMode;
    const commResult = calculateCommission(categorySource, totalAmount);

    // Check if existing pending payment exists
    let payment = await Payment.findOne({ bookingId: booking._id, status: PaymentStatus.PENDING });
    if (!payment) {
      payment = await Payment.create({
        bookingId: booking._id,
        customerId,
        providerId: booking.providerId,
        clinicId: booking.clinicId,
        labId: booking.labId,
        gatewayOrderId,
        amount: totalAmount,
        currency,
        status: PaymentStatus.PENDING,
        paymentMethod: PaymentMethod.RAZORPAY,
        paymentSource: PaymentSource.ONLINE,
        pricingBreakdown: {
          baseFee: booking.pricing.baseFee,
          homeCollectionFee: booking.pricing.homeCollectionFee,
          platformFee: commResult.platformCommission,
          platformCommission: commResult.platformCommission,
          providerAmount: commResult.providerAmount,
          commissionType: commResult.commissionType,
          commissionRate: commResult.commissionRate,
          commissionFixedAmount: commResult.commissionFixedAmount,
          taxAmount: 0,
          discountFee: booking.pricing.discountFee || 0,
          totalAmount,
        },
      });
    } else {
      payment.gatewayOrderId = gatewayOrderId;
      payment.pricingBreakdown.platformFee = commResult.platformCommission;
      payment.pricingBreakdown.platformCommission = commResult.platformCommission;
      payment.pricingBreakdown.providerAmount = commResult.providerAmount;
      payment.pricingBreakdown.commissionType = commResult.commissionType;
      payment.pricingBreakdown.commissionRate = commResult.commissionRate;
      payment.pricingBreakdown.commissionFixedAmount = commResult.commissionFixedAmount;
      await payment.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Razorpay order created successfully',
      keyId: RAZORPAY_KEY_ID,
      orderId: gatewayOrderId,
      amount: totalAmount * 100, // amount in paise for Razorpay
      currency,
      bookingNumber: booking.bookingNumber,
      paymentId: payment._id,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Verify Razorpay Payment Server-Side via HMAC SHA256 Signature
export const verifyRazorpayPayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    if (booking.status === BookingStatus.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Cannot verify payment for a cancelled booking.',
      });
    }

    const payment = await Payment.findOne({ bookingId: booking._id });
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record not found for this booking' });
    }

    // Idempotency: Return existing verified payment without duplicate processing
    if (payment.status === PaymentStatus.PAID) {
      return res.status(200).json({
        success: true,
        message: 'Payment has already been verified and recorded.',
        payment,
        booking,
      });
    }

    // HMAC Signature Check
    const generatedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const isValidSignature = RAZORPAY_KEY_SECRET
      ? (generatedSignature === razorpay_signature)
      : (env.NODE_ENV === 'development');

    if (!isValidSignature) {
      payment.status = PaymentStatus.FAILED;
      payment.failureReason = 'Invalid gateway HMAC signature check';
      await payment.save();
      return res.status(400).json({ success: false, message: 'Payment verification failed: Invalid signature' });
    }

    payment.status = PaymentStatus.PAID;
    payment.gatewayPaymentId = razorpay_payment_id;
    payment.gatewaySignature = razorpay_signature;
    payment.paidAt = new Date();
    await payment.save();

    booking.status = BookingStatus.PAID;
    booking.paymentStatus = PaymentStatus.PAID;
    booking.gatewayOrderId = razorpay_order_id;
    booking.gatewayPaymentId = razorpay_payment_id;
    booking.paidAt = new Date();
    booking.statusHistory.push({
      status: BookingStatus.PAID,
      changedBy: req.user!.id as any,
      timestamp: new Date(),
      notes: `Payment verified successfully via Razorpay (ID: ${razorpay_payment_id})`,
    });
    await booking.save();
    await createEarningLedgerRecord(booking._id.toString());

    // Send Notification
    await createNotification(
      booking.customerId,
      'Payment Successful & Booking Confirmed',
      `Payment of ₹${payment.amount} for Booking #${booking.bookingNumber} was verified successfully.`,
      'PAYMENT_SUCCESS',
      booking._id.toString()
    );

    const recipientId = booking.providerId || booking.clinicId || booking.labId;
    if (recipientId) {
      await createNotification(
        recipientId,
        'Paid Appointment Request Confirmed',
        `Confirmed payment received for booking #${booking.bookingNumber} on ${booking.bookingDate}.`,
        'BOOKING_CREATED',
        booking._id.toString()
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified and booking confirmed successfully',
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Handle Razorpay Webhook Event Idempotently & Cryptographically Verified
export const handleRazorpayWebhook = async (req: any, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string;
    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;

    if (webhookSecret) {
      if (!signature) {
        return res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header' });
      }

      const rawBody = req.rawBody ? req.rawBody.toString('utf8') : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      const signatureBuffer = Buffer.from(signature, 'utf8');
      const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

      if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
      }
    }

    const event = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const eventType = event.event;

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
      const paymentId = paymentEntity?.id;

      if (orderId) {
        const payment = await Payment.findOne({ gatewayOrderId: orderId });
        if (payment && payment.status !== PaymentStatus.PAID) {
          payment.status = PaymentStatus.PAID;
          payment.gatewayPaymentId = paymentId;
          payment.paidAt = new Date();
          payment.rawWebhookEvents = payment.rawWebhookEvents || [];
          payment.rawWebhookEvents.push(event);
          await payment.save();

          const booking = await Booking.findById(payment.bookingId);
          if (booking) {
            booking.paymentStatus = PaymentStatus.PAID;
            booking.gatewayPaymentId = paymentId;
            booking.paidAt = new Date();

            if (booking.status === BookingStatus.REQUESTED || booking.status === BookingStatus.PENDING) {
              booking.status = BookingStatus.ACCEPTED;
            } else if (booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.PAYMENT_PENDING) {
              booking.status = BookingStatus.PAID;
            }

            booking.statusHistory.push({
              status: booking.status,
              changedBy: booking.customerId as any,
              timestamp: new Date(),
              notes: `Payment confirmed via Razorpay Webhook (Payment ID: ${paymentId})`,
            });

            await booking.save();
            await createEarningLedgerRecord(booking._id.toString());
          }
        }
      }
    }

    return res.status(200).json({ success: true, message: 'Webhook event processed successfully', idempotent: true });
  } catch (error) {
    next(error);
  }
};

// 4. Get Customer Payment History
export const getMyPayments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    const filter: any = {};
    if (role === UserRole.CUSTOMER) filter.customerId = userId;
    else if (role === UserRole.PROVIDER) filter.providerId = userId;
    else if (role === UserRole.CLINIC) filter.clinicId = userId;
    else if (role === UserRole.LAB) filter.labId = userId;

    const payments = await Payment.find(filter)
      .populate({
        path: 'bookingId',
        populate: [{ path: 'serviceId' }, { path: 'providerId' }, { path: 'clinicId' }, { path: 'labId' }],
      })
      .sort({ createdAt: -1 });

    return res.json({ success: true, count: payments.length, payments });
  } catch (error) {
    next(error);
  }
};

// 5. Admin Manual Payment Status Update
export const updateManualPaymentStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bookingId } = req.params;
    const { paymentStatus, notes } = req.body;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    if (booking.status === BookingStatus.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Cannot verify payment for a cancelled booking.',
      });
    }

    let payment = await Payment.findOne({ bookingId: booking._id });
    if (!payment) {
      payment = await Payment.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        providerId: booking.providerId,
        clinicId: booking.clinicId,
        labId: booking.labId,
        amount: booking.pricing.totalAmount,
        currency: 'INR',
        status: paymentStatus || PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH_OFFLINE,
        paymentSource: PaymentSource.MANUAL,
        paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : undefined,
        pricingBreakdown: {
          baseFee: booking.pricing.baseFee,
          homeCollectionFee: booking.pricing.homeCollectionFee,
          platformFee: 0,
          taxAmount: 0,
          discountFee: 0,
          totalAmount: booking.pricing.totalAmount,
        },
      });
    } else {
      payment.status = paymentStatus;
      payment.paymentSource = PaymentSource.MANUAL;
      if (paymentStatus === PaymentStatus.PAID) payment.paidAt = new Date();
      await payment.save();
    }

    if (paymentStatus === PaymentStatus.PAID) {
      booking.paymentStatus = PaymentStatus.PAID;
      if (booking.status === BookingStatus.PAYMENT_PENDING || booking.status === BookingStatus.IN_PROGRESS) {
        booking.status = BookingStatus.PAID;
      }
      booking.paidAt = new Date();
    }

    booking.statusHistory.push({
      status: booking.status,
      changedBy: req.user!.id as any,
      timestamp: new Date(),
      notes: `Manual payment status set to ${paymentStatus} by Admin. Notes: ${notes || 'N/A'}`,
    });
    await booking.save();

    if (paymentStatus === PaymentStatus.PAID) {
      await createEarningLedgerRecord(booking._id.toString());
    }

    return res.json({ success: true, message: `Manual payment status updated to ${paymentStatus}`, payment });
  } catch (error) {
    next(error);
  }
};

// 6. Record Cash / Direct Pay to Provider (Rapido-Style Payment Option)
export const recordCashPayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bookingId } = req.body;
    const userId = req.user!.id;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking record not found' });
    }

    if (booking.status === BookingStatus.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Cannot verify payment for a cancelled booking.',
      });
    }

    // Verify authorized user (Customer, Provider, or Admin)
    const isCustomer = booking.customerId.toString() === userId;
    const isProvider = booking.providerId?.toString() === userId || booking.assignedProviderId?.toString() === userId;
    const isAdmin = req.user!.role === UserRole.ADMIN;

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Category-wise commission calculation
    const populatedBooking = await Booking.findById(booking._id).populate('serviceCategoryId');
    const categorySource = populatedBooking?.serviceCategoryId || booking.serviceCategoryId || booking.serviceMode;
    const commResult = calculateCommission(categorySource, booking.pricing.totalAmount);

    let payment = await Payment.findOne({ bookingId: booking._id });
    if (!payment) {
      payment = await Payment.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        providerId: booking.providerId,
        clinicId: booking.clinicId,
        labId: booking.labId,
        amount: booking.pricing.totalAmount,
        currency: 'INR',
        status: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        paymentSource: PaymentSource.MANUAL,
        paidAt: new Date(),
        pricingBreakdown: {
          baseFee: booking.pricing.baseFee,
          homeCollectionFee: booking.pricing.homeCollectionFee,
          platformFee: commResult.platformCommission,
          platformCommission: commResult.platformCommission,
          providerAmount: commResult.providerAmount,
          commissionType: commResult.commissionType,
          commissionRate: commResult.commissionRate,
          commissionFixedAmount: commResult.commissionFixedAmount,
          taxAmount: 0,
          discountFee: booking.pricing.discountFee || 0,
          totalAmount: booking.pricing.totalAmount,
        },
      });
    } else {
      payment.status = PaymentStatus.PAID;
      payment.paymentMethod = PaymentMethod.CASH;
      payment.paymentSource = PaymentSource.MANUAL;
      payment.paidAt = new Date();
      payment.pricingBreakdown.platformFee = commResult.platformCommission;
      payment.pricingBreakdown.platformCommission = commResult.platformCommission;
      payment.pricingBreakdown.providerAmount = commResult.providerAmount;
      payment.pricingBreakdown.commissionType = commResult.commissionType;
      payment.pricingBreakdown.commissionRate = commResult.commissionRate;
      payment.pricingBreakdown.commissionFixedAmount = commResult.commissionFixedAmount;
      await payment.save();
    }

    if (!booking.providerId) {
      if (req.body.providerId) booking.providerId = req.body.providerId;
      else if (booking.assignedProviderId) booking.providerId = booking.assignedProviderId;
      else if (isProvider) booking.providerId = userId as any;
    }

    booking.paymentStatus = PaymentStatus.PAID;
    if (booking.status === BookingStatus.PAYMENT_PENDING || booking.status === BookingStatus.COMPLETED || booking.status === BookingStatus.IN_PROGRESS) {
      booking.status = BookingStatus.PAID;
    }
    booking.paidAt = new Date();
    booking.statusHistory.push({
      status: booking.status,
      changedBy: userId as any,
      timestamp: new Date(),
      notes: 'Cash payment collected / verified directly on service completion.',
    });
    await booking.save();

    // Log platform fee / provider earnings entry in settlement ledger
    await createEarningLedgerRecord(booking._id.toString());

    return res.json({
      success: true,
      message: `Cash payment recorded successfully. ${commResult.formula} platform commission logged to settlement ledger.`,
      payment,
      booking,
    });
  } catch (error) {
    next(error);
  }
};


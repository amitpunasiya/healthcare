import { Request, Response, NextFunction } from 'express';
import DiagnosticCart from '../models/DiagnosticCart';
import Service from '../models/Service';
import LabProfile from '../models/LabProfile';
import Coupon from '../models/Coupon';
import { calculateSmartPrice } from '../services/pricingEngine';
import { validateIndianAddress } from '../utils/indiaValidation';
import { validateIndoreLocation } from '../utils/indoreValidation';

export const getCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    let cart = await DiagnosticCart.findOne({ customerId }).populate('labId', 'labName addressLine1 city rating');

    if (!cart) {
      return res.json({
        success: true,
        cart: {
          items: [],
          subtotal: 0,
          visitingCharge: 0,
          couponDiscount: 0,
          totalAmount: 0,
        },
      });
    }

    // Refresh calculations via Smart Pricing Engine
    if (cart.items.length > 0) {
      const calcResult = await calculateSmartPrice({
        labId: (cart.labId as any)?._id || cart.labId,
        multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: cart.couponDiscount,
      });

      cart.subtotal = calcResult.customerPrice;
      cart.visitingCharge = calcResult.visitingCharges;
      cart.totalAmount = calcResult.finalPayableAmount;
      await cart.save();
    }

    return res.json({ success: true, cart });
  } catch (error) {
    next(error);
  }
};

export const addToCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const { serviceId, labId } = req.body;

    if (!serviceId) {
      return res.status(400).json({ success: false, message: 'serviceId is required' });
    }
    if (!labId) {
      return res.status(400).json({ success: false, message: 'labId (diagnostic centre) is required' });
    }

    const service = await Service.findById(serviceId);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Diagnostic test not found' });
    }

    let lab = await LabProfile.findById(labId);
    if (!lab) {
      lab = await LabProfile.findOne({ userId: labId });
    }
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    let cart = await DiagnosticCart.findOne({ customerId });

    // Single-Centre Constraint Check
    if (cart && cart.items.length > 0 && cart.labId.toString() !== lab._id.toString()) {
      if (req.body.replaceCart === true || req.body.switchCentre === true) {
        cart.labId = lab._id;
        cart.items = [];
      } else {
        const existingLab = await LabProfile.findById(cart.labId);
        return res.status(409).json({
          success: false,
          conflict: 'DIFFERENT_CENTRE',
          message: `Your cart already contains tests from "${existingLab?.labName || 'another Diagnostic Centre'}". You can only order tests from one diagnostic centre at a time. Clear your cart to start a new order with "${lab.labName}".`,
          existingLabId: cart.labId,
          existingLabName: existingLab?.labName,
        });
      }
    }

    if (!cart) {
      cart = new DiagnosticCart({
        customerId,
        labId: lab._id,
        items: [],
        subtotal: 0,
        visitingCharge: 0,
        totalAmount: 0,
      });
    }

    // Check if test already exists in cart
    const existingItem = cart.items.find((it) => it.serviceId.toString() === serviceId.toString());
    if (existingItem) {
      return res.status(400).json({ success: false, message: 'This test is already in your cart' });
    }

    // Check centre custom price
    let finalItemPrice = service.basePrice;
    if (lab.customPricing && Array.isArray(lab.customPricing)) {
      const cp = lab.customPricing.find((p) => p.serviceId.toString() === serviceId.toString() && p.isEnabled);
      if (cp && cp.customPrice != null) {
        finalItemPrice = cp.customPrice;
      }
    }

    cart.items.push({
      serviceId: service._id as any,
      name: service.name,
      serviceName: service.name,
      price: finalItemPrice,
      originalPrice: service.originalPrice || service.basePrice,
      discountPercent: service.discountPercent || 0,
      testCategory: service.testCategory || 'General Pathology',
    });

    // Authoritative calculation via Pricing Engine
    const calc = await calculateSmartPrice({
      labId,
      multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
      couponDiscount: cart.couponDiscount,
    });

    cart.subtotal = calc.customerPrice;
    cart.visitingCharge = calc.visitingCharges;
    cart.totalAmount = calc.finalPayableAmount;
    await cart.save();

    await cart.populate('labId', 'labName addressLine1 city rating');
    return res.status(200).json({ success: true, message: 'Test added to cart', cart, calc });
  } catch (error) {
    next(error);
  }
};

export const batchSetCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const { labId, serviceIds } = req.body;

    if (!labId || !Array.isArray(serviceIds) || serviceIds.length === 0) {
      return res.status(400).json({ success: false, message: 'labId and non-empty serviceIds array are required' });
    }

    let lab = await LabProfile.findById(labId);
    if (!lab) {
      lab = await LabProfile.findOne({ userId: labId });
    }
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const services = await Service.find({ _id: { $in: serviceIds }, isActive: true });
    if (services.length !== serviceIds.length) {
      return res.status(400).json({ success: false, message: 'One or more selected tests are invalid or inactive' });
    }

    // Verify lab offers all tests
    const labTestIds = new Set((lab.testsOffered || []).map((t: any) => t.toString()));
    const missingTests = services.filter((s) => !labTestIds.has(s._id.toString()));
    if (missingTests.length > 0) {
      return res.status(400).json({
        success: false,
        message: `The selected laboratory does not offer: ${missingTests.map((t) => t.name).join(', ')}`,
      });
    }

    let cart = await DiagnosticCart.findOne({ customerId });
    if (!cart) {
      cart = new DiagnosticCart({
        customerId,
        labId: lab._id,
        items: [],
      });
    } else {
      cart.labId = lab._id;
      cart.items = [];
    }

    for (const service of services) {
      let finalItemPrice = service.basePrice;
      if (lab.customPricing && Array.isArray(lab.customPricing)) {
        const cp = lab.customPricing.find((p) => p.serviceId.toString() === service._id.toString() && p.isEnabled);
        if (cp && cp.customPrice != null) {
          finalItemPrice = cp.customPrice;
        }
      }

      cart.items.push({
        serviceId: service._id as any,
        name: service.name,
        serviceName: service.name,
        price: finalItemPrice,
        originalPrice: service.originalPrice || service.basePrice,
      });
    }

    const calc = await calculateSmartPrice({
      labId: lab._id,
      multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
      couponDiscount: cart.couponDiscount,
    });

    cart.subtotal = calc.customerPrice;
    cart.visitingCharge = calc.visitingCharges;
    cart.totalAmount = calc.finalPayableAmount;

    await cart.save();
    await cart.populate('labId', 'labName addressLine1 city rating');

    return res.status(200).json({
      success: true,
      message: `Diagnostic cart updated with ${cart.items.length} tests for ${lab.labName}.`,
      cart,
    });
  } catch (error) {
    next(error);
  }
};

export const removeFromCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const { serviceId } = req.params;

    const cart = await DiagnosticCart.findOne({ customerId });
    if (!cart) {
      return res.status(404).json({ success: false, message: 'Cart not found' });
    }

    cart.items = cart.items.filter((it) => it.serviceId.toString() !== serviceId.toString());

    if (cart.items.length === 0) {
      cart.subtotal = 0;
      cart.visitingCharge = 0;
      cart.couponDiscount = 0;
      cart.couponCode = undefined;
      cart.totalAmount = 0;
      await cart.save();
      return res.json({ success: true, message: 'Item removed from cart', cart });
    }

    const calc = await calculateSmartPrice({
      labId: cart.labId,
      multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
      couponDiscount: cart.couponDiscount,
    });

    cart.subtotal = calc.customerPrice;
    cart.visitingCharge = calc.visitingCharges;
    cart.totalAmount = calc.finalPayableAmount;
    await cart.save();

    await cart.populate('labId', 'labName addressLine1 city rating');
    return res.json({ success: true, message: 'Item removed from cart', cart, calc });
  } catch (error) {
    next(error);
  }
};

export const clearCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    await DiagnosticCart.findOneAndDelete({ customerId });
    return res.json({ success: true, message: 'Cart cleared successfully' });
  } catch (error) {
    next(error);
  }
};

export const applyCouponToCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({ success: false, message: 'Coupon code is required' });
    }

    const cart = await DiagnosticCart.findOne({ customerId });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ success: false, message: 'Cart is empty' });
    }

    const coupon = await Coupon.findOne({ code: code.toUpperCase(), isActive: true });
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive coupon code' });
    }

    if (coupon.expiryDate && new Date(coupon.expiryDate) < new Date()) {
      return res.status(400).json({ success: false, message: 'Coupon has expired' });
    }

    if (coupon.minBookingAmount && cart.subtotal < coupon.minBookingAmount) {
      return res.status(400).json({
        success: false,
        message: `Minimum order amount of ₹${coupon.minBookingAmount} required for this coupon`,
      });
    }

    let discount = 0;
    if (coupon.discountType === 'PERCENTAGE') {
      discount = Math.round((cart.subtotal * coupon.discountValue) / 100);
      if (coupon.maxDiscount && discount > coupon.maxDiscount) {
        discount = coupon.maxDiscount;
      }
    } else {
      discount = coupon.discountValue;
    }

    cart.couponCode = coupon.code;
    cart.couponDiscount = discount;

    const calc = await calculateSmartPrice({
      labId: cart.labId,
      multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
      couponDiscount: discount,
    });

    cart.subtotal = calc.customerPrice;
    cart.visitingCharge = calc.visitingCharges;
    cart.totalAmount = calc.finalPayableAmount;
    await cart.save();

    await cart.populate('labId', 'labName addressLine1 city rating');
    return res.json({ success: true, message: `Coupon "${coupon.code}" applied! You saved ₹${discount}`, cart, calc });
  } catch (error) {
    next(error);
  }
};

export const checkoutCart = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const { serviceAddress, bookingDate, timeSlot, notes } = req.body;

    if (!serviceAddress || !bookingDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'serviceAddress, bookingDate and timeSlot are mandatory for sample collection checkout.',
      });
    }

    // Geographic boundary validation: India & Indore-only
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

    const cart = await DiagnosticCart.findOne({ customerId });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ success: false, message: 'Your cart is empty. Add blood tests before checkout.' });
    }

    const lab = await LabProfile.findById(cart.labId);
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Diagnostic centre not found' });
    }

    const user = await (await import('../models/User')).default.findById(customerId);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const ServiceCategory = (await import('../models/ServiceCategory')).default;
    const labCat = await ServiceCategory.findOne({ $or: [{ slug: 'lab-test' }, { slug: 'lab-tests' }] });

    // Recalculate authoritative server-side price
    const calc = await calculateSmartPrice({
      labId: cart.labId,
      multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
      couponDiscount: cart.couponDiscount,
    });

    const Booking = (await import('../models/Booking')).default;
    const { BookingSource, ServiceMode, EngagementType, BookingStatus, BookingPlan } = await import(
      '../constants/enums'
    );

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random4 = Math.floor(1000 + Math.random() * 9000);
    const bookingNumber = `CP-${dateStr}-${random4}`;
    const serviceOtp = Math.floor(1000 + Math.random() * 9000).toString();

    const CustomerProfile = (await import('../models/CustomerProfile')).default;
    const customerProfile = await CustomerProfile.findOne({ userId: customerId });

    const booking = await Booking.create({
      bookingNumber,
      bookingSource: BookingSource.ONLINE,
      createdById: customerId,
      customerId,
      customerDetails: {
        name: customerProfile?.fullName || 'Customer',
        phone: user.phone || '',
        email: user.email,
      },
      labId: lab.userId || lab._id,
      serviceCategoryId: labCat?._id,
      serviceId: cart.items[0].serviceId,
      items: cart.items,
      serviceMode: ServiceMode.HOME_VISIT,
      engagementType: EngagementType.ONE_TIME,
      bookingPlan: BookingPlan.SINGLE,
      serviceAddress,
      bookingDate,
      timeSlot,
      pricing: {
        baseFee: calc.customerPrice,
        homeCollectionFee: calc.visitingCharges,
        visitCharges: calc.visitingCharges,
        visitChargeType: calc.visitingCharges === 0 ? 'FREE' : 'PAID',
        discountFee: calc.discountAmount,
        totalAmount: calc.finalPayableAmount,
        platformFee: calc.platformCommission,
        platformCommission: calc.platformCommission,
        providerAmount: calc.providerEarnings,
        couponCode: cart.couponCode,
        couponDiscount: cart.couponDiscount,
      },
      pricingRules: {
        plan: 'SINGLE',
        serviceCategory: 'lab-test',
        customerPricePerVisit: calc.customerPrice,
        platformCommissionPerVisit: calc.platformCommission,
        providerEarningPerVisit: calc.providerEarnings,
        discountPercent: calc.discountPercent,
        discountAmountPerVisit: calc.discountAmount,
        scheduledVisitsCount: 1,
        totalPlanPrice: calc.finalPayableAmount,
        totalPlatformCommission: calc.platformCommission,
        totalProviderEarnings: calc.providerEarnings,
        couponCode: cart.couponCode,
        couponDiscount: cart.couponDiscount,
        rulesAppliedAt: new Date(),
      },
      serviceOtp,
      status: BookingStatus.REQUESTED,
      sampleCollectionStatus: 'PENDING',
      notes,
      statusHistory: [
        {
          status: BookingStatus.REQUESTED,
          changedBy: customerId,
          timestamp: new Date(),
          notes: `Diagnostic multi-test booking created with ${cart.items.length} tests from ${lab.labName}.`,
        },
      ],
    });

    // Clear cart after successful checkout
    await DiagnosticCart.findOneAndDelete({ customerId });

    // Notify Diagnostic Centre Owner via Socket & Push
    try {
      const { getSocketIO } = await import('../services/socketService');
      const { sendPushNotificationToUsers } = await import('../services/pushNotificationService');
      const io = getSocketIO();
      if (io) {
        io.emit(`lab:${lab.userId || lab._id}:new_booking`, {
          bookingId: booking._id,
          bookingNumber: booking.bookingNumber,
          testCount: cart.items.length,
          totalAmount: booking.pricing.totalAmount,
        });
      }
      if (lab.userId) {
        await sendPushNotificationToUsers({
          userIds: [lab.userId.toString()],
          title: 'New Diagnostic Order Received! 🔬',
          body: `Order #${booking.bookingNumber} with ${cart.items.length} tests placed for ${bookingDate}.`,
          data: { bookingId: booking._id.toString(), type: 'DIAGNOSTIC_ORDER' },
        });
      }
    } catch (_) {}

    return res.status(201).json({
      success: true,
      message: 'Diagnostic booking created successfully! Your order has been placed with the diagnostic centre.',
      booking,
    });
  } catch (error) {
    next(error);
  }
};

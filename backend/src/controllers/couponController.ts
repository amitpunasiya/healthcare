import { Request, Response, NextFunction } from 'express';
import Coupon, { ICoupon } from '../models/Coupon';
import PricingAuditLog from '../models/PricingAuditLog';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import Booking from '../models/Booking';
import { BookingStatus } from '../constants/enums';
import { applyCouponToFinancials, calculatePlanPricing } from '../utils/commissionCalculator';

// Admin: Get all coupons
export const getCoupons = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { isActive, code } = req.query;
    const filter: any = {};
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (code) filter.code = new RegExp(String(code).trim(), 'i');

    const coupons = await Coupon.find(filter).sort({ createdAt: -1 });
    return res.json({ success: true, coupons });
  } catch (error) {
    next(error);
  }
};

// Admin: Create Coupon
export const createCoupon = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      code,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minBookingAmount,
      startDate,
      expiryDate,
      usageLimit,
      perCustomerLimit,
      applicableCategories,
      applicableServices,
      applicablePlans,
      financialAllocation = 'CAREPULSE',
      reason,
    } = req.body;

    const normalizedCode = String(code).trim().toUpperCase();

    const existing = await Coupon.findOne({ code: normalizedCode });
    if (existing) {
      return res.status(400).json({ success: false, message: `Coupon with code "${normalizedCode}" already exists` });
    }

    if (discountType === 'PERCENTAGE' && (Number(discountValue) <= 0 || Number(discountValue) > 100)) {
      return res.status(400).json({ success: false, message: 'Percentage discount must be between 1 and 100' });
    }

    const coupon = await Coupon.create({
      code: normalizedCode,
      description: description || '',
      discountType: discountType || 'PERCENTAGE',
      discountValue: Number(discountValue),
      maxDiscount: maxDiscount !== undefined ? Number(maxDiscount) : undefined,
      minBookingAmount: minBookingAmount !== undefined ? Number(minBookingAmount) : 0,
      startDate: startDate ? new Date(startDate) : new Date(),
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      usageLimit: usageLimit !== undefined ? Number(usageLimit) : 1000,
      perCustomerLimit: perCustomerLimit !== undefined ? Number(perCustomerLimit) : 1,
      applicableCategories: applicableCategories || [],
      applicableServices: applicableServices || [],
      applicablePlans: applicablePlans || [],
      financialAllocation,
      isActive: true,
    });

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'COUPON',
      targetId: coupon._id,
      targetName: coupon.code,
      oldValues: {},
      newValues: coupon.toObject(),
      reason: reason || 'Created new promotional coupon code',
      version: 1,
    });

    return res.status(201).json({ success: true, message: 'Coupon created successfully', coupon });
  } catch (error) {
    next(error);
  }
};

// Admin: Update Coupon
export const updateCoupon = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const {
      description,
      discountType,
      discountValue,
      maxDiscount,
      minBookingAmount,
      startDate,
      expiryDate,
      usageLimit,
      perCustomerLimit,
      applicableCategories,
      applicableServices,
      applicablePlans,
      financialAllocation,
      isActive,
      reason,
    } = req.body;

    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }

    const oldValues = coupon.toObject();

    if (description !== undefined) coupon.description = description;
    if (discountType !== undefined) coupon.discountType = discountType;
    if (discountValue !== undefined) coupon.discountValue = Number(discountValue);
    if (maxDiscount !== undefined) coupon.maxDiscount = Number(maxDiscount);
    if (minBookingAmount !== undefined) coupon.minBookingAmount = Number(minBookingAmount);
    if (startDate !== undefined) coupon.startDate = new Date(startDate);
    if (expiryDate !== undefined) coupon.expiryDate = expiryDate ? new Date(expiryDate) : undefined;
    if (usageLimit !== undefined) coupon.usageLimit = Number(usageLimit);
    if (perCustomerLimit !== undefined) coupon.perCustomerLimit = Number(perCustomerLimit);
    if (applicableCategories !== undefined) coupon.applicableCategories = applicableCategories;
    if (applicableServices !== undefined) coupon.applicableServices = applicableServices;
    if (applicablePlans !== undefined) coupon.applicablePlans = applicablePlans;
    if (financialAllocation !== undefined) coupon.financialAllocation = financialAllocation;
    if (isActive !== undefined) coupon.isActive = Boolean(isActive);

    await coupon.save();

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'COUPON',
      targetId: coupon._id,
      targetName: coupon.code,
      oldValues,
      newValues: coupon.toObject(),
      reason: reason || 'Updated coupon configuration',
      version: 1,
    });

    return res.json({ success: true, message: 'Coupon updated successfully', coupon });
  } catch (error) {
    next(error);
  }
};

// Admin: Toggle Coupon Status
export const toggleCouponStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }

    coupon.isActive = !coupon.isActive;
    await coupon.save();

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'COUPON',
      targetId: coupon._id,
      targetName: coupon.code,
      oldValues: { isActive: !coupon.isActive },
      newValues: { isActive: coupon.isActive },
      reason: `Coupon status toggled to ${coupon.isActive ? 'Active' : 'Disabled'}`,
      version: 1,
    });

    return res.json({ success: true, message: `Coupon ${coupon.isActive ? 'activated' : 'disabled'}`, coupon });
  } catch (error) {
    next(error);
  }
};

// Admin: Delete Coupon
export const deleteCoupon = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }

    await Coupon.findByIdAndDelete(id);

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'COUPON',
      targetId: coupon._id,
      targetName: coupon.code,
      oldValues: coupon.toObject(),
      newValues: { deleted: true },
      reason: 'Deleted promotional coupon',
      version: 1,
    });

    return res.json({ success: true, message: 'Coupon deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// Validate & Calculate Coupon Impact for Checkout/Quote
export const validateCoupon = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { code, serviceId, categorySlug, plan = 'SINGLE', amount } = req.body;

    if (!code) {
      return res.status(400).json({ success: false, message: 'Coupon code is required' });
    }

    const normalizedCode = String(code).trim().toUpperCase();
    const coupon = await Coupon.findOne({ code: normalizedCode, isActive: true });

    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive coupon code' });
    }

    // Check expiry
    if (coupon.expiryDate && new Date() > new Date(coupon.expiryDate)) {
      return res.status(400).json({ success: false, message: 'This coupon code has expired' });
    }

    // Check start date
    if (coupon.startDate && new Date() < new Date(coupon.startDate)) {
      return res.status(400).json({ success: false, message: 'This coupon code is not active yet' });
    }

    // Check usage limit
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return res.status(400).json({ success: false, message: 'Coupon usage limit has been reached' });
    }

    // Check per-customer limit
    const customerId = (req as any).user?._id || (req as any).user?.id || req.body?.customerId;
    if (customerId && coupon.perCustomerLimit && coupon.perCustomerLimit > 0) {
      const userRedemptions = await Booking.countDocuments({
        customerId,
        $or: [{ 'pricing.couponCode': normalizedCode }, { 'pricingRules.couponCode': normalizedCode }],
        status: { $nin: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
      });
      if (userRedemptions >= coupon.perCustomerLimit) {
        return res.status(400).json({
          success: false,
          message: `You have already redeemed coupon ${coupon.code} the maximum allowed number of times (${coupon.perCustomerLimit})`,
        });
      }
    }

    // Check plan restriction
    if (coupon.applicablePlans && coupon.applicablePlans.length > 0) {
      if (!coupon.applicablePlans.includes(plan as any)) {
        return res.status(400).json({
          success: false,
          message: `Coupon is valid only for ${coupon.applicablePlans.join(', ')} plans`,
        });
      }
    }

    // Check category restriction
    if (coupon.applicableCategories && coupon.applicableCategories.length > 0 && categorySlug) {
      const match = coupon.applicableCategories.some(
        (c) => c.toLowerCase() === String(categorySlug).toLowerCase()
      );
      if (!match) {
        return res.status(400).json({
          success: false,
          message: 'Coupon is not applicable for this service category',
        });
      }
    }

    // Check service restriction
    if (coupon.applicableServices && coupon.applicableServices.length > 0 && serviceId) {
      const match = coupon.applicableServices.some((s) => s.toString() === String(serviceId));
      if (!match) {
        return res.status(400).json({
          success: false,
          message: 'Coupon is not applicable for this specific service',
        });
      }
    }

    let customerBasePrice = Number(amount) || 0;
    let platformCommission = 0;
    let providerPayout = 0;

    // If serviceId is provided, fetch service and get exact pricing
    if (serviceId) {
      const service = await Service.findById(serviceId).populate('categoryId');
      if (service) {
        const cat = (service.categoryId as any)?.slug || categorySlug || 'physiotherapy';
        const pricing = calculatePlanPricing({
          category: cat,
          basePrice: service.basePrice,
          plan,
          serviceConfig: service.toObject(),
        });
        customerBasePrice = pricing.customerPricePerVisit;
        platformCommission = pricing.platformCommissionPerVisit;
        providerPayout = pricing.providerEarningPerVisit;
      }
    }

    if (customerBasePrice <= 0) {
      customerBasePrice = Number(amount) || 450;
      platformCommission = Math.round(customerBasePrice * 0.2);
      providerPayout = customerBasePrice - platformCommission;
    }

    // Apply coupon and calculate financial distribution
    const impact = applyCouponToFinancials({
      customerPrice: customerBasePrice,
      platformCommission,
      providerPayout,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        maxDiscount: coupon.maxDiscount,
        minBookingAmount: coupon.minBookingAmount,
        financialAllocation: coupon.financialAllocation,
      },
    });

    return res.json({
      success: true,
      message: `Coupon ${coupon.code} applied successfully! You save ₹${impact.discountAmount}`,
      impact,
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        description: coupon.description,
        financialAllocation: coupon.financialAllocation,
      },
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message || 'Coupon validation failed' });
  }
};

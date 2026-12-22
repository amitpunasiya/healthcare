import { BookingPlan, CouponAllocation, DiscountType, PricingAuditTargetType, PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { z } from 'zod';
import { CatalogAuthRequest } from '../middlewares/contextAuth';
import { applyCouponToFinancials, calculatePlanPricing } from '../utils/commissionCalculator';
import { serializeCoupon, serializePlanPricingMap, toNum } from '../utils/serializers';

const createCouponSchema = z.object({
  code: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED']).optional(),
  discountValue: z.coerce.number().positive(),
  maxDiscount: z.coerce.number().min(0).optional().nullable(),
  minBookingAmount: z.coerce.number().min(0).optional(),
  startDate: z.string().optional(),
  expiryDate: z.string().optional().nullable(),
  usageLimit: z.coerce.number().int().min(1).optional(),
  perCustomerLimit: z.coerce.number().int().min(1).optional(),
  applicableCategories: z.array(z.string()).optional(),
  applicableServices: z.array(z.string()).optional(),
  applicableServiceIds: z.array(z.string()).optional(),
  applicablePlans: z.array(z.enum(['SINGLE', 'WEEKLY', 'MONTHLY'])).optional(),
  financialAllocation: z.enum(['CAREPULSE', 'PROVIDER', 'PROPORTIONAL']).optional(),
  reason: z.string().trim().max(500).optional(),
});

export class CouponController {
  constructor(private readonly prisma: PrismaClient) {}

  getCoupons = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const isActiveParam = req.query.isActive;
      const codeParam = typeof req.query.code === 'string' ? req.query.code.trim() : undefined;

      const where: any = {};
      if (isActiveParam !== undefined) where.isActive = isActiveParam === 'true';
      if (codeParam) where.code = { contains: codeParam.toUpperCase(), mode: 'insensitive' };

      const coupons = await this.prisma.coupon.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      });

      return res.json({ success: true, coupons: coupons.map(serializeCoupon) });
    } catch (err) {
      return next(err);
    }
  };

  createCoupon = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = createCouponSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid coupon payload.' });
      }
      const d = parsed.data;
      const normalizedCode = d.code.toUpperCase();

      const existing = await this.prisma.coupon.findUnique({ where: { code: normalizedCode } });
      if (existing) {
        return res.status(400).json({ success: false, message: `Coupon with code "${normalizedCode}" already exists` });
      }

      const discType = (d.discountType || 'PERCENTAGE') as DiscountType;
      if (discType === DiscountType.PERCENTAGE && (d.discountValue <= 0 || d.discountValue > 100)) {
        return res.status(400).json({ success: false, message: 'Percentage discount must be between 1 and 100' });
      }

      const serviceIds = (d.applicableServiceIds || d.applicableServices || []).filter((id) =>
        /^[0-9a-f-]{36}$/i.test(id)
      );

      const created = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.coupon.create({
          data: {
            code: normalizedCode,
            description: d.description || '',
            discountType: discType,
            discountValue: d.discountValue,
            maxDiscount: d.maxDiscount != null ? d.maxDiscount : null,
            minBookingAmount: d.minBookingAmount ?? 0,
            startDate: d.startDate ? new Date(d.startDate) : new Date(),
            expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
            usageLimit: d.usageLimit ?? 1000,
            perCustomerLimit: d.perCustomerLimit ?? 1,
            applicableCategories: d.applicableCategories || [],
            applicableServiceIds: serviceIds,
            applicablePlans: (d.applicablePlans || []) as BookingPlan[],
            financialAllocation: (d.financialAllocation || 'CAREPULSE') as CouponAllocation,
            isActive: true,
          },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.COUPON,
            targetId: coupon.id,
            targetName: coupon.code,
            action: 'CREATE_COUPON',
            oldValues: {},
            newValues: serializeCoupon(coupon) as any,
            reason: d.reason || 'Created new promotional coupon code',
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.coupon.created',
          aggregateId: coupon.id,
          payload: { couponId: coupon.id, code: coupon.code },
        });

        return coupon;
      });

      return res.status(201).json({
        success: true,
        message: 'Coupon created successfully',
        coupon: serializeCoupon(created),
      });
    } catch (err) {
      return next(err);
    }
  };

  updateCoupon = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await this.prisma.coupon.findFirst({ where: { OR: [{ id }, { legacyMongoId: id }] } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Coupon not found' });
      }

      const d = req.body || {};
      const serviceIds = d.applicableServiceIds || d.applicableServices;

      const updated = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.coupon.update({
          where: { id: existing.id },
          data: {
            description: d.description !== undefined ? String(d.description) : undefined,
            discountType: d.discountType ? (d.discountType as DiscountType) : undefined,
            discountValue: d.discountValue !== undefined ? Number(d.discountValue) : undefined,
            maxDiscount: d.maxDiscount !== undefined ? (d.maxDiscount != null ? Number(d.maxDiscount) : null) : undefined,
            minBookingAmount: d.minBookingAmount !== undefined ? Number(d.minBookingAmount) : undefined,
            startDate: d.startDate ? new Date(d.startDate) : undefined,
            expiryDate: d.expiryDate !== undefined ? (d.expiryDate ? new Date(d.expiryDate) : null) : undefined,
            usageLimit: d.usageLimit !== undefined ? Number(d.usageLimit) : undefined,
            perCustomerLimit: d.perCustomerLimit !== undefined ? Number(d.perCustomerLimit) : undefined,
            applicableCategories: Array.isArray(d.applicableCategories) ? d.applicableCategories : undefined,
            applicableServiceIds: Array.isArray(serviceIds) ? serviceIds : undefined,
            applicablePlans: Array.isArray(d.applicablePlans) ? (d.applicablePlans as BookingPlan[]) : undefined,
            financialAllocation: d.financialAllocation ? (d.financialAllocation as CouponAllocation) : undefined,
            isActive: d.isActive !== undefined ? Boolean(d.isActive) : undefined,
          },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.COUPON,
            targetId: coupon.id,
            targetName: coupon.code,
            action: 'UPDATE_COUPON',
            oldValues: serializeCoupon(existing) as any,
            newValues: serializeCoupon(coupon) as any,
            reason: d.reason || 'Updated coupon configuration',
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.coupon.updated',
          aggregateId: coupon.id,
          payload: { couponId: coupon.id, code: coupon.code },
        });

        return coupon;
      });

      return res.json({
        success: true,
        message: 'Coupon updated successfully',
        coupon: serializeCoupon(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleCouponStatus = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await this.prisma.coupon.findFirst({ where: { OR: [{ id }, { legacyMongoId: id }] } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Coupon not found' });
      }

      const nextActive = !existing.isActive;
      const updated = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.coupon.update({
          where: { id: existing.id },
          data: { isActive: nextActive },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.COUPON,
            targetId: coupon.id,
            targetName: coupon.code,
            action: 'TOGGLE_COUPON',
            oldValues: { isActive: existing.isActive },
            newValues: { isActive: nextActive },
            reason: `Coupon status toggled to ${nextActive ? 'Active' : 'Disabled'}`,
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.coupon.toggled',
          aggregateId: coupon.id,
          payload: { couponId: coupon.id, code: coupon.code, isActive: nextActive },
        });

        return coupon;
      });

      return res.json({
        success: true,
        message: `Coupon ${nextActive ? 'activated' : 'disabled'}`,
        coupon: serializeCoupon(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  deleteCoupon = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await this.prisma.coupon.findFirst({ where: { OR: [{ id }, { legacyMongoId: id }] } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Coupon not found' });
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.coupon.delete({ where: { id: existing.id } });
        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.COUPON,
            targetId: existing.id,
            targetName: existing.code,
            action: 'DELETE_COUPON',
            oldValues: serializeCoupon(existing) as any,
            newValues: { deleted: true },
            reason: 'Deleted promotional coupon',
            version: 1,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'catalog.coupon.deleted',
          aggregateId: existing.id,
          payload: { couponId: existing.id, code: existing.code },
        });
      });

      return res.json({ success: true, message: 'Coupon deleted successfully' });
    } catch (err) {
      return next(err);
    }
  };

  validateCoupon = async (req: CatalogAuthRequest, res: Response) => {
    try {
      const { code, serviceId, categorySlug, plan = 'SINGLE', amount } = req.body || {};
      if (!code) {
        return res.status(400).json({ success: false, message: 'Coupon code is required' });
      }

      const normalizedCode = String(code).trim().toUpperCase();
      const coupon = await this.prisma.coupon.findFirst({
        where: { code: normalizedCode, isActive: true },
      });
      if (!coupon) {
        return res.status(404).json({ success: false, message: 'Invalid or inactive coupon code' });
      }

      const now = new Date();
      if (coupon.expiryDate && now > coupon.expiryDate) {
        return res.status(400).json({ success: false, message: 'This coupon code has expired' });
      }
      if (coupon.startDate && now < coupon.startDate) {
        return res.status(400).json({ success: false, message: 'This coupon code is not active yet' });
      }
      if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
        return res.status(400).json({ success: false, message: 'Coupon usage limit has been reached' });
      }

      const customerId = req.user?.id || (typeof req.body?.customerId === 'string' ? req.body.customerId : undefined);
      if (customerId && coupon.perCustomerLimit > 0 && /^[0-9a-f-]{36}$/i.test(customerId)) {
        const userRedemptions = await this.prisma.couponRedemption.count({
          where: { couponId: coupon.id, customerId },
        });
        if (userRedemptions >= coupon.perCustomerLimit) {
          return res.status(400).json({
            success: false,
            message: `You have already redeemed coupon ${coupon.code} the maximum allowed number of times (${coupon.perCustomerLimit})`,
          });
        }
      }

      if (coupon.applicablePlans.length > 0 && !coupon.applicablePlans.includes(plan as BookingPlan)) {
        return res.status(400).json({
          success: false,
          message: `Coupon is valid only for ${coupon.applicablePlans.join(', ')} plans`,
        });
      }

      if (coupon.applicableCategories.length > 0 && categorySlug) {
        const matched = coupon.applicableCategories.some(
          (c) => c.toLowerCase() === String(categorySlug).toLowerCase()
        );
        if (!matched) {
          return res.status(400).json({ success: false, message: 'Coupon is not applicable for this service category' });
        }
      }

      if (coupon.applicableServiceIds.length > 0 && serviceId) {
        if (!coupon.applicableServiceIds.includes(String(serviceId))) {
          return res.status(400).json({ success: false, message: 'Coupon is not applicable for this specific service' });
        }
      }

      let customerBasePrice = Number(amount) || 0;
      let platformCommission = 0;
      let providerPayout = 0;

      if (serviceId) {
        const sid = String(serviceId);
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sid);
        const srv = await this.prisma.service.findFirst({
          where: isUuid ? { OR: [{ id: sid }, { legacyMongoId: sid }] } : { legacyMongoId: sid },
          include: { category: true, planPricing: true },
        });
        if (srv) {
          const catSlug = srv.category?.slug || categorySlug || 'physiotherapy';
          const planMap = serializePlanPricingMap(srv.planPricing);
          const hasExplicitOverride = Boolean(
            (planMap && Object.keys(planMap).length > 0) ||
              srv.commissionValue != null ||
              srv.platformCommission != null ||
              srv.providerPayout != null ||
              srv.commissionType !== 'PERCENTAGE'
          );
          const pricing = calculatePlanPricing({
            category: catSlug,
            basePrice: toNum(srv.basePrice),
            plan,
            serviceConfig: hasExplicitOverride
              ? {
                  basePrice: toNum(srv.basePrice),
                  discountPercent: toNum(srv.discountPercent),
                  commissionType: srv.commissionType,
                  commissionValue: srv.commissionValue != null ? toNum(srv.commissionValue) : undefined,
                  platformCommission: srv.platformCommission != null ? toNum(srv.platformCommission) : undefined,
                  providerPayout: srv.providerPayout != null ? toNum(srv.providerPayout) : undefined,
                  planPricing: planMap,
                }
              : undefined,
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

      const impact = applyCouponToFinancials({
        customerPrice: customerBasePrice,
        platformCommission,
        providerPayout,
        coupon: {
          code: coupon.code,
          discountType: coupon.discountType,
          discountValue: toNum(coupon.discountValue),
          maxDiscount: coupon.maxDiscount != null ? toNum(coupon.maxDiscount) : undefined,
          minBookingAmount: toNum(coupon.minBookingAmount),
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
          discountValue: toNum(coupon.discountValue),
          description: coupon.description,
          financialAllocation: coupon.financialAllocation,
        },
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err?.message || 'Coupon validation failed' });
    }
  };

  recordCouponRedemption = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { couponCode, customerId, bookingId } = req.body || {};
      if (!couponCode || !customerId || !bookingId) {
        return res.status(400).json({ success: false, message: 'couponCode, customerId, and bookingId are required' });
      }

      const normalizedCode = String(couponCode).trim().toUpperCase();
      const result = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.coupon.findUnique({ where: { code: normalizedCode } });
        if (!coupon || !coupon.isActive) {
          throw new Error('Coupon is invalid or inactive');
        }
        const custCount = await tx.couponRedemption.count({ where: { couponId: coupon.id, customerId } });
        if (coupon.perCustomerLimit > 0 && custCount >= coupon.perCustomerLimit) {
          throw new Error('Per-customer redemption limit reached');
        }
        const inc = await tx.coupon.updateMany({
          where: { id: coupon.id, usedCount: { lt: coupon.usageLimit } },
          data: { usedCount: { increment: 1 } },
        });
        if (inc.count === 0) {
          throw new Error('Coupon global usage limit exhausted');
        }
        return tx.couponRedemption.create({
          data: { couponId: coupon.id, customerId, bookingId },
        });
      });

      return res.status(201).json({ success: true, redemption: result });
    } catch (err: any) {
      if (err?.message) {
        return res.status(400).json({ success: false, message: err.message });
      }
      return next(err);
    }
  };
}

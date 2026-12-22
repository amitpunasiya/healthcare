import { BookingPlan, CommissionType, DiscountType, PricingAuditTargetType, PrismaClient, VisitChargeType } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { CatalogAuthRequest } from '../middlewares/contextAuth';
import { CatalogCacheService } from '../services/cacheService';
import { calculateSmartPrice, getActiveGlobalPricingRule } from '../services/pricingEngine';
import { calculateCommissionFromFinancialInputs } from '../utils/commissionCalculator';
import { serializeCategoryPricingConfig, serializeGlobalPricingRule, serializeService } from '../utils/serializers';

export class PricingController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cache: CatalogCacheService
  ) {}

  previewPriceCalculation = async (req: CatalogAuthRequest, res: Response) => {
    try {
      const { serviceId, categoryId, labId, plan, multiTestItems, couponDiscount, couponCode, labPricingOverride } =
        req.body || {};

      const calculation = await calculateSmartPrice(this.prisma, {
        serviceId,
        categoryId,
        labId,
        plan: plan || 'SINGLE',
        multiTestItems,
        couponDiscount: Number(couponDiscount) || 0,
        couponCode,
        labPricingOverride,
      });

      return res.json({ success: true, calculation });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err?.message || 'Price calculation failed' });
    }
  };

  getGlobalPricingRule = async (_req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const rule = await getActiveGlobalPricingRule(this.prisma);
      return res.json({ success: true, rule });
    } catch (err) {
      return next(err);
    }
  };

  updateGlobalPricingRule = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const {
        ruleName,
        defaultCommissionType,
        defaultCommissionValue,
        freeVisitingThreshold,
        defaultVisitCharge,
        packageDiscounts,
        notes,
      } = req.body || {};

      const newRule = await this.prisma.$transaction(async (tx) => {
        const currentRule = await tx.globalPricingRule.findFirst({
          where: { isActive: true },
          orderBy: { version: 'desc' },
        });
        const nextVersion = currentRule ? currentRule.version + 1 : 1;

        if (currentRule) {
          await tx.globalPricingRule.update({
            where: { id: currentRule.id },
            data: { isActive: false },
          });
        }

        const created = await tx.globalPricingRule.create({
          data: {
            ruleName: ruleName || 'Updated Global Pricing Rule',
            defaultCommissionType: (defaultCommissionType === 'FIXED' ? DiscountType.FIXED : DiscountType.PERCENTAGE),
            defaultCommissionVal: defaultCommissionValue != null ? Number(defaultCommissionValue) : 20,
            freeVisitingThreshold: freeVisitingThreshold != null ? Number(freeVisitingThreshold) : 350,
            defaultVisitCharge: defaultVisitCharge != null ? Number(defaultVisitCharge) : 30,
            weeklyDiscountPct: packageDiscounts?.WEEKLY != null ? Number(packageDiscounts.WEEKLY) : 5,
            monthlyDiscountPct: packageDiscounts?.MONTHLY != null ? Number(packageDiscounts.MONTHLY) : 8,
            isActive: true,
            version: nextVersion,
            updatedByUserId: userId,
            notes: notes || 'Global pricing parameters updated by admin',
          },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: userId,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.GLOBAL_RULE,
            targetId: created.id,
            targetName: 'GLOBAL_PRICING_RULE',
            action: 'UPDATE_GLOBAL_RULE',
            oldValues: currentRule ? (serializeGlobalPricingRule(currentRule) as any) : {},
            newValues: serializeGlobalPricingRule(created) as any,
            reason: notes || 'Admin updated global pricing rule',
            version: nextVersion,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.pricing.global_updated',
          aggregateId: created.id,
          payload: serializeGlobalPricingRule(created),
        });

        return created;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: 'Global pricing rule updated successfully',
        rule: serializeGlobalPricingRule(newRule),
      });
    } catch (err) {
      return next(err);
    }
  };

  getCategoryPricingRules = async (_req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const configs = await this.prisma.categoryPricingConfig.findMany({
        include: { category: true, planDefaults: true },
      });
      return res.json({ success: true, configs: configs.map(serializeCategoryPricingConfig) });
    } catch (err) {
      return next(err);
    }
  };

  updateCategoryPricingRule = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { categoryId, categorySlug, defaultCommissionType, defaultCommissionValue, plans, notes } = req.body || {};

      if (!categoryId && !categorySlug) {
        return res.status(400).json({ success: false, message: 'categoryId or categorySlug is required' });
      }

      const category = await this.prisma.serviceCategory.findFirst({
        where: categoryId ? { OR: [{ id: categoryId }, { legacyMongoId: categoryId }] } : { slug: categorySlug },
      });
      if (!category) {
        return res.status(404).json({ success: false, message: 'Category not found' });
      }

      const fullConfig = await this.prisma.$transaction(async (tx) => {
        const prev = await tx.categoryPricingConfig.findUnique({
          where: { categoryId: category.id },
          include: { planDefaults: true },
        });

        const cfg = await tx.categoryPricingConfig.upsert({
          where: { categoryId: category.id },
          create: {
            categoryId: category.id,
            categorySlug: category.slug,
            defaultCommissionType: (defaultCommissionType || 'PERCENTAGE') as CommissionType,
            defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : 20,
            updatedByUserId: userId,
          },
          update: {
            defaultCommissionType: defaultCommissionType ? (defaultCommissionType as CommissionType) : undefined,
            defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : undefined,
            updatedByUserId: userId,
          },
        });

        if (plans && typeof plans === 'object') {
          for (const [planKey, detailRaw] of Object.entries(plans)) {
            if (!['SINGLE', 'WEEKLY', 'MONTHLY'].includes(planKey) || !detailRaw) continue;
            const d = detailRaw as any;
            await tx.categoryPricingPlanDefault.upsert({
              where: {
                categoryPricingConfigId_plan: { categoryPricingConfigId: cfg.id, plan: planKey as BookingPlan },
              },
              create: {
                categoryPricingConfigId: cfg.id,
                plan: planKey as BookingPlan,
                customerPrice: d.customerPrice != null ? Number(d.customerPrice) : null,
                platformCommission: d.platformCommission != null ? Number(d.platformCommission) : null,
                providerPayout: d.providerPayout != null ? Number(d.providerPayout) : null,
                commissionType: (d.commissionType || 'PERCENTAGE') as CommissionType,
                commissionValue: d.commissionValue != null ? Number(d.commissionValue) : null,
                discountPercent: d.discountPercent != null ? Number(d.discountPercent) : 0,
                isActive: d.isActive !== false,
              },
              update: {
                customerPrice: d.customerPrice != null ? Number(d.customerPrice) : null,
                platformCommission: d.platformCommission != null ? Number(d.platformCommission) : null,
                providerPayout: d.providerPayout != null ? Number(d.providerPayout) : null,
                commissionType: d.commissionType ? (d.commissionType as CommissionType) : undefined,
                commissionValue: d.commissionValue != null ? Number(d.commissionValue) : null,
                discountPercent: d.discountPercent != null ? Number(d.discountPercent) : 0,
                isActive: d.isActive !== false,
              },
            });
          }
        }

        const loaded = await tx.categoryPricingConfig.findUniqueOrThrow({
          where: { id: cfg.id },
          include: { category: true, planDefaults: true },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: userId,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.CATEGORY,
            targetId: category.id,
            targetName: `CATEGORY_${category.name.toUpperCase()}`,
            action: 'UPDATE_CATEGORY_PRICING',
            categoryName: category.name,
            oldValues: prev ? (serializeCategoryPricingConfig(prev) as any) : {},
            newValues: serializeCategoryPricingConfig(loaded) as any,
            reason: notes || `Admin updated pricing for category ${category.name}`,
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.pricing.category_updated',
          aggregateId: category.id,
          payload: { categoryId: category.id, categorySlug: category.slug },
        });

        return loaded;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: `Category pricing for "${category.name}" updated`,
        config: serializeCategoryPricingConfig(fullConfig),
      });
    } catch (err) {
      return next(err);
    }
  };

  updateServicePricing = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;
      const { basePrice, originalPrice, discountPercent, visitChargeType, visitChargeAmount, planPricing, commissionType, commissionValue, notes } =
        req.body || {};

      const existing = await this.prisma.service.findFirst({
        where: { OR: [{ id }, { legacyMongoId: id }] },
        include: { category: true, planPricing: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Service not found' });
      }

      const newBase = basePrice != null ? Number(basePrice) : Number(existing.basePrice);
      const newDisc = discountPercent != null ? Number(discountPercent) : Number(existing.discountPercent);
      const financials = calculateCommissionFromFinancialInputs({
        basePrice: newBase,
        discountPercent: newDisc,
        commissionType: commissionType || existing.commissionType || 'PERCENTAGE',
        commissionValue: commissionValue != null ? Number(commissionValue) : Number(existing.commissionValue ?? 20),
        platformCommission: existing.platformCommission != null ? Number(existing.platformCommission) : undefined,
        providerPayout: existing.providerPayout != null ? Number(existing.providerPayout) : undefined,
      });

      if (!financials.reconciled) {
        return res.status(400).json({ success: false, message: financials.error });
      }

      const nextVersion = existing.pricingVersion + 1;

      const updated = await this.prisma.$transaction(async (tx) => {
        const vType =
          visitChargeType !== undefined
            ? visitChargeType === 'PAID'
              ? VisitChargeType.PAID
              : VisitChargeType.FREE
            : visitChargeAmount != null && Number(visitChargeAmount) > 0
            ? VisitChargeType.PAID
            : existing.visitChargeType;

        const srv = await tx.service.update({
          where: { id: existing.id },
          data: {
            basePrice: financials.basePrice,
            originalPrice: originalPrice != null ? Number(originalPrice) : existing.originalPrice,
            discountPercent: financials.discountPercent,
            visitChargeType: vType,
            visitChargeAmount: visitChargeAmount != null ? Number(visitChargeAmount) : existing.visitChargeAmount,
            commissionType: financials.commissionType as CommissionType,
            commissionValue: financials.commissionValue,
            platformCommission: financials.platformCommission,
            providerPayout: financials.providerPayout,
            pricingVersion: nextVersion,
            pricingEffectiveDate: new Date(),
          },
        });

        if (planPricing && typeof planPricing === 'object') {
          for (const [planKey, detailRaw] of Object.entries(planPricing)) {
            if (!['SINGLE', 'WEEKLY', 'MONTHLY'].includes(planKey) || !detailRaw) continue;
            const d = detailRaw as any;
            await tx.servicePlanPricing.upsert({
              where: { serviceId_plan: { serviceId: srv.id, plan: planKey as BookingPlan } },
              create: {
                serviceId: srv.id,
                plan: planKey as BookingPlan,
                customerPrice: Number(d.customerPrice),
                platformCommission: Number(d.platformCommission),
                providerPayout: Number(d.providerPayout),
                discountPercent: Number(d.discountPercent || 0),
                isActive: d.isActive !== false,
              },
              update: {
                customerPrice: Number(d.customerPrice),
                platformCommission: Number(d.platformCommission),
                providerPayout: Number(d.providerPayout),
                discountPercent: Number(d.discountPercent || 0),
                isActive: d.isActive !== false,
              },
            });
          }
        }

        const full = await tx.service.findUniqueOrThrow({
          where: { id: srv.id },
          include: { category: true, planPricing: true },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: userId,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.SERVICE,
            targetId: srv.id,
            targetName: srv.name,
            action: 'UPDATE_SERVICE_PRICING',
            categoryName: existing.category.name,
            oldValues: {
              basePrice: Number(existing.basePrice),
              pricingVersion: existing.pricingVersion,
            },
            newValues: {
              basePrice: Number(srv.basePrice),
              visitChargeType: srv.visitChargeType,
              visitChargeAmount: Number(srv.visitChargeAmount),
              pricingVersion: nextVersion,
            },
            reason: notes || 'Admin updated individual service pricing',
            version: nextVersion,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.pricing.service_updated',
          aggregateId: srv.id,
          payload: { serviceId: srv.id, pricingVersion: nextVersion, basePrice: Number(srv.basePrice) },
        });

        return full;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: `Pricing updated for "${updated.name}"`,
        service: serializeService(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  getPricingAuditHistory = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const logs = await this.prisma.pricingAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
      });

      return res.json({ success: true, count: logs.length, logs });
    } catch (err) {
      return next(err);
    }
  };
}

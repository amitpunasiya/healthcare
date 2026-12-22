import { Request, Response, NextFunction } from 'express';
import GlobalPricingRule, { IGlobalPricingRule } from '../models/GlobalPricingRule';
import CategoryPricingConfig from '../models/CategoryPricingConfig';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import LabProfile from '../models/LabProfile';
import PricingAuditLog from '../models/PricingAuditLog';
import { calculateSmartPrice, getActiveGlobalPricingRule } from '../services/pricingEngine';

// 1. Dynamic Pricing Calculator Preview (Live Backend Authoritative Preview)
export const previewPriceCalculation = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { serviceId, categoryId, labId, plan, multiTestItems, couponDiscount, couponCode } = req.body;

    const result = await calculateSmartPrice({
      serviceId,
      categoryId,
      labId,
      plan: plan || 'SINGLE',
      multiTestItems,
      couponDiscount: Number(couponDiscount) || 0,
      couponCode,
    });

    return res.json({ success: true, calculation: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message || 'Price calculation failed' });
  }
};

// 2. Global Pricing Rule Management
export const getGlobalPricingRule = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rule = await getActiveGlobalPricingRule();
    return res.json({ success: true, rule });
  } catch (error) {
    next(error);
  }
};

export const updateGlobalPricingRule = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const {
      ruleName,
      defaultCommissionType,
      defaultCommissionValue,
      freeVisitingThreshold,
      defaultVisitCharge,
      packageDiscounts,
      notes,
    } = req.body;

    let currentRule = await GlobalPricingRule.findOne({ isActive: true }).sort({ version: -1 });
    const nextVersion = currentRule ? currentRule.version + 1 : 1;

    if (currentRule) {
      currentRule.isActive = false;
      await currentRule.save();
    }

    const newRule = await GlobalPricingRule.create({
      ruleName: ruleName || 'Updated Global Pricing Rule',
      defaultCommissionType: defaultCommissionType || 'PERCENTAGE',
      defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : 20,
      freeVisitingThreshold: freeVisitingThreshold != null ? Number(freeVisitingThreshold) : 350,
      defaultVisitCharge: defaultVisitCharge != null ? Number(defaultVisitCharge) : 30,
      packageDiscounts: {
        WEEKLY: packageDiscounts?.WEEKLY != null ? Number(packageDiscounts.WEEKLY) : 5,
        MONTHLY: packageDiscounts?.MONTHLY != null ? Number(packageDiscounts.MONTHLY) : 8,
      },
      isActive: true,
      version: nextVersion,
      updatedBy: userId,
      notes: notes || 'Global pricing parameters updated by admin',
    });

    // Audit Log
    try {
      await PricingAuditLog.create({
        serviceId: null,
        serviceName: 'GLOBAL_PRICING_RULE',
        action: 'UPDATE_GLOBAL_RULE',
        changedBy: userId,
        newValues: {
          defaultCommissionValue: newRule.defaultCommissionValue,
          freeVisitingThreshold: newRule.freeVisitingThreshold,
          defaultVisitCharge: newRule.defaultVisitCharge,
          version: newRule.version,
        },
        reason: notes || 'Admin updated global pricing rule',
      });
    } catch (_) {}

    return res.json({ success: true, message: 'Global pricing rule updated successfully', rule: newRule });
  } catch (error) {
    next(error);
  }
};

// 3. Category Pricing Rules Management
export const getCategoryPricingRules = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const configs = await CategoryPricingConfig.find().populate('categoryId', 'name slug iconName');
    return res.json({ success: true, configs });
  } catch (error) {
    next(error);
  }
};

export const updateCategoryPricingRule = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const { categoryId, categorySlug, defaultCommissionType, defaultCommissionValue, plans, notes } = req.body;

    if (!categoryId && !categorySlug) {
      return res.status(400).json({ success: false, message: 'categoryId or categorySlug is required' });
    }

    const category = await ServiceCategory.findOne(
      categoryId ? { _id: categoryId } : { slug: categorySlug }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    let config = await CategoryPricingConfig.findOne({ categoryId: category._id });
    if (!config) {
      config = new CategoryPricingConfig({
        categoryId: category._id,
        categorySlug: category.slug,
        defaultCommissionType: defaultCommissionType || 'PERCENTAGE',
        defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : 20,
        plans: plans || {},
        updatedBy: userId,
      });
    } else {
      if (defaultCommissionType) config.defaultCommissionType = defaultCommissionType;
      if (defaultCommissionValue != null) config.defaultCommissionValue = Number(defaultCommissionValue);
      if (plans) config.plans = plans;
      config.updatedBy = userId;
    }

    await config.save();

    // Audit Log
    try {
      await PricingAuditLog.create({
        serviceId: null,
        serviceName: `CATEGORY_${category.name.toUpperCase()}`,
        action: 'UPDATE_CATEGORY_PRICING',
        changedBy: userId,
        newValues: { plans: config.plans, defaultCommissionValue: config.defaultCommissionValue },
        reason: notes || `Admin updated pricing for category ${category.name}`,
      });
    } catch (_) {}

    return res.json({ success: true, message: `Category pricing for "${category.name}" updated`, config });
  } catch (error) {
    next(error);
  }
};

// 4. Individual Service Pricing Management
export const updateServicePricing = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const {
      basePrice,
      originalPrice,
      discountPercent,
      visitChargeType,
      visitChargeAmount,
      planPricing,
      commissionType,
      commissionValue,
      notes,
    } = req.body;

    const service = await Service.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }

    if (basePrice != null) service.basePrice = Number(basePrice);
    if (originalPrice != null) service.originalPrice = Number(originalPrice);
    if (discountPercent != null) service.discountPercent = Number(discountPercent);
    if (visitChargeType) service.visitChargeType = visitChargeType;
    if (visitChargeAmount != null) service.visitChargeAmount = Number(visitChargeAmount);
    if (planPricing) service.planPricing = planPricing;
    if (commissionType) service.commissionType = commissionType;
    if (commissionValue != null) service.commissionValue = Number(commissionValue);

    service.pricingVersion = (service.pricingVersion || 1) + 1;
    service.pricingEffectiveDate = new Date();

    await service.save();

    // Audit Log
    try {
      await PricingAuditLog.create({
        serviceId: service._id,
        serviceName: service.name,
        action: 'UPDATE_SERVICE_PRICING',
        changedBy: userId,
        newValues: {
          basePrice: service.basePrice,
          originalPrice: service.originalPrice,
          visitChargeType: service.visitChargeType,
          visitChargeAmount: service.visitChargeAmount,
          planPricing: service.planPricing,
          pricingVersion: service.pricingVersion,
        },
        reason: notes || 'Admin updated individual service pricing',
      });
    } catch (_) {}

    return res.json({ success: true, message: `Pricing updated for "${service.name}"`, service });
  } catch (error) {
    next(error);
  }
};

// 5. Pricing Audit History
export const getPricingAuditHistory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { limit = 50 } = req.query;
    const logs = await PricingAuditLog.find()
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .populate('changedBy', 'fullName email role');

    return res.json({ success: true, count: logs.length, logs });
  } catch (error) {
    next(error);
  }
};


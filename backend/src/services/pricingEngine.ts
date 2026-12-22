import mongoose from 'mongoose';
import Service, { IService } from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import CategoryPricingConfig from '../models/CategoryPricingConfig';
import GlobalPricingRule, { IGlobalPricingRule } from '../models/GlobalPricingRule';
import LabProfile from '../models/LabProfile';

export interface IPricingCalculationInput {
  serviceId?: string | mongoose.Types.ObjectId;
  categoryId?: string | mongoose.Types.ObjectId;
  labId?: string | mongoose.Types.ObjectId;
  plan?: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  multiTestItems?: Array<{
    serviceId: string | mongoose.Types.ObjectId;
    name?: string;
  }>;
  couponDiscount?: number;
  couponCode?: string;
}

export interface ITestItemCalculation {
  serviceId: string;
  name: string;
  originalPrice: number;
  discountedPrice: number;
  discountPercent: number;
  platformCommission: number;
  centreEarnings: number;
  visitChargeType?: 'FREE' | 'PAID';
  visitChargeAmount?: number;
}

export interface IPricingCalculationResult {
  plan: 'SINGLE' | 'WEEKLY' | 'MONTHLY';
  categorySlug: string;
  originalMrp: number;
  customerPrice: number;
  discountAmount: number;
  discountPercent: number;
  platformCommission: number;
  providerEarnings: number;
  visitingCharges: number;
  visitingChargeWaived: boolean;
  couponDiscount: number;
  finalPayableAmount: number;
  settlementAmount: number; // payable to provider/centre
  items?: ITestItemCalculation[];
  pricingRuleApplied: {
    level: 'CENTRE' | 'SERVICE' | 'CATEGORY' | 'GLOBAL';
    version: number;
    ruleId?: string;
    description: string;
  };
}

/**
 * Fetch or seed default GlobalPricingRule singleton
 */
export async function getActiveGlobalPricingRule(): Promise<IGlobalPricingRule> {
  let rule = await GlobalPricingRule.findOne({ isActive: true }).sort({ version: -1 });
  if (!rule) {
    rule = await GlobalPricingRule.create({
      ruleName: 'Standard Vitlojas Global Rule',
      defaultCommissionType: 'PERCENTAGE',
      defaultCommissionValue: 20,
      freeVisitingThreshold: 350,
      defaultVisitCharge: 30,
      packageDiscounts: {
        WEEKLY: 5,
        MONTHLY: 8,
      },
      isActive: true,
      version: 1,
      notes: 'Initial default global pricing rule',
    });
  }
  return rule;
}

/**
 * Authoritative Smart Pricing Engine
 * Hierarchical Resolution: CENTRE > INDIVIDUAL SERVICE > CATEGORY > GLOBAL
 */
export async function calculateSmartPrice(
  input: IPricingCalculationInput
): Promise<IPricingCalculationResult> {
  const globalRule = await getActiveGlobalPricingRule();
  const plan = input.plan || 'SINGLE';
  const couponDiscount = Math.max(0, Number(input.couponDiscount) || 0);

  // CASE 1: Multi-Test Diagnostic Cart / Booking Calculation
  if (input.multiTestItems && input.multiTestItems.length > 0) {
    return calculateMultiTestDiagnosticPrice(input, globalRule);
  }

  // CASE 2: Single Service (Therapy or Single Blood Test)
  if (!input.serviceId) {
    throw new Error('serviceId or multiTestItems is required for price calculation');
  }

  const service = await Service.findById(input.serviceId).populate('categoryId');
  if (!service) {
    throw new Error(`Service not found with id: ${input.serviceId}`);
  }

  const category = service.categoryId as any;
  const categorySlug = category?.slug || 'general';

  // Check Category Config (Level 2)
  const categoryConfig = await CategoryPricingConfig.findOne({
    $or: [
      { categoryId: category?._id },
      { categorySlug: categorySlug },
    ],
  });

  // Check Diagnostic Centre Override if labId provided (Level 4 / Top Priority for labs)
  let centreOverridePrice: number | null = null;
  let centreVisitingThreshold = globalRule.freeVisitingThreshold; // default 350
  let centreVisitingCharge = globalRule.defaultVisitCharge; // default 30

  if (input.labId) {
    const lab = await LabProfile.findById(input.labId);
    if (lab) {
      if (lab.visitingChargeThreshold != null) centreVisitingThreshold = lab.visitingChargeThreshold;
      if (lab.visitingChargeAmount != null) centreVisitingCharge = lab.visitingChargeAmount;

      if (lab.customPricing && Array.isArray(lab.customPricing)) {
        const customEntry = lab.customPricing.find(
          (cp) => cp.serviceId.toString() === service._id.toString() && cp.isEnabled
        );
        if (customEntry && customEntry.customPrice != null) {
          centreOverridePrice = customEntry.customPrice;
        }
      }
    }
  }

  // Hierarchy Resolution:
  let originalMrp = service.originalPrice || service.basePrice;
  let customerPrice = service.basePrice;
  let platformCommission = 0;
  let providerEarnings = 0;
  let discountPercent = service.discountPercent || 0;
  let ruleLevel: 'CENTRE' | 'SERVICE' | 'CATEGORY' | 'GLOBAL' = 'GLOBAL';
  let ruleVersion = service.pricingVersion || 1;
  let ruleDesc = 'Calculated via Global Fallback Rule';

  // 1. Diagnostic Centre Custom Pricing Override
  if (centreOverridePrice != null) {
    ruleLevel = 'CENTRE';
    customerPrice = centreOverridePrice;
    originalMrp = Math.max(originalMrp, customerPrice);
    discountPercent = originalMrp > 0 ? Math.round(((originalMrp - customerPrice) / originalMrp) * 100) : 0;
    // 20% platform commission on blood tests
    platformCommission = Math.round(customerPrice * 0.2);
    providerEarnings = customerPrice - platformCommission;
    ruleDesc = `Diagnostic Centre Custom Price: ₹${customerPrice}`;
  }
  // 2. Individual Service Plan Pricing (Level 3)
  else if (service.planPricing && service.planPricing[plan] && service.planPricing[plan]?.isActive) {
    ruleLevel = 'SERVICE';
    const detail = service.planPricing[plan]!;
    customerPrice = detail.customerPrice;
    platformCommission = detail.platformCommission;
    providerEarnings = detail.providerPayout;
    discountPercent = detail.discountPercent || 0;
    ruleDesc = `Individual Service Rule: ${plan} Plan`;
  }
  // 3. Category Pricing Configuration (Level 2)
  else if (categoryConfig && categoryConfig.plans && categoryConfig.plans[plan] && categoryConfig.plans[plan]?.isActive) {
    ruleLevel = 'CATEGORY';
    const catPlan = categoryConfig.plans[plan]!;
    customerPrice = catPlan.customerPrice != null ? catPlan.customerPrice : service.basePrice;
    platformCommission = catPlan.platformCommission != null ? catPlan.platformCommission : Math.round(customerPrice * 0.2);
    providerEarnings = catPlan.providerPayout != null ? catPlan.providerPayout : customerPrice - platformCommission;
    discountPercent = catPlan.discountPercent || 0;
    ruleDesc = `Category Pricing Rule: ${categorySlug} (${plan} Plan)`;
  }
  // 4. Configurable Defaults by Category Category Rules
  else if (categorySlug === 'physiotherapy') {
    ruleLevel = 'CATEGORY';
    if (plan === 'SINGLE') {
      customerPrice = 450;
      platformCommission = 50;
      providerEarnings = 400;
    } else if (plan === 'WEEKLY') {
      customerPrice = 440;
      platformCommission = 30;
      providerEarnings = 410;
    } else if (plan === 'MONTHLY') {
      customerPrice = 430;
      platformCommission = 20;
      providerEarnings = 410;
    }
    discountPercent = originalMrp > 0 ? Math.round(((originalMrp - customerPrice) / originalMrp) * 100) : 25;
    ruleDesc = `Physiotherapy Configured Rule: ${plan} (Price ₹${customerPrice}, Platform ₹${platformCommission}, Provider ₹${providerEarnings})`;
  } else if (categorySlug === 'occupational-therapy') {
    ruleLevel = 'CATEGORY';
    if (plan === 'SINGLE') {
      customerPrice = 550;
      platformCommission = 50;
      providerEarnings = 500;
    } else if (plan === 'WEEKLY') {
      customerPrice = 540;
      platformCommission = 30;
      providerEarnings = 510;
    } else if (plan === 'MONTHLY') {
      customerPrice = 530;
      platformCommission = 20;
      providerEarnings = 510;
    }
    discountPercent = originalMrp > 0 ? Math.round(((originalMrp - customerPrice) / originalMrp) * 100) : 27;
    ruleDesc = `Occupational Therapy Configured Rule: ${plan} (Price ₹${customerPrice}, Platform ₹${platformCommission}, Provider ₹${providerEarnings})`;
  } else if (categorySlug === 'elder-care') {
    ruleLevel = 'CATEGORY';
    const baseElderPrice = service.basePrice;
    if (plan === 'WEEKLY') {
      // Weekly: 5% customer discount, 15% platform commission
      customerPrice = Math.round(baseElderPrice * 0.95);
      platformCommission = Math.round(customerPrice * 0.15);
      providerEarnings = customerPrice - platformCommission;
      discountPercent = 5;
    } else if (plan === 'MONTHLY') {
      // Monthly: 8% customer discount, 12% platform commission
      customerPrice = Math.round(baseElderPrice * 0.92);
      platformCommission = Math.round(customerPrice * 0.12);
      providerEarnings = customerPrice - platformCommission;
      discountPercent = 8;
    } else {
      customerPrice = baseElderPrice;
      platformCommission = Math.round(customerPrice * 0.2);
      providerEarnings = customerPrice - platformCommission;
      discountPercent = service.discountPercent || 20;
    }
    ruleDesc = `Elder Care Configured Rule: ${plan} (Price ₹${customerPrice}, Platform ₹${platformCommission}, Provider ₹${providerEarnings})`;
  } else {
    // Global Rule Fallback (Level 1)
    ruleLevel = 'GLOBAL';
    const commVal = globalRule.defaultCommissionValue || 20;
    customerPrice = service.basePrice;
    platformCommission = Math.round((customerPrice * commVal) / 100);
    providerEarnings = customerPrice - platformCommission;
    ruleDesc = `Global Rule: ${commVal}% commission`;
  }

  // Visiting Charge Calculation:
  // Authoritative ₹350 Rule:
  // If discounted test price > threshold (strictly > 350) -> FREE (₹0).
  // If <= threshold -> applicable visit charge.
  let visitingCharges = 0;
  let visitingChargeWaived = false;

  const isBloodTest = categorySlug === 'lab-test' || categorySlug === 'lab-tests' || Boolean(service.testCategory);
  if (isBloodTest) {
    if (service.visitChargeType === 'FREE') {
      visitingCharges = 0;
      visitingChargeWaived = true;
    } else {
      const threshold = centreVisitingThreshold;
      if (customerPrice > threshold) {
        visitingCharges = 0;
        visitingChargeWaived = true;
      } else {
        visitingCharges = service.visitChargeAmount != null ? service.visitChargeAmount : centreVisitingCharge;
        visitingChargeWaived = false;
      }
    }
  }

  const discountAmount = Math.max(0, originalMrp - customerPrice);
  const finalPayableAmount = Math.max(0, customerPrice + visitingCharges - couponDiscount);
  const settlementAmount = providerEarnings;

  return {
    plan,
    categorySlug,
    originalMrp,
    customerPrice,
    discountAmount,
    discountPercent,
    platformCommission,
    providerEarnings,
    visitingCharges,
    visitingChargeWaived,
    couponDiscount,
    finalPayableAmount,
    settlementAmount,
    pricingRuleApplied: {
      level: ruleLevel,
      version: ruleVersion,
      ruleId: service._id.toString(),
      description: ruleDesc,
    },
  };
}

/**
 * Multi-Test Combined Diagnostic Calculation
 * Applies the Authoritative ₹350 Booking-Level Rule to the combined subtotal.
 */
async function calculateMultiTestDiagnosticPrice(
  input: IPricingCalculationInput,
  globalRule: IGlobalPricingRule
): Promise<IPricingCalculationResult> {
  const serviceIds = input.multiTestItems!.map((item) => item.serviceId);
  const services = await Service.find({ _id: { $in: serviceIds } });

  let centreVisitingThreshold = globalRule.freeVisitingThreshold; // default 350
  let centreVisitingCharge = globalRule.defaultVisitCharge; // default 30
  let labCustomPricingMap = new Map<string, number>();

  if (input.labId) {
    const lab = await LabProfile.findById(input.labId);
    if (lab) {
      if (lab.visitingChargeThreshold != null) centreVisitingThreshold = lab.visitingChargeThreshold;
      if (lab.visitingChargeAmount != null) centreVisitingCharge = lab.visitingChargeAmount;
      if (lab.customPricing && Array.isArray(lab.customPricing)) {
        for (const cp of lab.customPricing) {
          if (cp.isEnabled && cp.customPrice != null) {
            labCustomPricingMap.set(cp.serviceId.toString(), cp.customPrice);
          }
        }
      }
    }
  }

  let totalOriginalMrp = 0;
  let totalCustomerSubtotal = 0;
  let totalPlatformCommission = 0;
  let totalCentreEarnings = 0;
  const calculatedItems: ITestItemCalculation[] = [];

  for (const itemInput of input.multiTestItems!) {
    const srv = services.find((s) => s._id.toString() === itemInput.serviceId.toString());
    if (!srv) continue;

    const originalMrp = srv.originalPrice || srv.basePrice;
    // Check centre custom price override
    const centrePrice = labCustomPricingMap.get(srv._id.toString());
    const finalItemPrice = centrePrice != null ? centrePrice : srv.basePrice;
    const discountPercent = originalMrp > 0 ? Math.round(((originalMrp - finalItemPrice) / originalMrp) * 100) : 0;

    // 20% platform commission on diagnostic blood tests
    const comm = Math.round(finalItemPrice * 0.2);
    const centreEarn = finalItemPrice - comm;

    totalOriginalMrp += originalMrp;
    totalCustomerSubtotal += finalItemPrice;
    totalPlatformCommission += comm;
    totalCentreEarnings += centreEarn;

    calculatedItems.push({
      serviceId: srv._id.toString(),
      name: srv.name,
      originalPrice: originalMrp,
      discountedPrice: finalItemPrice,
      discountPercent,
      platformCommission: comm,
      centreEarnings: centreEarn,
      visitChargeType: srv.visitChargeType,
      visitChargeAmount: srv.visitChargeAmount,
    });
  }

  // AUTHORITATIVE ₹350 BOOKING-LEVEL RULE:
  // Evaluated once per home-collection booking across the combined discounted subtotal.
  // If subtotal strictly > 350 -> visiting charge = 0 (FREE).
  // If subtotal <= 350 -> apply applicable visiting charge (default ₹30 or max individual).
  let visitingCharges = 0;
  let visitingChargeWaived = false;

  // Check if any test in the cart explicitly carries FREE visit charge as an individual override
  const allTestsFree = calculatedItems.every((it) => it.visitChargeType === 'FREE');

  if (totalCustomerSubtotal > centreVisitingThreshold || allTestsFree) {
    visitingCharges = 0;
    visitingChargeWaived = true;
  } else {
    // If subtotal <= 350, charge the configured visiting charge
    const configuredCharges = calculatedItems
      .filter((it) => it.visitChargeType === 'PAID' && (it.visitChargeAmount ?? 0) > 0)
      .map((it) => it.visitChargeAmount!);

    if (configuredCharges.length > 0) {
      visitingCharges = Math.max(...configuredCharges);
    } else {
      visitingCharges = centreVisitingCharge;
    }
    visitingChargeWaived = false;
  }

  const couponDiscount = Math.max(0, Number(input.couponDiscount) || 0);
  const finalPayableAmount = Math.max(0, totalCustomerSubtotal + visitingCharges - couponDiscount);
  const discountAmount = Math.max(0, totalOriginalMrp - totalCustomerSubtotal);
  const overallDiscountPercent =
    totalOriginalMrp > 0 ? Math.round((discountAmount / totalOriginalMrp) * 100) : 0;

  return {
    plan: 'SINGLE',
    categorySlug: 'lab-test',
    originalMrp: totalOriginalMrp,
    customerPrice: totalCustomerSubtotal,
    discountAmount,
    discountPercent: overallDiscountPercent,
    platformCommission: totalPlatformCommission,
    providerEarnings: totalCentreEarnings,
    visitingCharges,
    visitingChargeWaived,
    couponDiscount,
    finalPayableAmount,
    settlementAmount: totalCentreEarnings,
    items: calculatedItems,
    pricingRuleApplied: {
      level: labCustomPricingMap.size > 0 ? 'CENTRE' : 'GLOBAL',
      version: 1,
      description: `Multi-Test Combined Rule (${calculatedItems.length} tests): Subtotal ₹${totalCustomerSubtotal}. ${
        visitingChargeWaived
          ? `Subtotal > ₹${centreVisitingThreshold} (FREE Visiting Charges)`
          : `Subtotal <= ₹${centreVisitingThreshold} (Visiting Charges: ₹${visitingCharges})`
      }`,
    },
  };
}


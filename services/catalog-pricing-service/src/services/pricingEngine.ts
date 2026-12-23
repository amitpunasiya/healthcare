import { BookingPlan, CommissionType, DiscountType, PricingAuditTargetType, PrismaClient, VisitChargeType } from '@prisma/client';
import { catalogConfig } from '../config';
import {
  BookingPlanType,
  calculateCommissionFromFinancialInputs,
  calculatePlanPricing,
  resolveBookingPlan,
} from '../utils/commissionCalculator';
import { serializeCategoryPricingConfig, serializeGlobalPricingRule, serializePlanPricingMap, toNum } from '../utils/serializers';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildServiceIdWhere(rawId: string) {
  return UUID_REGEX.test(rawId)
    ? { OR: [{ id: rawId }, { legacyMongoId: rawId }] }
    : { legacyMongoId: rawId };
}

export interface LabPricingContext {
  visitingChargeThreshold?: number;
  visitingChargeAmount?: number;
  customPricing?: Array<{
    serviceId: string;
    customPrice: number;
    isEnabled: boolean;
  }>;
}

export interface PricingCalculationInput {
  serviceId?: string;
  categoryId?: string;
  labId?: string;
  plan?: BookingPlanType | string;
  multiTestItems?: Array<{ serviceId: string; name?: string }>;
  couponDiscount?: number;
  couponCode?: string;
  labPricingOverride?: LabPricingContext;
}

export interface TestItemCalculation {
  serviceId: string;
  name: string;
  originalPrice: number;
  discountedPrice: number;
  discountPercent: number;
  platformCommission: number;
  centreEarnings: number;
  visitChargeType: string;
  visitChargeAmount: number;
}

export interface PricingCalculationResult {
  plan: BookingPlanType;
  categoryId?: string;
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
  settlementAmount: number;
  items?: TestItemCalculation[];
  pricingRuleApplied: {
    level: 'CENTRE' | 'SERVICE' | 'CATEGORY' | 'GLOBAL';
    version: number;
    ruleId?: string;
    description: string;
  };
}

export async function getActiveGlobalPricingRule(prisma: PrismaClient) {
  let rule = await prisma.globalPricingRule.findFirst({
    where: { isActive: true },
    orderBy: { version: 'desc' },
  });

  if (!rule) {
    rule = await prisma.globalPricingRule.create({
      data: {
        ruleName: 'Standard Vitlojas Global Rule',
        defaultCommissionType: 'PERCENTAGE',
        defaultCommissionVal: 20,
        freeVisitingThreshold: 350,
        defaultVisitCharge: 30,
        weeklyDiscountPct: 5,
        monthlyDiscountPct: 8,
        isActive: true,
        version: 1,
        notes: 'Initial default global pricing rule',
      },
    });
  }

  return serializeGlobalPricingRule(rule)!;
}

async function fetchLabPricingContext(
  labId?: string,
  override?: LabPricingContext
): Promise<LabPricingContext | null> {
  if (override) return override;
  if (!labId) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${catalogConfig.directoryServiceUrl}/api/v1/labs/internal/${encodeURIComponent(labId)}/pricing`, {
      headers: { 'x-internal-service-secret': catalogConfig.internalServiceSecret },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as { success?: boolean; pricing?: LabPricingContext };
    return body?.success && body.pricing ? body.pricing : null;
  } catch {
    return null;
  }
}

export async function calculateSmartPrice(
  prisma: PrismaClient,
  input: PricingCalculationInput
): Promise<PricingCalculationResult> {
  const globalRule = await getActiveGlobalPricingRule(prisma);
  const plan = resolveBookingPlan(input.plan || 'SINGLE');
  const couponDiscount = Math.max(0, Number(input.couponDiscount) || 0);

  if (input.multiTestItems && input.multiTestItems.length > 0) {
    return calculateMultiTestDiagnosticPrice(prisma, input, globalRule);
  }

  if (!input.serviceId) {
    throw new Error('serviceId or multiTestItems is required for price calculation');
  }

  const service = await prisma.service.findFirst({
    where: buildServiceIdWhere(String(input.serviceId)),
    include: { category: true, planPricing: true },
  });

  if (!service) {
    throw new Error(`Service not found with id: ${input.serviceId}`);
  }

  const category = service.category;
  const categorySlug = category?.slug || 'general';

  const categoryConfigRaw = await prisma.categoryPricingConfig.findFirst({
    where: {
      OR: [{ categoryId: service.categoryId }, { categorySlug }],
    },
    include: { planDefaults: true },
  });
  const categoryConfig = serializeCategoryPricingConfig(categoryConfigRaw);

  const labContext = await fetchLabPricingContext(input.labId, input.labPricingOverride);
  let centreOverridePrice: number | null = null;
  const centreVisitingThreshold =
    labContext?.visitingChargeThreshold != null ? labContext.visitingChargeThreshold : globalRule.freeVisitingThreshold;
  const centreVisitingCharge =
    labContext?.visitingChargeAmount != null ? labContext.visitingChargeAmount : globalRule.defaultVisitCharge;

  if (labContext?.customPricing && Array.isArray(labContext.customPricing)) {
    const entry = labContext.customPricing.find(
      (cp) => (cp.serviceId === service.id || cp.serviceId === service.legacyMongoId) && cp.isEnabled
    );
    if (entry && entry.customPrice != null) {
      centreOverridePrice = Number(entry.customPrice);
    }
  }

  let originalMrp = service.originalPrice != null ? toNum(service.originalPrice) : toNum(service.basePrice);
  let customerPrice = toNum(service.basePrice);
  let platformCommission = 0;
  let providerEarnings = 0;
  let discountPercent = toNum(service.discountPercent);
  let ruleLevel: 'CENTRE' | 'SERVICE' | 'CATEGORY' | 'GLOBAL' = 'GLOBAL';
  const ruleVersion = service.pricingVersion || 1;
  let ruleDesc = 'Calculated via Global Fallback Rule';

  const servicePlanMap = serializePlanPricingMap(service.planPricing);

  if (centreOverridePrice != null) {
    ruleLevel = 'CENTRE';
    customerPrice = centreOverridePrice;
    originalMrp = Math.max(originalMrp, customerPrice);
    discountPercent = originalMrp > 0 ? Math.round(((originalMrp - customerPrice) / originalMrp) * 100) : 0;
    platformCommission = Math.round(customerPrice * 0.2);
    providerEarnings = customerPrice - platformCommission;
    ruleDesc = `Diagnostic Centre Custom Price: ₹${customerPrice}`;
  } else if (servicePlanMap && servicePlanMap[plan] && servicePlanMap[plan].isActive !== false) {
    ruleLevel = 'SERVICE';
    const detail = servicePlanMap[plan];
    customerPrice = detail.customerPrice;
    platformCommission = detail.platformCommission;
    providerEarnings = detail.providerPayout;
    discountPercent = detail.discountPercent || 0;
    ruleDesc = `Individual Service Rule: ${plan} Plan`;
  } else if (categoryConfig?.plans?.[plan] && categoryConfig.plans[plan].isActive !== false) {
    ruleLevel = 'CATEGORY';
    const catPlan = categoryConfig.plans[plan];
    customerPrice = catPlan.customerPrice != null ? catPlan.customerPrice : toNum(service.basePrice);
    platformCommission =
      catPlan.platformCommission != null ? catPlan.platformCommission : Math.round(customerPrice * 0.2);
    providerEarnings = catPlan.providerPayout != null ? catPlan.providerPayout : customerPrice - platformCommission;
    discountPercent = catPlan.discountPercent || 0;
    ruleDesc = `Category Pricing Rule: ${categorySlug} (${plan} Plan)`;
  } else if (
    categorySlug === 'physiotherapy' ||
    categorySlug === 'occupational-therapy' ||
    categorySlug === 'elder-care'
  ) {
    ruleLevel = 'CATEGORY';
    const hasExplicitServiceOverride = Boolean(
      (servicePlanMap && Object.keys(servicePlanMap).length > 0) ||
        service.commissionValue != null ||
        service.platformCommission != null ||
        service.providerPayout != null ||
        service.commissionType !== CommissionType.PERCENTAGE
    );
    const planCalc = calculatePlanPricing({
      category: categorySlug,
      basePrice: toNum(service.basePrice),
      plan,
      serviceConfig: hasExplicitServiceOverride
        ? {
            basePrice: toNum(service.basePrice),
            discountPercent: toNum(service.discountPercent),
            commissionType: service.commissionType,
            commissionValue: service.commissionValue != null ? toNum(service.commissionValue) : undefined,
            platformCommission: service.platformCommission != null ? toNum(service.platformCommission) : undefined,
            providerPayout: service.providerPayout != null ? toNum(service.providerPayout) : undefined,
            planPricing: servicePlanMap,
          }
        : undefined,
      categoryConfig: categoryConfig || undefined,
    });
    customerPrice = planCalc.customerPricePerVisit;
    platformCommission = planCalc.platformCommissionPerVisit;
    providerEarnings = planCalc.providerEarningPerVisit;
    discountPercent = originalMrp > 0 ? Math.round(((originalMrp - customerPrice) / originalMrp) * 100) : planCalc.discountPercent;
    ruleDesc = `${planCalc.categoryName} Configured Rule: ${plan} (Price ₹${customerPrice}, Platform ₹${platformCommission}, Provider ₹${providerEarnings})`;
  } else {
    ruleLevel = 'GLOBAL';
    const calc = calculateCommissionFromFinancialInputs({
      basePrice: toNum(service.basePrice),
      discountPercent: toNum(service.discountPercent),
      commissionType: service.commissionType || (globalRule.defaultCommissionType as any) || 'PERCENTAGE',
      commissionValue:
        service.commissionValue != null ? toNum(service.commissionValue) : globalRule.defaultCommissionValue,
      platformCommission: service.platformCommission != null ? toNum(service.platformCommission) : undefined,
      providerPayout: service.providerPayout != null ? toNum(service.providerPayout) : undefined,
    });
    customerPrice = calc.finalCustomerPrice;
    platformCommission = calc.platformCommission;
    providerEarnings = calc.providerPayout;
    ruleDesc = `Global Rule: ${globalRule.defaultCommissionValue}% commission`;
  }

  let visitingCharges = 0;
  let visitingChargeWaived = false;
  const isBloodTest = categorySlug === 'lab-test' || categorySlug === 'lab-tests' || Boolean(service.testCategory);

  if (isBloodTest) {
    if (service.visitChargeType === 'FREE') {
      visitingCharges = 0;
      visitingChargeWaived = true;
    } else if (customerPrice > centreVisitingThreshold) {
      visitingCharges = 0;
      visitingChargeWaived = true;
    } else {
      visitingCharges = toNum(service.visitChargeAmount, centreVisitingCharge);
      visitingChargeWaived = false;
    }
  }

  const discountAmount = Math.max(0, originalMrp - customerPrice);
  const finalPayableAmount = Math.max(0, customerPrice + visitingCharges - couponDiscount);

  return {
    plan,
    categoryId: service.categoryId,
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
    settlementAmount: providerEarnings,
    pricingRuleApplied: {
      level: ruleLevel,
      version: ruleVersion,
      ruleId: service.id,
      description: ruleDesc,
    },
  };
}

async function calculateMultiTestDiagnosticPrice(
  prisma: PrismaClient,
  input: PricingCalculationInput,
  globalRule: NonNullable<ReturnType<typeof serializeGlobalPricingRule>>
): Promise<PricingCalculationResult> {
  const requestedIds = input.multiTestItems!.map((i) => String(i.serviceId));
  const uuidIds = requestedIds.filter((id) => UUID_REGEX.test(id));
  const multiOrConditions: Array<Record<string, unknown>> = [{ legacyMongoId: { in: requestedIds } }];
  if (uuidIds.length > 0) {
    multiOrConditions.unshift({ id: { in: uuidIds } });
  }
  const services = await prisma.service.findMany({
    where: {
      OR: multiOrConditions as any,
    },
  });

  const labContext = await fetchLabPricingContext(input.labId, input.labPricingOverride);
  const centreVisitingThreshold =
    labContext?.visitingChargeThreshold != null ? labContext.visitingChargeThreshold : globalRule.freeVisitingThreshold;
  const centreVisitingCharge =
    labContext?.visitingChargeAmount != null ? labContext.visitingChargeAmount : globalRule.defaultVisitCharge;

  const customPricingMap = new Map<string, number>();
  for (const cp of labContext?.customPricing || []) {
    if (cp.isEnabled && cp.customPrice != null) {
      customPricingMap.set(cp.serviceId, Number(cp.customPrice));
    }
  }

  let totalOriginalMrp = 0;
  let totalCustomerSubtotal = 0;
  let totalPlatformCommission = 0;
  let totalCentreEarnings = 0;
  const calculatedItems: TestItemCalculation[] = [];

  for (const item of input.multiTestItems!) {
    const srv = services.find((s) => s.id === item.serviceId || s.legacyMongoId === item.serviceId);
    if (!srv) continue;

    const origMrp = srv.originalPrice != null ? toNum(srv.originalPrice) : toNum(srv.basePrice);
    const customOverride = customPricingMap.get(srv.id) ?? (srv.legacyMongoId ? customPricingMap.get(srv.legacyMongoId) : undefined);
    const finalItemPrice = customOverride != null ? customOverride : toNum(srv.basePrice);
    const discPct = origMrp > 0 ? Math.round(((origMrp - finalItemPrice) / origMrp) * 100) : 0;

    const comm = Math.round(finalItemPrice * (globalRule.defaultCommissionValue / 100));
    const centreEarn = finalItemPrice - comm;

    totalOriginalMrp += origMrp;
    totalCustomerSubtotal += finalItemPrice;
    totalPlatformCommission += comm;
    totalCentreEarnings += centreEarn;

    calculatedItems.push({
      serviceId: srv.id,
      name: srv.name,
      originalPrice: origMrp,
      discountedPrice: finalItemPrice,
      discountPercent: discPct,
      platformCommission: comm,
      centreEarnings: centreEarn,
      visitChargeType: srv.visitChargeType,
      visitChargeAmount: toNum(srv.visitChargeAmount),
    });
  }

  // Authoritative ₹350 Booking-Level Rule: strictly > threshold => FREE; <= threshold => charge applies unless all FREE
  let visitingCharges = 0;
  let visitingChargeWaived = false;
  const allTestsFree = calculatedItems.length > 0 && calculatedItems.every((it) => it.visitChargeType === 'FREE');

  if (totalCustomerSubtotal > centreVisitingThreshold || allTestsFree) {
    visitingCharges = 0;
    visitingChargeWaived = true;
  } else {
    const paidCharges = calculatedItems
      .filter((it) => it.visitChargeType === 'PAID' && it.visitChargeAmount > 0)
      .map((it) => it.visitChargeAmount);
    visitingCharges = paidCharges.length > 0 ? Math.max(...paidCharges) : centreVisitingCharge;
    visitingChargeWaived = false;
  }

  const couponDiscount = Math.max(0, Number(input.couponDiscount) || 0);
  const finalPayableAmount = Math.max(0, totalCustomerSubtotal + visitingCharges - couponDiscount);
  const discountAmount = Math.max(0, totalOriginalMrp - totalCustomerSubtotal);
  const overallDiscountPercent = totalOriginalMrp > 0 ? Math.round((discountAmount / totalOriginalMrp) * 100) : 0;

  return {
    plan: 'SINGLE' as BookingPlanType,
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
      level: customPricingMap.size > 0 ? 'CENTRE' : 'GLOBAL',
      version: globalRule.version,
      description: `Multi-Test Combined Rule (${calculatedItems.length} tests): Subtotal ₹${totalCustomerSubtotal}. ${
        visitingChargeWaived
          ? `Subtotal > ₹${centreVisitingThreshold} (FREE Visiting Charges)`
          : `Subtotal <= ₹${centreVisitingThreshold} (Visiting Charges: ₹${visitingCharges})`
      }`,
    },
  };
}

/**
 * Vitlojas Centralized Pricing & Commission Engine Utilities
 *
 * Preserves authoritative baseline & configurable commission rules:
 * - Physiotherapy: Single ₹450 (₹50 / ₹400), Weekly ₹440 (₹30 / ₹410), Monthly ₹430 (₹20 / ₹410)
 * - Occupational Therapy: Single ₹550 (₹50 / ₹500), Weekly ₹540 (₹30 / ₹510), Monthly ₹530 (₹20 / ₹510)
 * - Elder Care: Single 20%, Weekly 5% disc / 15% comm, Monthly 8% disc / 12% comm
 * - Lab Test: Single visit only, 20% platform commission / 80% lab payout
 */

export type CommissionCategory = 'PHYSIOTHERAPY' | 'OCCUPATIONAL_THERAPY' | 'ELDER_CARE' | 'LAB_TEST' | 'ADULT_CARE';
export type CommissionTypeOption = 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
export type BookingPlanType = 'SINGLE' | 'WEEKLY' | 'MONTHLY';

export interface PlanPricingDetailInput {
  customerPrice: number;
  platformCommission: number;
  providerPayout: number;
  discountPercent?: number;
  isActive?: boolean;
}

export interface ServiceFinancialConfig {
  basePrice?: number;
  discountPercent?: number;
  originalPrice?: number;
  commissionType?: CommissionTypeOption;
  commissionValue?: number;
  platformCommission?: number;
  providerPayout?: number;
  pricingEffectiveDate?: Date;
  pricingVersion?: number;
  planPricing?: Record<string, PlanPricingDetailInput | undefined>;
}

export interface CategoryFinancialConfig {
  defaultCommissionType?: CommissionTypeOption;
  defaultCommissionValue?: number;
  defaultPlatformCommission?: number;
  defaultProviderPayoutShare?: number;
  plans?: Record<
    string,
    | {
        customerPrice?: number;
        platformCommission?: number;
        providerPayout?: number;
        commissionType?: string;
        commissionValue?: number;
        discountPercent?: number;
        isActive?: boolean;
      }
    | undefined
  >;
}

export interface PlanPricingResult {
  plan: BookingPlanType;
  serviceCategory: CommissionCategory;
  categoryName: string;
  baseVisitPrice: number;
  customerPricePerVisit: number;
  platformCommissionPerVisit: number;
  providerEarningPerVisit: number;
  discountPercent: number;
  discountAmountPerVisit: number;
  scheduledVisitsCount: number;
  totalPlanPrice: number;
  totalPlatformCommission: number;
  totalProviderEarnings: number;
  cancellationPolicy: string;
  reschedulingPolicy: string;
  pricingVersion?: number;
  source: 'SERVICE_OVERRIDE' | 'CATEGORY_DEFAULT' | 'SYSTEM_BASELINE';
}

export interface CouponImpactResult {
  couponCode: string;
  discountAmount: number;
  finalCustomerPrice: number;
  adjustedCommission: number;
  adjustedProviderPayout: number;
  financialAllocation: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL';
  reconciled: boolean;
}

export function resolveCommissionCategory(input: unknown): CommissionCategory {
  if (!input) return 'PHYSIOTHERAPY';

  let raw = '';
  if (typeof input === 'string') {
    raw = input.trim().toLowerCase();
  } else if (typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    raw = String(obj.slug || obj.categorySlug || obj.name || obj.categoryName || obj.serviceCategory || obj.serviceMode || '')
      .trim()
      .toLowerCase();
  }

  if (raw === 'physiotherapy' || raw === 'physio' || raw.includes('physio')) return 'PHYSIOTHERAPY';
  if (raw === 'occupational-therapy' || raw === 'occupational_therapy' || raw === 'occupational therapy' || raw === 'ot' || raw.includes('occupat')) {
    return 'OCCUPATIONAL_THERAPY';
  }
  if (raw === 'lab-test' || raw === 'lab-tests' || raw === 'lab_test' || raw === 'lab_tests' || raw === 'lab test' || raw === 'lab tests' || raw === 'lab' || raw.includes('pathology') || raw.includes('diagnostic') || raw.includes('lab')) {
    return 'LAB_TEST';
  }
  if (raw === 'elder-care' || raw === 'elder_care' || raw === 'elder care' || raw === 'adult-care' || raw === 'adult_care' || raw === 'adult care' || raw.includes('elder') || raw.includes('adult') || raw.includes('geriatric') || raw.includes('nurs')) {
    return 'ELDER_CARE';
  }
  return 'ELDER_CARE';
}

export function resolveBookingPlan(input: unknown): BookingPlanType {
  if (!input) return 'SINGLE';
  const raw = String(input).trim().toUpperCase();
  if (raw === 'MONTHLY' || raw === 'MONTHLY_PLAN' || raw.includes('MONTH')) return 'MONTHLY';
  if (raw === 'WEEKLY' || raw === 'WEEKLY_PLAN' || raw.includes('WEEK')) return 'WEEKLY';
  return 'SINGLE';
}

export function calculateCommissionFromFinancialInputs({
  basePrice,
  discountPercent = 0,
  commissionType = 'PERCENTAGE',
  commissionValue = 20,
  platformCommission,
  providerPayout,
}: {
  basePrice: number;
  discountPercent?: number;
  commissionType?: CommissionTypeOption;
  commissionValue?: number;
  platformCommission?: number;
  providerPayout?: number;
}) {
  const base = Math.max(0, Math.round(Number(basePrice) || 0));
  const discPercent = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const customerDiscount = Math.round(base * (discPercent / 100));
  const finalCustomerPrice = Math.max(0, base - customerDiscount);

  let finalCommission = 0;
  let finalPayout = 0;

  switch (commissionType) {
    case 'PERCENTAGE': {
      const rate = Math.min(100, Math.max(0, Number(commissionValue) || 0));
      finalCommission = Math.round(finalCustomerPrice * (rate / 100));
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }
    case 'FIXED': {
      const fixedAmt = Math.max(0, Math.round(Number(commissionValue) || 0));
      finalCommission = Math.min(finalCustomerPrice, fixedAmt);
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }
    case 'MANUAL_PROVIDER': {
      const rawPayout = Math.max(0, Math.round(Number(providerPayout) || 0));
      finalPayout = Math.min(finalCustomerPrice, rawPayout);
      finalCommission = finalCustomerPrice - finalPayout;
      break;
    }
    case 'MANUAL_COMMISSION': {
      const rawCommission = Math.max(0, Math.round(Number(platformCommission) || 0));
      finalCommission = Math.min(finalCustomerPrice, rawCommission);
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }
    case 'INDEPENDENT': {
      const rawCommission = Math.max(0, Math.round(Number(platformCommission) || 0));
      const rawPayout = Math.max(0, Math.round(Number(providerPayout) || 0));
      if (rawCommission + rawPayout !== finalCustomerPrice) {
        return {
          basePrice: base,
          discountPercent: discPercent,
          customerDiscount,
          finalCustomerPrice,
          platformCommission: rawCommission,
          providerPayout: rawPayout,
          commissionType,
          commissionValue: Number(commissionValue) || 0,
          reconciled: false,
          error: `Financial reconciliation mismatch: Final Customer Price (₹${finalCustomerPrice}) must equal Vitlojas Commission (₹${rawCommission}) + Provider Payout (₹${rawPayout}). Current sum is ₹${rawCommission + rawPayout}. Difference: ₹${finalCustomerPrice - (rawCommission + rawPayout)}.`,
        };
      }
      finalCommission = rawCommission;
      finalPayout = rawPayout;
      break;
    }
    default: {
      finalCommission = Math.round(finalCustomerPrice * 0.2);
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }
  }

  if (finalCommission < 0 || finalPayout < 0 || finalCommission + finalPayout !== finalCustomerPrice) {
    finalPayout += finalCustomerPrice - (finalCommission + finalPayout);
  }

  return {
    basePrice: base,
    discountPercent: discPercent,
    customerDiscount,
    finalCustomerPrice,
    platformCommission: finalCommission,
    providerPayout: finalPayout,
    commissionType,
    commissionValue: Number(commissionValue) || 0,
    reconciled: true,
  };
}

export function applyCouponToFinancials({
  customerPrice,
  platformCommission,
  providerPayout,
  coupon,
}: {
  customerPrice: number;
  platformCommission: number;
  providerPayout: number;
  coupon: {
    code: string;
    discountType: 'PERCENTAGE' | 'FIXED';
    discountValue: number;
    maxDiscount?: number;
    minBookingAmount?: number;
    financialAllocation?: 'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL';
  };
}): CouponImpactResult {
  const allocation = coupon.financialAllocation || 'CAREPULSE';
  const minAmt = Number(coupon.minBookingAmount) || 0;

  if (customerPrice < minAmt) {
    throw new Error(`Minimum booking amount of ₹${minAmt} required to apply coupon ${coupon.code}`);
  }

  let rawDiscount = 0;
  if (coupon.discountType === 'PERCENTAGE') {
    rawDiscount = Math.round(customerPrice * (Number(coupon.discountValue) / 100));
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, Number(coupon.maxDiscount));
    }
  } else {
    rawDiscount = Math.round(Number(coupon.discountValue));
  }

  const discountAmount = Math.min(customerPrice, Math.max(0, rawDiscount));
  const finalCustomerPrice = customerPrice - discountAmount;

  let adjustedCommission = platformCommission;
  let adjustedProviderPayout = providerPayout;

  if (allocation === 'CAREPULSE') {
    adjustedCommission = Math.max(0, platformCommission - discountAmount);
    const remainder = discountAmount - (platformCommission - adjustedCommission);
    if (remainder > 0) adjustedProviderPayout = Math.max(0, providerPayout - remainder);
  } else if (allocation === 'PROVIDER') {
    adjustedProviderPayout = Math.max(0, providerPayout - discountAmount);
    const remainder = discountAmount - (providerPayout - adjustedProviderPayout);
    if (remainder > 0) adjustedCommission = Math.max(0, platformCommission - remainder);
  } else {
    const total = platformCommission + providerPayout;
    if (total > 0) {
      const commDisc = Math.round(discountAmount * (platformCommission / total));
      const provDisc = discountAmount - commDisc;
      adjustedCommission = Math.max(0, platformCommission - commDisc);
      adjustedProviderPayout = Math.max(0, providerPayout - provDisc);
    } else {
      adjustedCommission = 0;
      adjustedProviderPayout = 0;
    }
  }

  const diff = finalCustomerPrice - (adjustedCommission + adjustedProviderPayout);
  if (diff !== 0) {
    adjustedProviderPayout += diff;
  }

  return {
    couponCode: coupon.code,
    discountAmount,
    finalCustomerPrice,
    adjustedCommission,
    adjustedProviderPayout,
    financialAllocation: allocation,
    reconciled: finalCustomerPrice === adjustedCommission + adjustedProviderPayout,
  };
}

function getCategoryName(category: CommissionCategory): string {
  switch (category) {
    case 'PHYSIOTHERAPY':
      return 'Physiotherapy';
    case 'OCCUPATIONAL_THERAPY':
      return 'Occupational Therapy';
    case 'ELDER_CARE':
    case 'ADULT_CARE':
      return 'Elder Care';
    case 'LAB_TEST':
      return 'Laboratory Test';
    default:
      return 'Healthcare Service';
  }
}

function getDefaultBasePrice(category: CommissionCategory): number {
  switch (category) {
    case 'PHYSIOTHERAPY':
      return 450;
    case 'OCCUPATIONAL_THERAPY':
      return 550;
    case 'ELDER_CARE':
    case 'ADULT_CARE':
      return 1100;
    case 'LAB_TEST':
      return 1000;
  }
}

export function calculatePlanPricing({
  category: categoryInput,
  basePrice: basePriceInput,
  plan: planInput = 'SINGLE',
  scheduledVisitsCount: visitsInput = 1,
  serviceConfig,
  categoryConfig,
}: {
  category: unknown;
  basePrice?: number | string;
  plan?: unknown;
  scheduledVisitsCount?: number;
  serviceConfig?: ServiceFinancialConfig;
  categoryConfig?: CategoryFinancialConfig;
}): PlanPricingResult {
  const category = resolveCommissionCategory(categoryInput);
  let plan = resolveBookingPlan(planInput);
  if (category === 'LAB_TEST') {
    plan = 'SINGLE';
  }
  const scheduledVisitsCount = category === 'LAB_TEST' ? 1 : Math.max(1, Math.round(Number(visitsInput) || 1));

  let categoryName = getCategoryName(category);
  let baseVisitPrice = getDefaultBasePrice(category);
  let customerPricePerVisit = baseVisitPrice;
  let platformCommissionPerVisit = 50;
  let providerEarningPerVisit = baseVisitPrice - 50;
  let discountPercent = 0;
  let discountAmountPerVisit = 0;
  let source: 'SERVICE_OVERRIDE' | 'CATEGORY_DEFAULT' | 'SYSTEM_BASELINE' = 'SYSTEM_BASELINE';
  const pricingVersion = serviceConfig?.pricingVersion || 1;

  if (serviceConfig) {
    const planDetail = serviceConfig.planPricing?.[plan];
    if (planDetail && planDetail.isActive !== false) {
      baseVisitPrice = serviceConfig.basePrice || planDetail.customerPrice;
      customerPricePerVisit = planDetail.customerPrice;
      platformCommissionPerVisit = planDetail.platformCommission;
      providerEarningPerVisit = planDetail.providerPayout;
      discountPercent = planDetail.discountPercent || 0;
      discountAmountPerVisit = Math.max(0, baseVisitPrice - customerPricePerVisit);
      source = 'SERVICE_OVERRIDE';
    } else if (
      plan === 'SINGLE' &&
      (serviceConfig.platformCommission !== undefined ||
        serviceConfig.commissionType !== undefined ||
        serviceConfig.basePrice !== undefined)
    ) {
      const calc = calculateCommissionFromFinancialInputs({
        basePrice: serviceConfig.basePrice || Number(basePriceInput) || 450,
        discountPercent: serviceConfig.discountPercent || 0,
        commissionType: serviceConfig.commissionType || 'PERCENTAGE',
        commissionValue: serviceConfig.commissionValue,
        platformCommission: serviceConfig.platformCommission,
        providerPayout: serviceConfig.providerPayout,
      });
      baseVisitPrice = calc.basePrice;
      customerPricePerVisit = calc.finalCustomerPrice;
      platformCommissionPerVisit = calc.platformCommission;
      providerEarningPerVisit = calc.providerPayout;
      discountPercent = calc.discountPercent;
      discountAmountPerVisit = calc.customerDiscount;
      source = 'SERVICE_OVERRIDE';
    }
  }

  if (source === 'SYSTEM_BASELINE' && categoryConfig) {
    const catPlan = categoryConfig.plans?.[plan];
    if (catPlan && catPlan.isActive !== false && catPlan.customerPrice !== undefined) {
      baseVisitPrice = catPlan.customerPrice;
      customerPricePerVisit = catPlan.customerPrice;
      platformCommissionPerVisit =
        catPlan.platformCommission !== undefined ? catPlan.platformCommission : Math.round(catPlan.customerPrice * 0.2);
      providerEarningPerVisit =
        catPlan.providerPayout !== undefined ? catPlan.providerPayout : catPlan.customerPrice - platformCommissionPerVisit;
      discountPercent = catPlan.discountPercent || 0;
      discountAmountPerVisit = 0;
      source = 'CATEGORY_DEFAULT';
    } else if (categoryConfig.defaultCommissionType) {
      const bPrice = Math.max(0, Math.round(Number(basePriceInput) || getDefaultBasePrice(category)));
      const calc = calculateCommissionFromFinancialInputs({
        basePrice: bPrice,
        discountPercent: 0,
        commissionType: categoryConfig.defaultCommissionType,
        commissionValue: categoryConfig.defaultCommissionValue,
        platformCommission: categoryConfig.defaultPlatformCommission,
        providerPayout: categoryConfig.defaultProviderPayoutShare,
      });
      baseVisitPrice = calc.basePrice;
      customerPricePerVisit = calc.finalCustomerPrice;
      platformCommissionPerVisit = calc.platformCommission;
      providerEarningPerVisit = calc.providerPayout;
      discountPercent = 0;
      discountAmountPerVisit = 0;
      source = 'CATEGORY_DEFAULT';
    }
  }

  if (source === 'SYSTEM_BASELINE') {
    switch (category) {
      case 'PHYSIOTHERAPY': {
        baseVisitPrice = 450;
        if (plan === 'SINGLE') {
          customerPricePerVisit = 450;
          platformCommissionPerVisit = 50;
          providerEarningPerVisit = 400;
        } else if (plan === 'WEEKLY') {
          customerPricePerVisit = 440;
          platformCommissionPerVisit = 30;
          providerEarningPerVisit = 410;
          discountAmountPerVisit = 10;
          discountPercent = Math.round((10 / 450) * 100);
        } else {
          customerPricePerVisit = 430;
          platformCommissionPerVisit = 20;
          providerEarningPerVisit = 410;
          discountAmountPerVisit = 20;
          discountPercent = Math.round((20 / 450) * 100);
        }
        break;
      }
      case 'OCCUPATIONAL_THERAPY': {
        baseVisitPrice = 550;
        if (plan === 'SINGLE') {
          customerPricePerVisit = 550;
          platformCommissionPerVisit = 50;
          providerEarningPerVisit = 500;
        } else if (plan === 'WEEKLY') {
          customerPricePerVisit = 540;
          platformCommissionPerVisit = 30;
          providerEarningPerVisit = 510;
          discountAmountPerVisit = 10;
          discountPercent = Math.round((10 / 550) * 100);
        } else {
          customerPricePerVisit = 530;
          platformCommissionPerVisit = 20;
          providerEarningPerVisit = 510;
          discountAmountPerVisit = 20;
          discountPercent = Math.round((20 / 550) * 100);
        }
        break;
      }
      case 'ELDER_CARE':
      case 'ADULT_CARE': {
        const parsedBase = Math.round(Number(basePriceInput) || 1100);
        baseVisitPrice = parsedBase > 0 ? parsedBase : 1100;
        if (plan === 'SINGLE') {
          customerPricePerVisit = baseVisitPrice;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.2);
          providerEarningPerVisit = baseVisitPrice - platformCommissionPerVisit;
        } else if (plan === 'WEEKLY') {
          discountPercent = 5;
          customerPricePerVisit = Math.round(baseVisitPrice * 0.95);
          discountAmountPerVisit = baseVisitPrice - customerPricePerVisit;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.15);
          providerEarningPerVisit = customerPricePerVisit - platformCommissionPerVisit;
        } else {
          discountPercent = 8;
          customerPricePerVisit = Math.round(baseVisitPrice * 0.92);
          discountAmountPerVisit = baseVisitPrice - customerPricePerVisit;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.12);
          providerEarningPerVisit = customerPricePerVisit - platformCommissionPerVisit;
        }
        break;
      }
      case 'LAB_TEST': {
        const parsedBase = Math.round(Number(basePriceInput) || 1000);
        baseVisitPrice = parsedBase > 0 ? parsedBase : 1000;
        customerPricePerVisit = baseVisitPrice;
        platformCommissionPerVisit = Math.round(baseVisitPrice * 0.2);
        providerEarningPerVisit = baseVisitPrice - platformCommissionPerVisit;
        break;
      }
    }
  }

  const diff = customerPricePerVisit - (platformCommissionPerVisit + providerEarningPerVisit);
  if (diff !== 0) {
    providerEarningPerVisit += diff;
  }

  return {
    plan,
    serviceCategory: category,
    categoryName,
    baseVisitPrice,
    customerPricePerVisit,
    platformCommissionPerVisit,
    providerEarningPerVisit,
    discountPercent,
    discountAmountPerVisit,
    scheduledVisitsCount,
    totalPlanPrice: customerPricePerVisit * scheduledVisitsCount,
    totalPlatformCommission: platformCommissionPerVisit * scheduledVisitsCount,
    totalProviderEarnings: providerEarningPerVisit * scheduledVisitsCount,
    cancellationPolicy:
      plan === 'SINGLE'
        ? 'Free cancellation before the service session begins (OTP verification). Once OTP is shared with the specialist, cancellation is locked.'
        : 'Individual visits can be cancelled anytime before the scheduled session begins without affecting other plan sessions. Only completed visits are payable.',
    reschedulingPolicy:
      plan === 'SINGLE'
        ? 'Free rescheduling available up to your scheduled time slot.'
        : 'Individual visits can be freely rescheduled to another available date or time slot.',
    pricingVersion,
    source,
  };
}

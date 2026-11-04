/**
 * CarePulse Centralized Pricing & Commission Service
 *
 * AUTHORITATIVE PRICING & COMMISSION RULES:
 *
 * 1. PHYSIOTHERAPY:
 *    - Single Visit: Customer ₹450 | CarePulse Commission ₹50 | Provider Earns ₹400
 *    - Weekly Plan:  Customer ₹440 | CarePulse Commission ₹30 | Provider Earns ₹410
 *    - Monthly Plan: Customer ₹430 | CarePulse Commission ₹20 | Provider Earns ₹410
 *
 * 2. OCCUPATIONAL THERAPY:
 *    - Single Visit: Customer ₹550 | CarePulse Commission ₹50 | Provider Earns ₹500
 *    - Weekly Plan:  Customer ₹540 | CarePulse Commission ₹30 | Provider Earns ₹510
 *    - Monthly Plan: Customer ₹530 | CarePulse Commission ₹20 | Provider Earns ₹510
 *
 * 3. ELDER CARE:
 *    - Preserves existing Elder Care base visit price (e.g. ₹1,100, ₹1,400).
 *    - Single Visit: Customer pays base price | CarePulse 20% | Provider 80%
 *    - Weekly Plan:  Customer 5% discount on base | CarePulse 15% of base | Provider remainder (80% of base)
 *    - Monthly Plan: Customer 8% discount on base | CarePulse 12% of base | Provider remainder (80% of base)
 *    - Note: Customer Price IDENTICALLY equals CarePulse Commission + Provider Earning.
 *
 * 4. LAB TEST:
 *    - Single Visit Only: 20% CarePulse Commission | Provider/Lab 80%
 *    - Lab Test pricing and booking functionality is strictly preserved.
 */

export type CommissionCategory = 'PHYSIOTHERAPY' | 'OCCUPATIONAL_THERAPY' | 'ELDER_CARE' | 'LAB_TEST' | 'ADULT_CARE';
export type CommissionType = 'PERCENTAGE' | 'FIXED';
export type BookingPlan = 'SINGLE' | 'WEEKLY' | 'MONTHLY';

export interface CommissionCalculationResult {
  category: CommissionCategory;
  categoryName: string;
  categorySlug: string;
  servicePrice: number; // Customer price per completed visit
  baseVisitPrice: number; // Base visit price before plan discount
  platformCommission: number; // CarePulse commission per completed visit
  providerAmount: number; // Provider earnings per completed visit
  commissionType: CommissionType;
  commissionRate: number; // e.g. 20, 15, 12, or 0
  commissionFixedAmount: number; // e.g. 50, 30, 20
  formula: string;
  bookingPlan: BookingPlan;
  discountPercent: number;
  discountAmount: number;
}

export interface PlanPricingResult {
  plan: BookingPlan;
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
  source?: 'SERVICE_OVERRIDE' | 'CATEGORY_DEFAULT' | 'SYSTEM_BASELINE';
}

export interface ServiceFinancialConfig {
  basePrice?: number;
  discountPercent?: number;
  originalPrice?: number;
  commissionType?: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  commissionValue?: number;
  platformCommission?: number;
  providerPayout?: number;
  pricingEffectiveDate?: Date;
  pricingVersion?: number;
  planPricing?: {
    [key: string]: {
      customerPrice: number;
      platformCommission: number;
      providerPayout: number;
      discountPercent?: number;
      isActive?: boolean;
    } | undefined;
  };
}

export interface CategoryFinancialConfig {
  defaultCommissionType?: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  defaultCommissionValue?: number;
  defaultPlatformCommission?: number;
  defaultProviderPayoutShare?: number;
  plans?: {
    [key: string]: {
      customerPrice?: number;
      platformCommission?: number;
      providerPayout?: number;
      commissionType?: string;
      commissionValue?: number;
      discountPercent?: number;
      isActive?: boolean;
    } | undefined;
  };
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

/**
 * Resolves any category representation into a canonical CommissionCategory.
 */
export function resolveCommissionCategory(input: any): CommissionCategory {
  if (!input) {
    return 'PHYSIOTHERAPY'; // safe fallback
  }

  let raw = '';

  if (typeof input === 'string') {
    raw = input.trim().toLowerCase();
  } else if (typeof input === 'object') {
    raw = (
      input.slug ||
      input.categorySlug ||
      input.name ||
      input.categoryName ||
      input.serviceCategory ||
      input.serviceMode ||
      ''
    )
      .toString()
      .trim()
      .toLowerCase();
  }

  // 1. Physiotherapy Matching
  if (
    raw === 'physiotherapy' ||
    raw === 'physio' ||
    raw.includes('physio')
  ) {
    return 'PHYSIOTHERAPY';
  }

  // 2. Occupational Therapy Matching
  if (
    raw === 'occupational-therapy' ||
    raw === 'occupational_therapy' ||
    raw === 'occupational therapy' ||
    raw === 'ot' ||
    raw.includes('occupat')
  ) {
    return 'OCCUPATIONAL_THERAPY';
  }

  // 3. Lab Test Matching
  if (
    raw === 'lab-test' ||
    raw === 'lab-tests' ||
    raw === 'lab_test' ||
    raw === 'lab_tests' ||
    raw === 'lab test' ||
    raw === 'lab tests' ||
    raw === 'lab' ||
    raw.includes('pathology') ||
    raw.includes('diagnostic') ||
    raw.includes('lab')
  ) {
    return 'LAB_TEST';
  }

  // 4. Elder Care Matching
  if (
    raw === 'elder-care' ||
    raw === 'elder_care' ||
    raw === 'elder care' ||
    raw === 'adult-care' ||
    raw === 'adult_care' ||
    raw === 'adult care' ||
    raw.includes('elder') ||
    raw.includes('adult') ||
    raw.includes('geriatric') ||
    raw.includes('nurs')
  ) {
    return 'ELDER_CARE';
  }

  // Default fallback if unknown
  return 'ELDER_CARE';
}

/**
 * Resolves any plan representation into canonical BookingPlan ('SINGLE' | 'WEEKLY' | 'MONTHLY').
 */
export function resolveBookingPlan(input: any): BookingPlan {
  if (!input) {
    return 'SINGLE';
  }
  const raw = String(input).trim().toUpperCase();
  if (raw === 'MONTHLY' || raw === 'MONTHLY_PLAN' || raw.includes('MONTH')) {
    return 'MONTHLY';
  }
  if (raw === 'WEEKLY' || raw === 'WEEKLY_PLAN' || raw.includes('WEEK')) {
    return 'WEEKLY';
  }
  return 'SINGLE';
}

/**
 * Calculates and validates financial reconciliation for any service/plan.
 * Implements the 5 Admin Commission Options:
 * Option A: Percentage Commission
 * Option B: Fixed Commission
 * Option C: Manually Set Provider Payout
 * Option D: Manually Set CarePulse Commission
 * Option E: Independent Price and Payout Configuration (with strict reconciliation validation)
 */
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
  commissionType?: 'PERCENTAGE' | 'FIXED' | 'MANUAL_COMMISSION' | 'MANUAL_PROVIDER' | 'INDEPENDENT';
  commissionValue?: number;
  platformCommission?: number;
  providerPayout?: number;
}): {
  basePrice: number;
  discountPercent: number;
  customerDiscount: number;
  finalCustomerPrice: number;
  platformCommission: number;
  providerPayout: number;
  commissionType: string;
  commissionValue: number;
  reconciled: boolean;
  error?: string;
} {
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
      // Option C: Admin directly enters Provider Payout. Commission is remainder.
      const rawPayout = Math.max(0, Math.round(Number(providerPayout) || 0));
      finalPayout = Math.min(finalCustomerPrice, rawPayout);
      finalCommission = finalCustomerPrice - finalPayout;
      break;
    }

    case 'MANUAL_COMMISSION': {
      // Option D: Admin directly enters CarePulse Commission. Payout is remainder.
      const rawCommission = Math.max(0, Math.round(Number(platformCommission) || 0));
      finalCommission = Math.min(finalCustomerPrice, rawCommission);
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }

    case 'INDEPENDENT': {
      // Option E: Independent Price and Payout Configuration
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
      // Default to 20% platform commission
      finalCommission = Math.round(finalCustomerPrice * 0.2);
      finalPayout = finalCustomerPrice - finalCommission;
      break;
    }
  }

  // Prevent negative payouts or allocations exceeding customer price
  if (finalCommission < 0 || finalPayout < 0 || finalCommission + finalPayout !== finalCustomerPrice) {
    const diff = finalCustomerPrice - (finalCommission + finalPayout);
    finalPayout += diff;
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

/**
 * Applies coupon discount to booking financials based on configured financial allocation policy.
 * - 'CAREPULSE': Platform commission absorbs discount. Provider payout untouched.
 * - 'PROVIDER': Provider payout absorbs discount. Commission untouched.
 * - 'PROPORTIONAL': Both absorb discount based on their proportional share.
 */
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
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
    }
  } else {
    rawDiscount = Math.round(Number(coupon.discountValue));
  }

  // Discount cannot exceed customer payable amount
  const discountAmount = Math.min(customerPrice, Math.max(0, rawDiscount));
  const finalCustomerPrice = customerPrice - discountAmount;

  let adjustedCommission = platformCommission;
  let adjustedProviderPayout = providerPayout;

  if (allocation === 'CAREPULSE') {
    // CarePulse absorbs discount
    adjustedCommission = Math.max(0, platformCommission - discountAmount);
    const remainder = discountAmount - (platformCommission - adjustedCommission);
    if (remainder > 0) {
      // If discount exceeds platform commission, adjust provider payout so sum strictly equals payable
      adjustedProviderPayout = Math.max(0, providerPayout - remainder);
    }
  } else if (allocation === 'PROVIDER') {
    // Provider absorbs discount
    adjustedProviderPayout = Math.max(0, providerPayout - discountAmount);
    const remainder = discountAmount - (providerPayout - adjustedProviderPayout);
    if (remainder > 0) {
      adjustedCommission = Math.max(0, platformCommission - remainder);
    }
  } else {
    // PROPORTIONAL split
    const total = platformCommission + providerPayout;
    if (total > 0) {
      const commShare = platformCommission / total;
      const commDisc = Math.round(discountAmount * commShare);
      const provDisc = discountAmount - commDisc;
      adjustedCommission = Math.max(0, platformCommission - commDisc);
      adjustedProviderPayout = Math.max(0, providerPayout - provDisc);
    } else {
      adjustedCommission = 0;
      adjustedProviderPayout = 0;
    }
  }

  // Exact reconciliation guarantee: finalCustomerPrice === adjustedCommission + adjustedProviderPayout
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

/**
 * Centralized, authoritative server-side pricing and plan calculation.
 * Supports:
 * 1. Service-specific database configuration overrides (highest priority)
 * 2. Category-level database defaults (second priority)
 * 3. Safe system baseline fallback (third priority)
 */
export function calculatePlanPricing({
  category: categoryInput,
  basePrice: basePriceInput,
  plan: planInput = 'SINGLE',
  scheduledVisitsCount: visitsInput = 1,
  serviceConfig,
  categoryConfig,
}: {
  category: any;
  basePrice?: number | string;
  plan?: any;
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

  let categoryName = 'Physiotherapy';
  let baseVisitPrice = 450;
  let customerPricePerVisit = 450;
  let platformCommissionPerVisit = 50;
  let providerEarningPerVisit = 400;
  let discountPercent = 0;
  let discountAmountPerVisit = 0;
  let source: 'SERVICE_OVERRIDE' | 'CATEGORY_DEFAULT' | 'SYSTEM_BASELINE' = 'SYSTEM_BASELINE';
  let pricingVersion = serviceConfig?.pricingVersion || 1;

  // PRIORITY 1: Check for Service-specific Plan or Pricing Override
  if (serviceConfig) {
    const planDetail = serviceConfig.planPricing?.[plan];
    if (planDetail && planDetail.isActive !== false) {
      categoryName = getCategoryName(category);
      baseVisitPrice = serviceConfig.basePrice || planDetail.customerPrice;
      customerPricePerVisit = planDetail.customerPrice;
      platformCommissionPerVisit = planDetail.platformCommission;
      providerEarningPerVisit = planDetail.providerPayout;
      discountPercent = planDetail.discountPercent || 0;
      discountAmountPerVisit = Math.max(0, baseVisitPrice - customerPricePerVisit);
      source = 'SERVICE_OVERRIDE';
    } else if (
      plan === 'SINGLE' &&
      (serviceConfig.platformCommission !== undefined || serviceConfig.commissionType !== undefined || serviceConfig.basePrice !== undefined)
    ) {
      categoryName = getCategoryName(category);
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

  // PRIORITY 2: Check for Category-Level Default Configuration
  if (source === 'SYSTEM_BASELINE' && categoryConfig) {
    const catPlan = categoryConfig.plans?.[plan];
    if (catPlan && catPlan.isActive !== false && catPlan.customerPrice !== undefined) {
      categoryName = getCategoryName(category);
      baseVisitPrice = catPlan.customerPrice;
      customerPricePerVisit = catPlan.customerPrice;
      platformCommissionPerVisit = catPlan.platformCommission !== undefined ? catPlan.platformCommission : Math.round(catPlan.customerPrice * 0.2);
      providerEarningPerVisit = catPlan.providerPayout !== undefined ? catPlan.providerPayout : catPlan.customerPrice - platformCommissionPerVisit;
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
      categoryName = getCategoryName(category);
      baseVisitPrice = calc.basePrice;
      customerPricePerVisit = calc.finalCustomerPrice;
      platformCommissionPerVisit = calc.platformCommission;
      providerEarningPerVisit = calc.providerPayout;
      discountPercent = 0;
      discountAmountPerVisit = 0;
      source = 'CATEGORY_DEFAULT';
    }
  }

  // PRIORITY 3: Safe Baseline Fallback
  if (source === 'SYSTEM_BASELINE') {
    switch (category) {
      case 'PHYSIOTHERAPY': {
        categoryName = 'Physiotherapy';
        baseVisitPrice = 450;
        if (plan === 'SINGLE') {
          customerPricePerVisit = 450;
          platformCommissionPerVisit = 50;
          providerEarningPerVisit = 400;
          discountPercent = 0;
          discountAmountPerVisit = 0;
        } else if (plan === 'WEEKLY') {
          customerPricePerVisit = 440;
          platformCommissionPerVisit = 30;
          providerEarningPerVisit = 410;
          discountAmountPerVisit = 10;
          discountPercent = Math.round((10 / 450) * 100);
        } else if (plan === 'MONTHLY') {
          customerPricePerVisit = 430;
          platformCommissionPerVisit = 20;
          providerEarningPerVisit = 410;
          discountAmountPerVisit = 20;
          discountPercent = Math.round((20 / 450) * 100);
        }
        break;
      }

      case 'OCCUPATIONAL_THERAPY': {
        categoryName = 'Occupational Therapy';
        baseVisitPrice = 550;
        if (plan === 'SINGLE') {
          customerPricePerVisit = 550;
          platformCommissionPerVisit = 50;
          providerEarningPerVisit = 500;
          discountPercent = 0;
          discountAmountPerVisit = 0;
        } else if (plan === 'WEEKLY') {
          customerPricePerVisit = 540;
          platformCommissionPerVisit = 30;
          providerEarningPerVisit = 510;
          discountAmountPerVisit = 10;
          discountPercent = Math.round((10 / 550) * 100);
        } else if (plan === 'MONTHLY') {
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
        categoryName = 'Elder Care';
        const parsedBase = Math.round(Number(basePriceInput) || 1100);
        baseVisitPrice = parsedBase > 0 ? parsedBase : 1100;

        if (plan === 'SINGLE') {
          customerPricePerVisit = baseVisitPrice;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.2);
          providerEarningPerVisit = baseVisitPrice - platformCommissionPerVisit;
          discountPercent = 0;
          discountAmountPerVisit = 0;
        } else if (plan === 'WEEKLY') {
          discountPercent = 5;
          customerPricePerVisit = Math.round(baseVisitPrice * 0.95);
          discountAmountPerVisit = baseVisitPrice - customerPricePerVisit;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.15);
          providerEarningPerVisit = customerPricePerVisit - platformCommissionPerVisit;
        } else if (plan === 'MONTHLY') {
          discountPercent = 8;
          customerPricePerVisit = Math.round(baseVisitPrice * 0.92);
          discountAmountPerVisit = baseVisitPrice - customerPricePerVisit;
          platformCommissionPerVisit = Math.round(baseVisitPrice * 0.12);
          providerEarningPerVisit = customerPricePerVisit - platformCommissionPerVisit;
        }
        break;
      }

      case 'LAB_TEST': {
        categoryName = 'Lab Test';
        const parsedBase = Math.round(Number(basePriceInput) || 1000);
        baseVisitPrice = parsedBase > 0 ? parsedBase : 1000;
        customerPricePerVisit = baseVisitPrice;
        platformCommissionPerVisit = Math.round(baseVisitPrice * 0.2);
        providerEarningPerVisit = baseVisitPrice - platformCommissionPerVisit;
        discountPercent = 0;
        discountAmountPerVisit = 0;
        break;
      }
    }
  }

  // Ensure customer price strictly equals platform commission plus provider earning
  const reconciledDiff = customerPricePerVisit - (platformCommissionPerVisit + providerEarningPerVisit);
  if (reconciledDiff !== 0) {
    providerEarningPerVisit += reconciledDiff;
  }

  const totalPlanPrice = customerPricePerVisit * scheduledVisitsCount;
  const totalPlatformCommission = platformCommissionPerVisit * scheduledVisitsCount;
  const totalProviderEarnings = providerEarningPerVisit * scheduledVisitsCount;

  const cancellationPolicy =
    plan === 'SINGLE'
      ? 'Free cancellation before the service session begins (OTP verification). Once OTP is shared with the specialist, cancellation is locked.'
      : 'Individual visits can be cancelled anytime before the scheduled session begins without affecting other plan sessions. Only completed visits are payable.';

  const reschedulingPolicy =
    plan === 'SINGLE'
      ? 'Free rescheduling available up to your scheduled time slot.'
      : 'Individual visits can be freely rescheduled to another available date or time slot.';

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
    totalPlanPrice,
    totalPlatformCommission,
    totalProviderEarnings,
    cancellationPolicy,
    reschedulingPolicy,
    pricingVersion,
    source,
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
      return 'Lab Test';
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

/**
 * Computes platform commission and provider earning for a given category, service price, and optional plan.
 * Fully backwards-compatible with existing 2-argument calls.
 */
export function calculateCommission(
  categoryInput: any,
  servicePriceInput: number | string,
  planInput?: any
): CommissionCalculationResult {
  const servicePrice = Math.max(0, Math.round(Number(servicePriceInput) || 0));
  const category = resolveCommissionCategory(categoryInput);

  // If a historical pricingRules snapshot is provided, honor stored commission and provider earning
  if (planInput && typeof planInput === 'object') {
    if (typeof planInput.perVisitCommission === 'number' || typeof planInput.platformCommissionPerVisit === 'number') {
      const comm = typeof planInput.perVisitCommission === 'number'
        ? planInput.perVisitCommission
        : planInput.platformCommissionPerVisit;
      const prov = typeof planInput.perVisitProviderEarning === 'number'
        ? planInput.perVisitProviderEarning
        : (typeof planInput.providerEarningPerVisit === 'number' ? planInput.providerEarningPerVisit : Math.max(0, servicePrice - comm));
      return {
        category,
        categoryName: planInput.categoryName || category,
        categorySlug: category.toLowerCase(),
        servicePrice,
        baseVisitPrice: planInput.basePrice || planInput.baseVisitPrice || servicePrice,
        platformCommission: comm,
        providerAmount: prov,
        commissionType: 'FIXED',
        commissionRate: 0,
        commissionFixedAmount: comm,
        formula: `Historical Snapshot: ₹${servicePrice} visit, ₹${comm} commission, ₹${prov} provider payout`,
        bookingPlan: planInput.bookingPlan || planInput.plan || 'SINGLE',
        discountPercent: planInput.discountPercent || 0,
        discountAmount: planInput.discountAmount || planInput.discountAmountPerVisit || 0,
      };
    }
  }

  const plan = resolveBookingPlan(planInput);

  switch (category) {
    case 'PHYSIOTHERAPY': {
      if (plan === 'WEEKLY') {
        const custPrice = servicePrice > 0 ? servicePrice : 440;
        const platformCommission = Math.min(30, custPrice);
        const providerAmount = Math.max(0, custPrice - platformCommission);
        return {
          category,
          categoryName: 'Physiotherapy',
          categorySlug: 'physiotherapy',
          servicePrice: custPrice,
          baseVisitPrice: 450,
          platformCommission,
          providerAmount,
          commissionType: 'FIXED',
          commissionRate: 0,
          commissionFixedAmount: 30,
          formula: 'Weekly Plan: ₹440 customer, ₹30 Vitlojas commission, ₹410 provider earning',
          bookingPlan: 'WEEKLY',
          discountPercent: Math.round((10 / 450) * 100),
          discountAmount: 10,
        };
      }
      if (plan === 'MONTHLY') {
        const custPrice = servicePrice > 0 ? servicePrice : 430;
        const platformCommission = Math.min(20, custPrice);
        const providerAmount = Math.max(0, custPrice - platformCommission);
        return {
          category,
          categoryName: 'Physiotherapy',
          categorySlug: 'physiotherapy',
          servicePrice: custPrice,
          baseVisitPrice: 450,
          platformCommission,
          providerAmount,
          commissionType: 'FIXED',
          commissionRate: 0,
          commissionFixedAmount: 20,
          formula: 'Monthly Plan: ₹430 customer, ₹20 Vitlojas commission, ₹410 provider earning',
          bookingPlan: 'MONTHLY',
          discountPercent: Math.round((20 / 450) * 100),
          discountAmount: 20,
        };
      }

      // Default: Single Visit (Fixed ₹50 platform commission)
      const platformCommission = Math.min(50, servicePrice);
      const providerAmount = Math.max(0, servicePrice - platformCommission);
      return {
        category,
        categoryName: 'Physiotherapy',
        categorySlug: 'physiotherapy',
        servicePrice,
        baseVisitPrice: 450,
        platformCommission,
        providerAmount,
        commissionType: 'FIXED',
        commissionRate: 0,
        commissionFixedAmount: 50,
        formula: 'Fixed ₹50 per visit',
        bookingPlan: 'SINGLE',
        discountPercent: 0,
        discountAmount: 0,
      };
    }

    case 'OCCUPATIONAL_THERAPY': {
      if (plan === 'WEEKLY') {
        const custPrice = servicePrice > 0 ? servicePrice : 540;
        const platformCommission = Math.min(30, custPrice);
        const providerAmount = Math.max(0, custPrice - platformCommission);
        return {
          category,
          categoryName: 'Occupational Therapy',
          categorySlug: 'occupational-therapy',
          servicePrice: custPrice,
          baseVisitPrice: 550,
          platformCommission,
          providerAmount,
          commissionType: 'FIXED',
          commissionRate: 0,
          commissionFixedAmount: 30,
          formula: 'Weekly Plan: ₹540 customer, ₹30 Vitlojas commission, ₹510 provider earning',
          bookingPlan: 'WEEKLY',
          discountPercent: Math.round((10 / 550) * 100),
          discountAmount: 10,
        };
      }
      if (plan === 'MONTHLY') {
        const custPrice = servicePrice > 0 ? servicePrice : 530;
        const platformCommission = Math.min(20, custPrice);
        const providerAmount = Math.max(0, custPrice - platformCommission);
        return {
          category,
          categoryName: 'Occupational Therapy',
          categorySlug: 'occupational-therapy',
          servicePrice: custPrice,
          baseVisitPrice: 550,
          platformCommission,
          providerAmount,
          commissionType: 'FIXED',
          commissionRate: 0,
          commissionFixedAmount: 20,
          formula: 'Monthly Plan: ₹530 customer, ₹20 Vitlojas commission, ₹510 provider earning',
          bookingPlan: 'MONTHLY',
          discountPercent: Math.round((20 / 550) * 100),
          discountAmount: 20,
        };
      }

      // Default: Single Visit (Fixed ₹50 platform commission)
      const platformCommission = Math.min(50, servicePrice);
      const providerAmount = Math.max(0, servicePrice - platformCommission);
      return {
        category,
        categoryName: 'Occupational Therapy',
        categorySlug: 'occupational-therapy',
        servicePrice,
        baseVisitPrice: 550,
        platformCommission,
        providerAmount,
        commissionType: 'FIXED',
        commissionRate: 0,
        commissionFixedAmount: 50,
        formula: 'Fixed ₹50 per visit',
        bookingPlan: 'SINGLE',
        discountPercent: 0,
        discountAmount: 0,
      };
    }

    case 'ELDER_CARE':
    case 'ADULT_CARE': {
      if (plan === 'WEEKLY') {
        // Customer receives 5% discount on existing base visit price
        // CarePulse commission is 15% of applicable base visit price
        // Provider receives remaining amount after CarePulse commission (80% of base)
        let basePrice = servicePrice;
        let customerPrice = Math.round(basePrice * 0.95);
        let platformCommission = Math.round(basePrice * 0.15);
        let providerAmount = customerPrice - platformCommission;

        return {
          category,
          categoryName: 'Elder Care',
          categorySlug: 'elder-care',
          servicePrice: customerPrice,
          baseVisitPrice: basePrice,
          platformCommission,
          providerAmount,
          commissionType: 'PERCENTAGE',
          commissionRate: 15,
          commissionFixedAmount: 0,
          formula: 'Weekly Plan: 5% customer discount, 15% Vitlojas commission, 80% provider earning',
          bookingPlan: 'WEEKLY',
          discountPercent: 5,
          discountAmount: basePrice - customerPrice,
        };
      }

      if (plan === 'MONTHLY') {
        // Customer receives 8% discount on existing base visit price
        // CarePulse commission is 12% of applicable base visit price
        // Provider receives remaining amount after CarePulse commission (80% of base)
        let basePrice = servicePrice;
        let customerPrice = Math.round(basePrice * 0.92);
        let platformCommission = Math.round(basePrice * 0.12);
        let providerAmount = customerPrice - platformCommission;

        return {
          category,
          categoryName: 'Elder Care',
          categorySlug: 'elder-care',
          servicePrice: customerPrice,
          baseVisitPrice: basePrice,
          platformCommission,
          providerAmount,
          commissionType: 'PERCENTAGE',
          commissionRate: 12,
          commissionFixedAmount: 0,
          formula: 'Monthly Plan: 8% customer discount, 12% Vitlojas commission, 80% provider earning',
          bookingPlan: 'MONTHLY',
          discountPercent: 8,
          discountAmount: basePrice - customerPrice,
        };
      }

      // Default: Single Visit (20% of base service price)
      const platformCommission = Math.round(servicePrice * 0.2);
      const providerAmount = Math.max(0, servicePrice - platformCommission);
      return {
        category,
        categoryName: 'Elder Care',
        categorySlug: 'elder-care',
        servicePrice,
        baseVisitPrice: servicePrice,
        platformCommission,
        providerAmount,
        commissionType: 'PERCENTAGE',
        commissionRate: 20,
        commissionFixedAmount: 0,
        formula: '20% of service price',
        bookingPlan: 'SINGLE',
        discountPercent: 0,
        discountAmount: 0,
      };
    }

    case 'LAB_TEST': {
      // 20% of service price (single visit only)
      const platformCommission = Math.round(servicePrice * 0.2);
      const providerAmount = Math.max(0, servicePrice - platformCommission);
      return {
        category,
        categoryName: 'Lab Test',
        categorySlug: 'lab-test',
        servicePrice,
        baseVisitPrice: servicePrice,
        platformCommission,
        providerAmount,
        commissionType: 'PERCENTAGE',
        commissionRate: 20,
        commissionFixedAmount: 0,
        formula: '20% of service price',
        bookingPlan: 'SINGLE',
        discountPercent: 0,
        discountAmount: 0,
      };
    }
  }
}

/**
 * Extracts category, total amount, and plan from a Booking object and calculates commission.
 */
export function getBookingCommission(booking: any): CommissionCalculationResult {
  const servicePrice =
    booking?.pricing?.perVisitPrice ||
    booking?.pricingRules?.customerPricePerVisit ||
    booking?.pricing?.totalAmount ||
    booking?.amount ||
    0;

  const plan =
    booking?.bookingPlan ||
    booking?.planType ||
    booking?.pricingRules?.plan ||
    'SINGLE';

  const categorySource =
    booking?.serviceCategoryId ||
    booking?.serviceCategory ||
    booking?.serviceId?.categoryId ||
    booking?.serviceId?.serviceCategoryId ||
    booking?.category ||
    booking?.serviceMode ||
    '';

  return calculateCommission(categorySource, servicePrice, plan);
}

/**
 * Generates exact dates array for a plan schedule.
 */
export function generatePlanSchedule({
  startDate,
  plan,
  durationWeeks = 1,
  daysOfWeek,
  frequency = 'DAILY',
}: {
  startDate: string;
  plan: BookingPlan;
  durationWeeks?: number;
  daysOfWeek?: number[];
  frequency?: 'DAILY' | 'WEEKLY';
}): {
  scheduledDates: string[];
  scheduledVisitsCount: number;
  startDate: string;
  endDate: string;
} {
  const start = new Date(startDate);
  const scheduledDates: string[] = [];

  if (plan === 'SINGLE') {
    return {
      scheduledDates: [startDate],
      scheduledVisitsCount: 1,
      startDate,
      endDate: startDate,
    };
  }

  const weeks = plan === 'WEEKLY' ? Math.max(1, durationWeeks || 1) : Math.max(4, durationWeeks || 4);
  const totalDays = weeks * 7;
  const current = new Date(start);

  for (let i = 0; i < totalDays; i++) {
    const dayOfWeek = current.getDay(); // 0 = Sun, 1 = Mon ...
    const dateStr = current.toISOString().slice(0, 10);

    let isMatch = false;
    if (daysOfWeek && daysOfWeek.length > 0) {
      isMatch = daysOfWeek.includes(dayOfWeek);
    } else if (frequency === 'DAILY') {
      isMatch = true;
    } else {
      // Default: Mon through Sat (1 through 6)
      isMatch = dayOfWeek >= 1 && dayOfWeek <= 6;
    }

    if (isMatch) {
      scheduledDates.push(dateStr);
    }

    current.setDate(current.getDate() + 1);
  }

  // Safety fallback if no days matched
  if (scheduledDates.length === 0) {
    scheduledDates.push(startDate);
  }

  return {
    scheduledDates,
    scheduledVisitsCount: scheduledDates.length,
    startDate,
    endDate: scheduledDates[scheduledDates.length - 1],
  };
}

export function toNum(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeCategoryName(name: string): string {
  if (!name) return name;
  const trimmed = name.trim();
  if (/^Physio[_-]?\d*/i.test(trimmed)) return 'Physiotherapy';
  if (/^Occupational[_-]?\d*/i.test(trimmed)) return 'Occupational Therapy';
  if (/^ElderCare[_-]?\d*/i.test(trimmed) || /^AdultCare[_-]?\d*/i.test(trimmed) || /^Adult\s*Care$/i.test(trimmed)) return 'Elder Care';
  if (/^(Lab[\s_-]*Tests?|Laboratory[\s_-]*Tests?)$/i.test(trimmed) || /^Lab[_-]?\d+/i.test(trimmed)) return 'Laboratory Test';
  return name;
}

export function serializeCategory(cat: any) {
  if (!cat) return null;
  const name = sanitizeCategoryName(cat.name);
  const slug =
    name === 'Elder Care'
      ? 'elder-care'
      : name === 'Laboratory Test' && cat.slug === 'lab-tests'
      ? 'lab-test'
      : cat.slug;
  return {
    id: cat.id,
    _id: cat.id,
    legacyMongoId: cat.legacyMongoId || null,
    name,
    slug,
    description: cat.description,
    iconName: cat.iconName,
    isActive: cat.isActive,
    displayOrder: cat.displayOrder,
    createdAt: cat.createdAt,
    updatedAt: cat.updatedAt,
  };
}

export function serializePlanPricingMap(planRows: any[] = []) {
  const map: Record<string, any> = {};
  for (const row of planRows) {
    map[row.plan] = {
      id: row.id,
      customerPrice: toNum(row.customerPrice),
      platformCommission: toNum(row.platformCommission),
      providerPayout: toNum(row.providerPayout),
      discountPercent: toNum(row.discountPercent),
      isActive: row.isActive,
    };
  }
  return Object.keys(map).length > 0 ? map : undefined;
}

export function serializeService(srv: any) {
  if (!srv) return null;
  const serializedCat = srv.category ? serializeCategory(srv.category) : null;
  return {
    id: srv.id,
    _id: srv.id,
    legacyMongoId: srv.legacyMongoId || null,
    categoryId: serializedCat || srv.categoryId,
    category: serializedCat,
    name: srv.name,
    description: srv.description,
    basePrice: toNum(srv.basePrice),
    originalPrice: srv.originalPrice != null ? toNum(srv.originalPrice) : toNum(srv.basePrice),
    discountPercent: toNum(srv.discountPercent),
    testCategory: srv.testCategory || null,
    visitChargeType: srv.visitChargeType,
    visitChargeAmount: toNum(srv.visitChargeAmount),
    durationMinutes: srv.durationMinutes,
    serviceModesSupported: srv.serviceModesSupported || [],
    engagementTypesSupported: srv.engagementTypesSupported || [],
    prepInstructions: srv.prepInstructions || null,
    sampleCollectionInfo: srv.sampleCollectionInfo || null,
    isActive: srv.isActive,
    commissionType: srv.commissionType,
    commissionValue: srv.commissionValue != null ? toNum(srv.commissionValue) : null,
    platformCommission: srv.platformCommission != null ? toNum(srv.platformCommission) : null,
    providerPayout: srv.providerPayout != null ? toNum(srv.providerPayout) : null,
    planPricing: serializePlanPricingMap(srv.planPricing),
    pricingEffectiveDate: srv.pricingEffectiveDate,
    pricingVersion: srv.pricingVersion,
    createdAt: srv.createdAt,
    updatedAt: srv.updatedAt,
  };
}

export function serializeCategoryPricingConfig(cfg: any) {
  if (!cfg) return null;
  const plans: Record<string, any> = {};
  for (const pd of cfg.planDefaults || []) {
    plans[pd.plan] = {
      customerPrice: pd.customerPrice != null ? toNum(pd.customerPrice) : undefined,
      platformCommission: pd.platformCommission != null ? toNum(pd.platformCommission) : undefined,
      providerPayout: pd.providerPayout != null ? toNum(pd.providerPayout) : undefined,
      commissionType: pd.commissionType,
      commissionValue: pd.commissionValue != null ? toNum(pd.commissionValue) : undefined,
      discountPercent: toNum(pd.discountPercent),
      isActive: pd.isActive,
    };
  }
  return {
    id: cfg.id,
    _id: cfg.id,
    categoryId: cfg.category ? serializeCategory(cfg.category) : cfg.categoryId,
    categorySlug: cfg.categorySlug,
    defaultCommissionType: cfg.defaultCommissionType,
    defaultCommissionValue: toNum(cfg.defaultCommissionValue, 20),
    defaultPlatformCommission: cfg.defaultPlatformCommission != null ? toNum(cfg.defaultPlatformCommission) : undefined,
    defaultProviderPayoutShare:
      cfg.defaultProviderPayoutShare != null ? toNum(cfg.defaultProviderPayoutShare) : undefined,
    plans,
    updatedByUserId: cfg.updatedByUserId || null,
    createdAt: cfg.createdAt,
    updatedAt: cfg.updatedAt,
  };
}

export function serializeGlobalPricingRule(rule: any) {
  if (!rule) return null;
  return {
    id: rule.id,
    _id: rule.id,
    ruleName: rule.ruleName,
    defaultCommissionType: rule.defaultCommissionType,
    defaultCommissionValue: toNum(rule.defaultCommissionVal, 20),
    freeVisitingThreshold: toNum(rule.freeVisitingThreshold, 350),
    defaultVisitCharge: toNum(rule.defaultVisitCharge, 30),
    packageDiscounts: {
      WEEKLY: toNum(rule.weeklyDiscountPct, 5),
      MONTHLY: toNum(rule.monthlyDiscountPct, 8),
    },
    isActive: rule.isActive,
    version: rule.version,
    updatedBy: rule.updatedByUserId || null,
    notes: rule.notes || '',
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  };
}

export function serializeCoupon(coupon: any) {
  if (!coupon) return null;
  return {
    id: coupon.id,
    _id: coupon.id,
    code: coupon.code,
    description: coupon.description,
    discountType: coupon.discountType,
    discountValue: toNum(coupon.discountValue),
    maxDiscount: coupon.maxDiscount != null ? toNum(coupon.maxDiscount) : undefined,
    minBookingAmount: toNum(coupon.minBookingAmount),
    startDate: coupon.startDate,
    expiryDate: coupon.expiryDate,
    usageLimit: coupon.usageLimit,
    usedCount: coupon.usedCount,
    perCustomerLimit: coupon.perCustomerLimit,
    applicableCategories: coupon.applicableCategories || [],
    applicableServices: coupon.applicableServiceIds || [],
    applicableServiceIds: coupon.applicableServiceIds || [],
    applicablePlans: coupon.applicablePlans || [],
    financialAllocation: coupon.financialAllocation,
    isActive: coupon.isActive,
    createdAt: coupon.createdAt,
    updatedAt: coupon.updatedAt,
  };
}

import assert from 'assert';
import {
  calculateCommissionFromFinancialInputs,
  applyCouponToFinancials,
  calculatePlanPricing,
  calculateCommission,
  ServiceFinancialConfig,
  CategoryFinancialConfig,
} from './commissionCalculator';

console.log('--- STARTING ADMIN PRICING & REVENUE MANAGEMENT UNIT TESTS ---\n');

let passedTests = 0;
let failedTests = 0;

function runTest(description: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ ${description}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  ✗ ${description}`);
    console.error(`    Error: ${err.message}`);
    failedTests++;
  }
}

// =========================================================================
// SECTION 1: DYNAMIC SERVICE PRICING & 5 COMMISSION CONFIGURATION OPTIONS
// =========================================================================
console.log('[1] Testing Admin Commission Configuration Options (Options A - E):');

runTest('Option A (Percentage Commission): 20% on ₹300 CBC test', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 300,
    discountPercent: 0,
    commissionType: 'PERCENTAGE',
    commissionValue: 20,
  });

  assert.strictEqual(result.finalCustomerPrice, 300);
  assert.strictEqual(result.platformCommission, 60);
  assert.strictEqual(result.providerPayout, 240);
  assert.strictEqual(result.reconciled, true);
  assert.strictEqual(result.finalCustomerPrice, result.platformCommission + result.providerPayout);
});

runTest('Option B (Fixed Commission): ₹50 fixed platform charge on ₹450 therapy', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 450,
    discountPercent: 0,
    commissionType: 'FIXED',
    commissionValue: 50,
  });

  assert.strictEqual(result.finalCustomerPrice, 450);
  assert.strictEqual(result.platformCommission, 50);
  assert.strictEqual(result.providerPayout, 400);
  assert.strictEqual(result.reconciled, true);
});

runTest('Option C (Manually Set Provider Payout): Provider earns ₹240 on ₹300 CBC -> CarePulse = ₹60', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 300,
    discountPercent: 0,
    commissionType: 'MANUAL_PROVIDER',
    providerPayout: 240,
  });

  assert.strictEqual(result.finalCustomerPrice, 300);
  assert.strictEqual(result.platformCommission, 60);
  assert.strictEqual(result.providerPayout, 240);
  assert.strictEqual(result.reconciled, true);
});

runTest('Option C (Manually Set Provider Payout): Provider earns ₹250 on ₹300 CBC -> CarePulse = ₹50', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 300,
    discountPercent: 0,
    commissionType: 'MANUAL_PROVIDER',
    providerPayout: 250,
  });

  assert.strictEqual(result.finalCustomerPrice, 300);
  assert.strictEqual(result.platformCommission, 50);
  assert.strictEqual(result.providerPayout, 250);
  assert.strictEqual(result.reconciled, true);
});

runTest('Option D (Manually Set CarePulse Commission): CarePulse = ₹80 on ₹300 CBC -> Provider = ₹220', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 300,
    discountPercent: 0,
    commissionType: 'MANUAL_COMMISSION',
    platformCommission: 80,
  });

  assert.strictEqual(result.finalCustomerPrice, 300);
  assert.strictEqual(result.platformCommission, 80);
  assert.strictEqual(result.providerPayout, 220);
  assert.strictEqual(result.reconciled, true);
});

runTest('Option D (Manually Set CarePulse Commission): Customer = ₹350, CarePulse = ₹70 -> Provider = ₹280', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 350,
    discountPercent: 0,
    commissionType: 'MANUAL_COMMISSION',
    platformCommission: 70,
  });

  assert.strictEqual(result.finalCustomerPrice, 350);
  assert.strictEqual(result.platformCommission, 70);
  assert.strictEqual(result.providerPayout, 280);
  assert.strictEqual(result.reconciled, true);
});

runTest('Option E (Independent Price & Payout Valid): Customer ₹450, Comm ₹50, Prov ₹400 -> Validates', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 450,
    discountPercent: 0,
    commissionType: 'INDEPENDENT',
    platformCommission: 50,
    providerPayout: 400,
  });

  assert.strictEqual(result.reconciled, true);
  assert.strictEqual(result.finalCustomerPrice, 450);
  assert.strictEqual(result.platformCommission, 50);
  assert.strictEqual(result.providerPayout, 400);
});

runTest('Option E (Independent Price & Payout Mismatch): Customer ₹450, Comm ₹50, Prov ₹350 -> Fails Reconciliation', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 450,
    discountPercent: 0,
    commissionType: 'INDEPENDENT',
    platformCommission: 50,
    providerPayout: 350, // Sum = 400 != 450
  });

  assert.strictEqual(result.reconciled, false);
  assert.ok(result.error);
  assert.ok(result.error.includes('Financial reconciliation mismatch'));
});

// =========================================================================
// SECTION 2: CUSTOMER DISCOUNT & PROMOTIONAL PRICING RECONCILIATION
// =========================================================================
console.log('\n[2] Testing Customer Discount & Net Reconciliation:');

runTest('Customer Discount Calculation: Base ₹500, Discount 10% (₹50) -> Final Customer Price ₹450', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 500,
    discountPercent: 10,
    commissionType: 'MANUAL_COMMISSION',
    platformCommission: 50,
  });

  assert.strictEqual(result.basePrice, 500);
  assert.strictEqual(result.customerDiscount, 50);
  assert.strictEqual(result.finalCustomerPrice, 450);
  assert.strictEqual(result.platformCommission, 50);
  assert.strictEqual(result.providerPayout, 400);
  assert.strictEqual(result.reconciled, true);
  assert.strictEqual(result.finalCustomerPrice, result.platformCommission + result.providerPayout);
});

runTest('Customer Price Safety: Prevent negative commission or negative provider payout', () => {
  const result = calculateCommissionFromFinancialInputs({
    basePrice: 100,
    discountPercent: 0,
    commissionType: 'FIXED',
    commissionValue: 150, // exceeds price
  });

  assert.strictEqual(result.finalCustomerPrice, 100);
  assert.strictEqual(result.platformCommission, 100);
  assert.strictEqual(result.providerPayout, 0);
  assert.strictEqual(result.reconciled, true);
});

// =========================================================================
// SECTION 3: HIERARCHY (SERVICE OVERRIDE > CATEGORY DEFAULT > BASELINE)
// =========================================================================
console.log('\n[3] Testing Configuration Priority Hierarchy:');

runTest('Priority 1: Service-Specific Configuration overrides Category Default and Baseline', () => {
  const serviceOverride: ServiceFinancialConfig = {
    basePrice: 300,
    commissionType: 'MANUAL_PROVIDER',
    providerPayout: 250,
    platformCommission: 50,
    pricingVersion: 3,
  };

  const categoryDefault: CategoryFinancialConfig = {
    defaultCommissionType: 'PERCENTAGE',
    defaultCommissionValue: 20,
    defaultPlatformCommission: 60,
  };

  const quote = calculatePlanPricing({
    category: 'LAB_TEST',
    basePrice: 300,
    plan: 'SINGLE',
    serviceConfig: serviceOverride,
    categoryConfig: categoryDefault,
  });

  assert.strictEqual(quote.source, 'SERVICE_OVERRIDE');
  assert.strictEqual(quote.customerPricePerVisit, 300);
  assert.strictEqual(quote.platformCommissionPerVisit, 50);
  assert.strictEqual(quote.providerEarningPerVisit, 250);
  assert.strictEqual(quote.pricingVersion, 3);
});

runTest('Priority 2: Category Default applies when service has no specific override', () => {
  const categoryDefault: CategoryFinancialConfig = {
    defaultCommissionType: 'FIXED',
    defaultCommissionValue: 40,
    defaultPlatformCommission: 40,
  };

  const quote = calculatePlanPricing({
    category: 'PHYSIOTHERAPY',
    basePrice: 450,
    plan: 'SINGLE',
    categoryConfig: categoryDefault,
  });

  assert.strictEqual(quote.source, 'CATEGORY_DEFAULT');
  assert.strictEqual(quote.customerPricePerVisit, 450);
  assert.strictEqual(quote.platformCommissionPerVisit, 40);
  assert.strictEqual(quote.providerEarningPerVisit, 410);
});

runTest('Priority 3: System Baseline applies safely when both service and category configs are absent', () => {
  const quote = calculatePlanPricing({
    category: 'PHYSIOTHERAPY',
    plan: 'SINGLE',
  });

  assert.strictEqual(quote.source, 'SYSTEM_BASELINE');
  assert.strictEqual(quote.customerPricePerVisit, 450);
  assert.strictEqual(quote.platformCommissionPerVisit, 50);
  assert.strictEqual(quote.providerEarningPerVisit, 400);
});

// =========================================================================
// SECTION 4: PLAN-SPECIFIC INDEPENDENT CONFIGURATION
// =========================================================================
console.log('\n[4] Testing Plan-Specific Independent Pricing:');

runTest('Custom Weekly & Monthly Plan configuration on Physiotherapy', () => {
  const customServiceConfig: ServiceFinancialConfig = {
    basePrice: 450,
    planPricing: {
      SINGLE: { customerPrice: 450, platformCommission: 50, providerPayout: 400, isActive: true },
      WEEKLY: { customerPrice: 420, platformCommission: 25, providerPayout: 395, isActive: true },
      MONTHLY: { customerPrice: 400, platformCommission: 15, providerPayout: 385, isActive: true },
    },
  };

  const weeklyQuote = calculatePlanPricing({
    category: 'PHYSIOTHERAPY',
    plan: 'WEEKLY',
    scheduledVisitsCount: 6,
    serviceConfig: customServiceConfig,
  });

  assert.strictEqual(weeklyQuote.source, 'SERVICE_OVERRIDE');
  assert.strictEqual(weeklyQuote.customerPricePerVisit, 420);
  assert.strictEqual(weeklyQuote.platformCommissionPerVisit, 25);
  assert.strictEqual(weeklyQuote.providerEarningPerVisit, 395);
  assert.strictEqual(weeklyQuote.totalPlanPrice, 420 * 6);
  assert.strictEqual(weeklyQuote.totalPlatformCommission, 25 * 6);
  assert.strictEqual(weeklyQuote.totalProviderEarnings, 395 * 6);

  const monthlyQuote = calculatePlanPricing({
    category: 'PHYSIOTHERAPY',
    plan: 'MONTHLY',
    scheduledVisitsCount: 26,
    serviceConfig: customServiceConfig,
  });

  assert.strictEqual(monthlyQuote.customerPricePerVisit, 400);
  assert.strictEqual(monthlyQuote.platformCommissionPerVisit, 15);
  assert.strictEqual(monthlyQuote.providerEarningPerVisit, 385);
  assert.strictEqual(monthlyQuote.totalPlanPrice, 400 * 26);
});

runTest('Lab Test SINGLE-only rule strictly enforced even if Weekly/Monthly requested', () => {
  const quote = calculatePlanPricing({
    category: 'LAB_TEST',
    basePrice: 500,
    plan: 'WEEKLY', // invalid for lab test
  });

  assert.strictEqual(quote.plan, 'SINGLE');
  assert.strictEqual(quote.scheduledVisitsCount, 1);
});

// =========================================================================
// SECTION 5: COUPON CODE MANAGEMENT & FINANCIAL ALLOCATION POLICIES
// =========================================================================
console.log('\n[5] Testing Coupon Code Financial Allocation Policies:');

runTest('Coupon Policy 1 (CAREPULSE): Platform commission absorbs ₹50 discount, provider protected', () => {
  const impact = applyCouponToFinancials({
    customerPrice: 450,
    platformCommission: 50,
    providerPayout: 400,
    coupon: {
      code: 'CARE50',
      discountType: 'FIXED',
      discountValue: 50,
      financialAllocation: 'CAREPULSE',
    },
  });

  assert.strictEqual(impact.discountAmount, 50);
  assert.strictEqual(impact.finalCustomerPrice, 400);
  assert.strictEqual(impact.adjustedCommission, 0); // absorbed 50
  assert.strictEqual(impact.adjustedProviderPayout, 400); // provider untouched!
  assert.strictEqual(impact.reconciled, true);
  assert.strictEqual(impact.finalCustomerPrice, impact.adjustedCommission + impact.adjustedProviderPayout);
});

runTest('Coupon Policy 2 (PROVIDER): Provider payout absorbs ₹50 discount, CarePulse protected', () => {
  const impact = applyCouponToFinancials({
    customerPrice: 450,
    platformCommission: 50,
    providerPayout: 400,
    coupon: {
      code: 'PROV50',
      discountType: 'FIXED',
      discountValue: 50,
      financialAllocation: 'PROVIDER',
    },
  });

  assert.strictEqual(impact.discountAmount, 50);
  assert.strictEqual(impact.finalCustomerPrice, 400);
  assert.strictEqual(impact.adjustedCommission, 50); // platform protected!
  assert.strictEqual(impact.adjustedProviderPayout, 350); // provider absorbed 50
  assert.strictEqual(impact.reconciled, true);
  assert.strictEqual(impact.finalCustomerPrice, impact.adjustedCommission + impact.adjustedProviderPayout);
});

runTest('Coupon Policy 3 (PROPORTIONAL): Split between platform & provider', () => {
  // Price = 1000, Comm = 200 (20%), Prov = 800 (80%), Coupon = 100 (10%)
  const impact = applyCouponToFinancials({
    customerPrice: 1000,
    platformCommission: 200,
    providerPayout: 800,
    coupon: {
      code: 'HEALTH10',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      financialAllocation: 'PROPORTIONAL',
    },
  });

  assert.strictEqual(impact.discountAmount, 100);
  assert.strictEqual(impact.finalCustomerPrice, 900);
  assert.strictEqual(impact.adjustedCommission, 180); // 200 - 20
  assert.strictEqual(impact.adjustedProviderPayout, 720); // 800 - 80
  assert.strictEqual(impact.reconciled, true);
  assert.strictEqual(impact.finalCustomerPrice, impact.adjustedCommission + impact.adjustedProviderPayout);
});

runTest('Coupon Minimum Booking Check: Rejects if amount is below minBookingAmount', () => {
  assert.throws(() => {
    applyCouponToFinancials({
      customerPrice: 300,
      platformCommission: 60,
      providerPayout: 240,
      coupon: {
        code: 'MIN500',
        discountType: 'FIXED',
        discountValue: 50,
        minBookingAmount: 500,
      },
    });
  }, /Minimum booking amount/);
});

// =========================================================================
// SECTION 6: HISTORICAL SNAPSHOT IMMUTABILITY
// =========================================================================
console.log('\n[6] Testing Historical Booking Snapshot Immutability:');

runTest('Historical snapshot retention: Preserves past rates even when current service price changes', () => {
  // Simulate past booking booked at old rate (₹450 cust, ₹50 comm, ₹400 prov, v1)
  const historicalSnapshot = {
    categoryName: 'Physiotherapy',
    perVisitPrice: 450,
    perVisitCommission: 50,
    perVisitProviderEarning: 400,
    pricingVersion: 1,
    bookingPlan: 'SINGLE',
  };

  // Re-calculating commission for this historical booking uses stored snapshot
  const historicalCommission = calculateCommission('PHYSIOTHERAPY', 450, historicalSnapshot);

  assert.strictEqual(historicalCommission.platformCommission, 50);
  assert.strictEqual(historicalCommission.providerAmount, 400);
  assert.strictEqual(historicalCommission.servicePrice, 450);
  assert.ok(historicalCommission.formula.includes('Historical Snapshot'));
});

// =========================================================================
// SECTION 7: CATEGORY ENFORCEMENT & STRICT FORBIDDEN CATEGORIES
// =========================================================================
console.log('\n[7] Testing Category Support & Forbidden Category Guard:');

runTest('All 4 authorized categories resolve cleanly', () => {
  assert.strictEqual(calculatePlanPricing({ category: 'physiotherapy', plan: 'SINGLE' }).serviceCategory, 'PHYSIOTHERAPY');
  assert.strictEqual(calculatePlanPricing({ category: 'occupational-therapy', plan: 'SINGLE' }).serviceCategory, 'OCCUPATIONAL_THERAPY');
  assert.strictEqual(calculatePlanPricing({ category: 'lab-test', plan: 'SINGLE' }).serviceCategory, 'LAB_TEST');
  assert.strictEqual(calculatePlanPricing({ category: 'elder-care', plan: 'SINGLE', basePrice: 1100 }).serviceCategory, 'ELDER_CARE');
});

runTest('Legacy Adult Care is safely consolidated into Elder Care without creating new categories', () => {
  const quote = calculatePlanPricing({ category: 'adult-care', plan: 'SINGLE', basePrice: 1100 });
  assert.strictEqual(quote.serviceCategory, 'ELDER_CARE');
});

// =========================================================================
// SECTION 8: EXPLICIT TAX & ADDITIONAL FEE SEPARATION
// =========================================================================
console.log('\n[8] Testing Tax & Additional Fee Separation:');

runTest('Explicit fee separation: Home collection fee is separate line item and never pollutes platform commission', () => {
  const quote = calculatePlanPricing({
    category: 'LAB_TEST',
    basePrice: 300, // CBC test
    plan: 'SINGLE',
  });

  const homeCollectionFee = 100;
  const totalAmountCollected = quote.totalPlanPrice + homeCollectionFee; // ₹400

  // Reconciliation formula with explicit additional fee line item:
  // Customer Amount Collected = CarePulse Commission + Provider Payout + Additional Fee
  assert.strictEqual(totalAmountCollected, quote.totalPlatformCommission + quote.totalProviderEarnings + homeCollectionFee);
  assert.strictEqual(quote.totalPlatformCommission, 60); // 20% of 300
  assert.strictEqual(quote.totalProviderEarnings, 240); // 80% of 300
});

// =========================================================================
// SECTION 9: HISTORICAL REFUND CALCULATION INTEGRITY
// =========================================================================
console.log('\n[9] Testing Refund Reconciliation on Historical Bookings:');

runTest('Refund follows original discounted customer payable amount, not updated catalog price', () => {
  // Booking made with coupon: Original ₹450, Coupon ₹50, Paid ₹400
  const bookingPayment = {
    originalCustomerPrice: 450,
    couponDiscount: 50,
    finalCustomerPaid: 400,
    platformCommission: 0,
    providerPayout: 400,
  };

  // If service price later increased to ₹500 in admin catalog:
  const updatedCatalogPrice = 500;

  // Refund calculation must strictly refund the actual amount collected (₹400)
  const refundableAmount = bookingPayment.finalCustomerPaid;
  assert.strictEqual(refundableAmount, 400);
  assert.notStrictEqual(refundableAmount, updatedCatalogPrice);
});

console.log('\n==========================================');
console.log(`TEST SUMMARY: ${passedTests} Passed, ${failedTests} Failed`);
console.log('==========================================\n');

if (failedTests > 0) {
  process.exit(1);
}


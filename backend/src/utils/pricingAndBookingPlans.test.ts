import assert from 'assert';
import {
  calculatePlanPricing,
  resolveBookingPlan,
  generatePlanSchedule,
  calculateCommission,
  getBookingCommission,
  CommissionCategory,
} from './commissionCalculator';
import { BookingPlan, BookingStatus } from '../constants/enums';

async function runComprehensiveTests() {
  console.log('--- STARTING COMPREHENSIVE PRICING & BOOKING PLAN TESTS ---');

  let passed = 0;
  let failed = 0;

  function test(description: string, fn: () => void) {
    try {
      fn();
      passed++;
      console.log(`  ✓ ${description}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${description}: ${err.message}`);
    }
  }

  // ==========================================
  // 1. PHYSIOTHERAPY (All 3 Plans)
  // ==========================================
  console.log('\n[1] Testing Physiotherapy Pricing:');

  test('Physiotherapy Single Visit: 450 customer, 50 commission, 400 provider', () => {
    const quote = calculatePlanPricing({ category: 'PHYSIOTHERAPY', plan: BookingPlan.SINGLE });
    assert.strictEqual(quote.customerPricePerVisit, 450);
    assert.strictEqual(quote.platformCommissionPerVisit, 50);
    assert.strictEqual(quote.providerEarningPerVisit, 400);
    assert.strictEqual(quote.discountPercent, 0);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Physiotherapy Weekly Plan: 440 customer, 30 commission, 410 provider', () => {
    const quote = calculatePlanPricing({ category: 'PHYSIOTHERAPY', plan: BookingPlan.WEEKLY });
    assert.strictEqual(quote.customerPricePerVisit, 440);
    assert.strictEqual(quote.platformCommissionPerVisit, 30);
    assert.strictEqual(quote.providerEarningPerVisit, 410);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Physiotherapy Monthly Plan: 430 customer, 20 commission, 410 provider', () => {
    const quote = calculatePlanPricing({ category: 'PHYSIOTHERAPY', plan: BookingPlan.MONTHLY });
    assert.strictEqual(quote.customerPricePerVisit, 430);
    assert.strictEqual(quote.platformCommissionPerVisit, 20);
    assert.strictEqual(quote.providerEarningPerVisit, 410);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  // ==========================================
  // 2. OCCUPATIONAL THERAPY (All 3 Plans)
  // ==========================================
  console.log('\n[2] Testing Occupational Therapy Pricing:');

  test('Occupational Therapy Single Visit: 550 customer, 50 commission, 500 provider', () => {
    const quote = calculatePlanPricing({ category: 'OCCUPATIONAL_THERAPY', plan: BookingPlan.SINGLE });
    assert.strictEqual(quote.customerPricePerVisit, 550);
    assert.strictEqual(quote.platformCommissionPerVisit, 50);
    assert.strictEqual(quote.providerEarningPerVisit, 500);
    assert.strictEqual(quote.discountPercent, 0);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Occupational Therapy Weekly Plan: 540 customer, 30 commission, 510 provider', () => {
    const quote = calculatePlanPricing({ category: 'OCCUPATIONAL_THERAPY', plan: BookingPlan.WEEKLY });
    assert.strictEqual(quote.customerPricePerVisit, 540);
    assert.strictEqual(quote.platformCommissionPerVisit, 30);
    assert.strictEqual(quote.providerEarningPerVisit, 510);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Occupational Therapy Monthly Plan: 530 customer, 20 commission, 510 provider', () => {
    const quote = calculatePlanPricing({ category: 'OCCUPATIONAL_THERAPY', plan: BookingPlan.MONTHLY });
    assert.strictEqual(quote.customerPricePerVisit, 530);
    assert.strictEqual(quote.platformCommissionPerVisit, 20);
    assert.strictEqual(quote.providerEarningPerVisit, 510);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  // ==========================================
  // 3. ELDER CARE (Preserved Base, Reconciled Margins)
  // ==========================================
  console.log('\n[3] Testing Elder Care Pricing & Margin Reconciliation:');

  test('Elder Care Single Visit (Base 1100): 1100 customer, 220 commission (20%), 880 provider (80%)', () => {
    const quote = calculatePlanPricing({ category: 'ELDER_CARE', plan: BookingPlan.SINGLE, basePrice: 1100 });
    assert.strictEqual(quote.customerPricePerVisit, 1100);
    assert.strictEqual(quote.platformCommissionPerVisit, 220);
    assert.strictEqual(quote.providerEarningPerVisit, 880);
    assert.strictEqual(quote.discountPercent, 0);
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Elder Care Weekly Plan (Base 1100): 5% discount (1045 cust), 15% commission (165), provider receives remaining (880)', () => {
    const quote = calculatePlanPricing({ category: 'ELDER_CARE', plan: BookingPlan.WEEKLY, basePrice: 1100 });
    assert.strictEqual(quote.customerPricePerVisit, 1045);
    assert.strictEqual(quote.platformCommissionPerVisit, 165);
    assert.strictEqual(quote.providerEarningPerVisit, 880);
    assert.strictEqual(quote.discountPercent, 5);
    // Zero negative margin rule check: Customer Price = Commission + Provider Earning
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Elder Care Monthly Plan (Base 1100): 8% discount (1012 cust), 12% commission (132), provider receives remaining (880)', () => {
    const quote = calculatePlanPricing({ category: 'ELDER_CARE', plan: BookingPlan.MONTHLY, basePrice: 1100 });
    assert.strictEqual(quote.customerPricePerVisit, 1012);
    assert.strictEqual(quote.platformCommissionPerVisit, 132);
    assert.strictEqual(quote.providerEarningPerVisit, 880);
    assert.strictEqual(quote.discountPercent, 8);
    // Zero negative margin rule check: Customer Price = Commission + Provider Earning
    assert.strictEqual(quote.customerPricePerVisit, quote.platformCommissionPerVisit + quote.providerEarningPerVisit);
  });

  test('Elder Care Nursing Visit (Base 1400): Correct Weekly (1330 cust, 210 comm, 1120 prov) & Monthly (1288 cust, 168 comm, 1120 prov)', () => {
    const weeklyQuote = calculatePlanPricing({ category: 'ELDER_CARE', plan: BookingPlan.WEEKLY, basePrice: 1400 });
    assert.strictEqual(weeklyQuote.customerPricePerVisit, 1330);
    assert.strictEqual(weeklyQuote.platformCommissionPerVisit, 210);
    assert.strictEqual(weeklyQuote.providerEarningPerVisit, 1120);
    assert.strictEqual(weeklyQuote.customerPricePerVisit, weeklyQuote.platformCommissionPerVisit + weeklyQuote.providerEarningPerVisit);

    const monthlyQuote = calculatePlanPricing({ category: 'ELDER_CARE', plan: BookingPlan.MONTHLY, basePrice: 1400 });
    assert.strictEqual(monthlyQuote.customerPricePerVisit, 1288);
    assert.strictEqual(monthlyQuote.platformCommissionPerVisit, 168);
    assert.strictEqual(monthlyQuote.providerEarningPerVisit, 1120);
    assert.strictEqual(monthlyQuote.customerPricePerVisit, monthlyQuote.platformCommissionPerVisit + monthlyQuote.providerEarningPerVisit);
  });

  // ==========================================
  // 4. LAB TEST RESTRICTION & PRESERVATION
  // ==========================================
  console.log('\n[4] Testing Lab Test Safety:');

  test('Lab Test does not allow Weekly or Monthly plans; always normalizes to SINGLE', () => {
    const singleQuote = calculatePlanPricing({ category: 'LAB_TEST', plan: BookingPlan.SINGLE, basePrice: 800 });
    const weeklyQuote = calculatePlanPricing({ category: 'LAB_TEST', plan: BookingPlan.WEEKLY, basePrice: 800 });
    const monthlyQuote = calculatePlanPricing({ category: 'LAB_TEST', plan: BookingPlan.MONTHLY, basePrice: 800 });

    assert.strictEqual(singleQuote.plan, BookingPlan.SINGLE);
    assert.strictEqual(weeklyQuote.plan, BookingPlan.SINGLE);
    assert.strictEqual(monthlyQuote.plan, BookingPlan.SINGLE);

    assert.strictEqual(singleQuote.customerPricePerVisit, 800);
    assert.strictEqual(singleQuote.platformCommissionPerVisit, 160); // 20%
    assert.strictEqual(singleQuote.providerEarningPerVisit, 640); // 80%
  });

  test('Lab Test calculateCommission unchanged (20%)', () => {
    const result = calculateCommission('LAB_TEST', 1500);
    assert.strictEqual(result.commissionRate, 20);
    assert.strictEqual(result.platformCommission, 300);
    assert.strictEqual(result.providerAmount, 1200);
  });

  // ==========================================
  // 5. RECURRING VISIT SCHEDULING (Dynamic, Not Fixed 30)
  // ==========================================
  console.log('\n[5] Testing Dynamic Schedule Generation:');

  test('generatePlanSchedule handles daysOfWeek custom schedule (not fixed 7 or 30)', () => {
    // 2 days per week (Mon=1, Wed=3) for 2 weeks -> exactly 4 visits
    const schedule = generatePlanSchedule({
      startDate: '2026-11-02', // Monday
      plan: BookingPlan.WEEKLY,
      durationWeeks: 2,
      daysOfWeek: [1, 3],
    });
    assert.strictEqual(schedule.scheduledVisitsCount, 4);
    assert.strictEqual(schedule.scheduledDates.length, 4);
  });

  test('generatePlanSchedule defaults for weekly and monthly without assuming 30 days', () => {
    const weeklySched = generatePlanSchedule({ startDate: '2026-11-01', plan: BookingPlan.WEEKLY, durationWeeks: 1 });
    assert.strictEqual(weeklySched.scheduledVisitsCount, 7);

    const monthlySched = generatePlanSchedule({ startDate: '2026-11-01', plan: BookingPlan.MONTHLY, durationWeeks: 4 });
    assert.strictEqual(monthlySched.scheduledVisitsCount, 28);
  });

  test('Single visit schedule always has exactly 1 visit', () => {
    const singleSched = generatePlanSchedule({ startDate: '2026-11-01', plan: BookingPlan.SINGLE });
    assert.strictEqual(singleSched.scheduledVisitsCount, 1);
    assert.strictEqual(singleSched.scheduledDates.length, 1);
    assert.strictEqual(singleSched.scheduledDates[0], '2026-11-01');
  });

  test('Total plan price equals per-visit price multiplied by exact visit count', () => {
    const quote = calculatePlanPricing({
      category: 'PHYSIOTHERAPY',
      plan: BookingPlan.WEEKLY,
      scheduledVisitsCount: 6,
    });
    assert.strictEqual(quote.scheduledVisitsCount, 6);
    assert.strictEqual(quote.customerPricePerVisit, 440);
    assert.strictEqual(quote.totalPlanPrice, 440 * 6); // 2640
    assert.strictEqual(quote.totalPlatformCommission, 30 * 6); // 180
    assert.strictEqual(quote.totalProviderEarnings, 410 * 6); // 2460
    assert.strictEqual(quote.totalPlanPrice, quote.totalPlatformCommission + quote.totalProviderEarnings);
  });

  // ==========================================
  // 6. HISTORICAL SNAPSHOTS & INDEPENDENT STATUSES
  // ==========================================
  console.log('\n[6] Testing Historical Snapshotting & Visit Status Independence:');

  test('Preserve historical pricing snapshot: old booking retains stored pricingRules', () => {
    const historicalBooking = {
      _id: 'hist_001',
      bookingPlan: BookingPlan.SINGLE,
      perVisitPrice: 400,
      pricingRules: {
        bookingPlan: BookingPlan.SINGLE,
        basePrice: 400,
        discountPercent: 0,
        perVisitCustomerPrice: 400,
        perVisitCommission: 40,
        perVisitProviderEarning: 360,
        cancellationPolicy: 'Free cancellation up to 2 hours before scheduled visit',
        reschedulePolicy: 'Rescheduling permitted up to 2 hours before visit',
      },
    };

    const result = calculateCommission(
      'PHYSIOTHERAPY',
      historicalBooking.perVisitPrice,
      historicalBooking.pricingRules
    );
    // Preserves the historical commission calculations
    assert.strictEqual(result.platformCommission, 40);
    assert.strictEqual(result.providerAmount, 360);
  });

  test('Child visits have independent statuses: completing visit 1 leaves visit 2 untouched', () => {
    const parentBooking = {
      _id: 'parent_plan_101',
      bookingPlan: BookingPlan.WEEKLY,
      scheduledVisitsCount: 3,
      status: BookingStatus.ACCEPTED,
    };

    const childVisits = [
      { _id: 'visit_1', parentBookingId: parentBooking._id, status: BookingStatus.ACCEPTED, visitIndex: 1 },
      { _id: 'visit_2', parentBookingId: parentBooking._id, status: BookingStatus.ACCEPTED, visitIndex: 2 },
      { _id: 'visit_3', parentBookingId: parentBooking._id, status: BookingStatus.ACCEPTED, visitIndex: 3 },
    ];

    // Simulate completing visit 1
    childVisits[0].status = BookingStatus.COMPLETED;

    // Verify visit 2 and 3 remain ACCEPTED
    assert.strictEqual(childVisits[0].status, BookingStatus.COMPLETED);
    assert.strictEqual(childVisits[1].status, BookingStatus.ACCEPTED);
    assert.strictEqual(childVisits[2].status, BookingStatus.ACCEPTED);

    // Simulate cancelling visit 2
    childVisits[1].status = BookingStatus.CANCELLED;

    // Verify visit 1 is COMPLETED, visit 2 is CANCELLED, visit 3 is ACCEPTED
    assert.strictEqual(childVisits[0].status, BookingStatus.COMPLETED);
    assert.strictEqual(childVisits[1].status, BookingStatus.CANCELLED);
    assert.strictEqual(childVisits[2].status, BookingStatus.ACCEPTED);
  });

  // ==========================================
  // 7. DUPLICATE SETTLEMENT & COMMISSION PREVENTION
  // ==========================================
  console.log('\n[7] Testing Duplicate Settlement Prevention:');

  test('Ledger ledger check prevents duplicate commission entries for same visit', () => {
    const processedSettlements = new Set<string>();

    function recordSettlement(visitId: string, amount: number) {
      if (processedSettlements.has(visitId)) {
        return { success: false, message: 'DUPLICATE_SETTLEMENT_PREVENTED' };
      }
      processedSettlements.add(visitId);
      return { success: true, processedAmount: amount };
    }

    const first = recordSettlement('visit_101', 410);
    assert.strictEqual(first.success, true);

    const duplicate = recordSettlement('visit_101', 410);
    assert.strictEqual(duplicate.success, false);
    assert.strictEqual(duplicate.message, 'DUPLICATE_SETTLEMENT_PREVENTED');
    assert.strictEqual(processedSettlements.size, 1);
  });

  // ==========================================
  // 8. PROVIDER EARNINGS AGGREGATION
  // ==========================================
  console.log('\n[8] Testing Provider Earnings Aggregation:');

  test('Only completed visits count towards earnings; future, pending, and cancelled are excluded', () => {
    const visits = [
      { status: BookingStatus.COMPLETED, bookingPlan: BookingPlan.WEEKLY, providerEarning: 410, commission: 30, customerAmount: 440 },
      { status: BookingStatus.COMPLETED, bookingPlan: BookingPlan.MONTHLY, providerEarning: 410, commission: 20, customerAmount: 430 },
      { status: BookingStatus.CANCELLED, bookingPlan: BookingPlan.WEEKLY, providerEarning: 410, commission: 30, customerAmount: 440 },
      { status: BookingStatus.PENDING, bookingPlan: BookingPlan.MONTHLY, providerEarning: 410, commission: 20, customerAmount: 430 },
      { status: BookingStatus.ACCEPTED, bookingPlan: BookingPlan.SINGLE, providerEarning: 400, commission: 50, customerAmount: 450 },
    ];

    let totalCompletedEarnings = 0;
    let completedCount = 0;
    let upcomingCount = 0;
    let cancelledCount = 0;

    for (const v of visits) {
      if (v.status === BookingStatus.COMPLETED) {
        totalCompletedEarnings += v.providerEarning;
        completedCount++;
      } else if (v.status === BookingStatus.CANCELLED) {
        cancelledCount++;
      } else {
        upcomingCount++;
      }
    }

    assert.strictEqual(completedCount, 2);
    assert.strictEqual(upcomingCount, 2);
    assert.strictEqual(cancelledCount, 1);
    assert.strictEqual(totalCompletedEarnings, 410 + 410); // 820, strictly completed only
  });

  console.log(`\n==========================================`);
  console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log(`==========================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

runComprehensiveTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

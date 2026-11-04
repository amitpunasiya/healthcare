import { calculateCommission, resolveCommissionCategory } from './commissionCalculator';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  ✓ PASSED: ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ✗ FAILED: ${testName}`);
    testsFailed++;
  }
}

console.log('\n===============================================================');
console.log(' RUNNING CAREPULSE CATEGORY COMMISSION TEST SUITE              ');
console.log('===============================================================\n');

// 1. Physiotherapy ₹450 -> ₹50 platform -> ₹400 provider
console.log('Test 1: Physiotherapy ₹450 -> ₹50 platform -> ₹400 provider');
const t1 = calculateCommission('physiotherapy', 450);
assert(t1.category === 'PHYSIOTHERAPY', 'Category resolved to PHYSIOTHERAPY');
assert(t1.platformCommission === 50, 'Platform commission is ₹50');
assert(t1.providerAmount === 400, 'Provider amount is ₹400');
assert(t1.commissionType === 'FIXED', 'Commission type is FIXED');
assert(t1.commissionFixedAmount === 50, 'Fixed amount is 50');

// 2. Physiotherapy ₹500 -> ₹50 platform -> ₹450 provider
console.log('\nTest 2: Physiotherapy ₹500 -> ₹50 platform -> ₹450 provider');
const t2 = calculateCommission('PHYSIOTHERAPY', 500);
assert(t2.category === 'PHYSIOTHERAPY', 'Category resolved to PHYSIOTHERAPY');
assert(t2.platformCommission === 50, 'Platform commission is ₹50');
assert(t2.providerAmount === 450, 'Provider amount is ₹450');
assert(t2.commissionType === 'FIXED', 'Commission type is FIXED');

// 3. Occupational Therapy ₹450 -> ₹50 platform -> ₹400 provider
console.log('\nTest 3: Occupational Therapy ₹450 -> ₹50 platform -> ₹400 provider');
const t3 = calculateCommission('occupational-therapy', 450);
assert(t3.category === 'OCCUPATIONAL_THERAPY', 'Category resolved to OCCUPATIONAL_THERAPY');
assert(t3.platformCommission === 50, 'Platform commission is ₹50');
assert(t3.providerAmount === 400, 'Provider amount is ₹400');
assert(t3.commissionType === 'FIXED', 'Commission type is FIXED');

// 4. Occupational Therapy ₹550 -> ₹50 platform -> ₹500 provider
console.log('\nTest 4: Occupational Therapy ₹550 -> ₹50 platform -> ₹500 provider');
const t4 = calculateCommission('Occupational Therapy', 550);
assert(t4.category === 'OCCUPATIONAL_THERAPY', 'Category resolved to OCCUPATIONAL_THERAPY');
assert(t4.platformCommission === 50, 'Platform commission is ₹50');
assert(t4.providerAmount === 500, 'Provider amount is ₹500');
assert(t4.commissionType === 'FIXED', 'Commission type is FIXED');

// 5. Elder Care ₹1,000 -> ₹200 platform -> ₹800 provider
console.log('\nTest 5: Elder Care ₹1,000 -> ₹200 platform -> ₹800 provider');
const t5 = calculateCommission('elder-care', 1000);
assert(t5.category === 'ELDER_CARE', 'Category resolved to ELDER_CARE');
assert(t5.platformCommission === 200, 'Platform commission (20%) is ₹200');
assert(t5.providerAmount === 800, 'Provider amount is ₹800');
assert(t5.commissionType === 'PERCENTAGE', 'Commission type is PERCENTAGE');
assert(t5.commissionRate === 20, 'Commission rate is 20%');

// 6. Elder Care ₹500 -> ₹100 platform -> ₹400 provider (legacy alias test)
console.log('\nTest 6: Elder Care ₹500 -> ₹100 platform -> ₹400 provider (legacy alias test)');
const t6 = calculateCommission('adult-care', 500);
assert(t6.category === 'ELDER_CARE', 'Category resolved to ELDER_CARE (from legacy alias)');
assert(t6.platformCommission === 100, 'Platform commission (20%) is ₹100');
assert(t6.providerAmount === 400, 'Provider amount is ₹400');

// 7. Lab ₹1,000 -> ₹200 platform -> ₹800 provider
console.log('\nTest 7: Lab ₹1,000 -> ₹200 platform -> ₹800 provider');
const t7 = calculateCommission('lab-test', 1000);
assert(t7.category === 'LAB_TEST', 'Category resolved to LAB_TEST');
assert(t7.platformCommission === 200, 'Platform commission (20%) is ₹200');
assert(t7.providerAmount === 800, 'Provider amount is ₹800');
assert(t7.commissionType === 'PERCENTAGE', 'Commission type is PERCENTAGE');

// 8. Lab ₹500 -> ₹100 platform -> ₹400 provider
console.log('\nTest 8: Lab ₹500 -> ₹100 platform -> ₹400 provider');
const t8 = calculateCommission('lab-tests', 500);
assert(t8.category === 'LAB_TEST', 'Category resolved to LAB_TEST');
assert(t8.platformCommission === 100, 'Platform commission (20%) is ₹100');
assert(t8.providerAmount === 400, 'Provider amount is ₹400');

// 9. Cash Physiotherapy -> ₹50 platform payable
console.log('\nTest 9: Cash Physiotherapy -> ₹50 platform payable');
const t9 = calculateCommission('physiotherapy', 450);
const cashCollectedPhysio = 450;
const platformPayablePhysio = t9.platformCommission;
assert(platformPayablePhysio === 50, 'Cash Physiotherapy platform payable is ₹50');
assert(cashCollectedPhysio - platformPayablePhysio === 400, 'Provider retains ₹400 net cash');

// 10. Cash Occupational Therapy -> ₹50 platform payable
console.log('\nTest 10: Cash Occupational Therapy -> ₹50 platform payable');
const t10 = calculateCommission('occupational-therapy', 450);
const cashCollectedOT = 450;
const platformPayableOT = t10.platformCommission;
assert(platformPayableOT === 50, 'Cash OT platform payable is ₹50');
assert(cashCollectedOT - platformPayableOT === 400, 'Provider retains ₹400 net cash');

// 11. Cash Elder Care -> 20% platform payable (₹200 on ₹1,000)
console.log('\nTest 11: Cash Elder Care -> 20% platform payable (₹200 on ₹1,000)');
const t11 = calculateCommission('elder-care', 1000);
const cashCollectedAdult = 1000;
const platformPayableAdult = t11.platformCommission;
assert(platformPayableAdult === 200, 'Cash Elder Care platform payable is ₹200');
assert(cashCollectedAdult - platformPayableAdult === 800, 'Provider retains ₹800 net cash');

// 12. Cash Lab -> 20% platform payable (₹200 on ₹1,000)
console.log('\nTest 12: Cash Lab -> 20% platform payable (₹200 on ₹1,000)');
const t12 = calculateCommission('lab-test', 1000);
const cashCollectedLab = 1000;
const platformPayableLab = t12.platformCommission;
assert(platformPayableLab === 200, 'Cash Lab platform payable is ₹200');
assert(cashCollectedLab - platformPayableLab === 800, 'Provider retains ₹800 net cash');

// Safety checks:
console.log('\nSafety Check: Universal 20% NOT applied to Physiotherapy / OT');
const physioSafety = calculateCommission('physiotherapy', 450);
assert(physioSafety.platformCommission !== 90, 'Physiotherapy is NOT 20% (₹90)');
assert(physioSafety.platformCommission === 50, 'Physiotherapy is ₹50');

console.log('\nSafety Check: ₹50 fixed NOT applied to Elder Care / Lab');
const adultSafety = calculateCommission('elder-care', 1000);
assert(adultSafety.platformCommission !== 50, 'Elder Care is NOT ₹50');
assert(adultSafety.platformCommission === 200, 'Elder Care is 20% (₹200)');

console.log('\n===============================================================');
console.log(` RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED`);
console.log('===============================================================\n');

if (testsFailed > 0) {
  process.exit(1);
}

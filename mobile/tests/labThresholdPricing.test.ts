import { calculateMobileLabPricing } from '../src/utils/labPricing';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

console.log('\n=== MOBILE (ANDROID & iOS) LAB VISITING-CHARGE ₹350 BOUNDARY TESTS ===');

// 1. Subtotal below ₹350 -> Charged
const below = calculateMobileLabPricing(300, 50, 350);
assertEqual(below.isFreeVisit, false, 'Subtotal < 350 should not be free');
assertEqual(below.visitingCharge, 50, 'Subtotal < 350 visiting charge');
assertEqual(below.total, 350, 'Subtotal < 350 total');
assertEqual(below.amountNeededForFree, 51, 'Amount needed for free from 300');
console.log('  ✓ PASS: Subtotal ₹300 <= ₹350 charges ₹50 visiting fee (total ₹350)');

// 2. Exact ₹350 boundary -> MUST STILL BE CHARGED (<= ₹350)
const exact350 = calculateMobileLabPricing(350, 50, 350);
assertEqual(exact350.isFreeVisit, false, 'Exact ₹350 must NOT receive free visiting charge');
assertEqual(exact350.visitingCharge, 50, 'Exact ₹350 visiting charge');
assertEqual(exact350.total, 400, 'Exact ₹350 total with visiting fee');
assertEqual(exact350.amountNeededForFree, 1, 'Amount needed from ₹350 is ₹1');
console.log('  ✓ PASS: Exact ₹350 boundary charges ₹50 visiting fee (total ₹400, add ₹1 more for FREE)');

// 3. Exact ₹351 boundary -> MUST BE FREE (> ₹350)
const exact351 = calculateMobileLabPricing(351, 50, 350);
assertEqual(exact351.isFreeVisit, true, 'Subtotal ₹351 (> ₹350) must receive FREE visiting charge');
assertEqual(exact351.visitingCharge, 0, 'Subtotal ₹351 visiting charge');
assertEqual(exact351.total, 351, 'Subtotal ₹351 total');
assertEqual(exact351.amountNeededForFree, 0, 'Subtotal ₹351 amount needed');
console.log('  ✓ PASS: ₹351 (> ₹350) waives visiting fee (total ₹351, FREE)');

// 4. Custom lab fee (₹30 default global fee) at ₹350 vs ₹351
const defaultFee350 = calculateMobileLabPricing(350, 30, 350);
const defaultFee351 = calculateMobileLabPricing(351, 30, 350);
assertEqual(defaultFee350.visitingCharge, 30, 'Global fee at ₹350');
assertEqual(defaultFee351.visitingCharge, 0, 'Global fee at ₹351');
console.log('  ✓ PASS: Global ₹30 fee at ₹350 (charged) vs ₹351 (FREE) verified');

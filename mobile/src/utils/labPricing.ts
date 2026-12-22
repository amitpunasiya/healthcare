export interface MobileLabPricingResult {
  subtotal: number;
  visitingCharge: number;
  isFreeVisit: boolean;
  threshold: number;
  total: number;
  amountNeededForFree: number;
}

/**
 * Authoritative Vitlojas Lab Visiting-Charge Rule (shared across Web, Android, and iOS):
 * - Subtotal <= threshold (default ₹350) -> visiting charge applies.
 * - Subtotal > threshold (strictly above ₹350) -> visiting charge is FREE (₹0).
 */
export function calculateMobileLabPricing(
  subtotalInput: number,
  labFeeInput: number = 50,
  thresholdInput: number = 350
): MobileLabPricingResult {
  const subtotal = Math.max(0, Number(subtotalInput) || 0);
  const threshold = Number.isFinite(Number(thresholdInput)) && Number(thresholdInput) > 0 ? Number(thresholdInput) : 350;
  const labFee = Number.isFinite(Number(labFeeInput)) ? Math.max(0, Number(labFeeInput)) : 50;
  const isFreeVisit = subtotal > threshold;
  const visitingCharge = isFreeVisit ? 0 : labFee;
  const total = subtotal + visitingCharge;
  const amountNeededForFree = isFreeVisit ? 0 : Math.max(1, threshold + 1 - subtotal);

  return {
    subtotal,
    visitingCharge,
    isFreeVisit,
    threshold,
    total,
    amountNeededForFree,
  };
}

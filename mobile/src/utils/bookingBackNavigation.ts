export type BookingStep = 1 | 2 | 3 | 4;

export const TOTAL_BOOKING_STEPS = 4;

export type BookingBackAction =
  | { type: 'STEP_BACK'; targetStep: BookingStep }
  | { type: 'EXIT_FLOW' };

export function clampBookingStep(rawStep: number): BookingStep {
  if (!Number.isFinite(rawStep) || rawStep <= 1) return 1;
  if (rawStep === 2) return 2;
  if (rawStep === 3) return 3;
  return 4;
}

export function resolveBackStepAction(currentStep: number): BookingBackAction {
  const safe = clampBookingStep(currentStep);
  if (safe > 1) {
    return {
      type: 'STEP_BACK',
      targetStep: clampBookingStep(safe - 1),
    };
  }
  return { type: 'EXIT_FLOW' };
}

/**
 * Only intercept explicit back-removal actions while mid-wizard (step > 1).
 * Forward navigations (e.g. REPLACE -> FindingProvider, NAVIGATE -> MyBookingsTab) must pass through.
 */
export function shouldPreventBeforeRemove(
  actionType: string | undefined,
  currentStep: number,
  allowExit: boolean
): boolean {
  if (allowExit) return false;
  if (currentStep <= 1) return false;
  return actionType === 'GO_BACK' || actionType === 'POP' || actionType === 'POP_TO_TOP';
}

/**
 * Guards against duplicate hardware + navigation events or accidental rapid double-taps.
 */
export function createBackActionCoordinator(cooldownMs = 240) {
  let lastTriggerAt = 0;

  return {
    tryAcquire(now = Date.now()): boolean {
      if (now - lastTriggerAt < cooldownMs) {
        return false;
      }
      lastTriggerAt = now;
      return true;
    },
    reset(): void {
      lastTriggerAt = 0;
    },
  };
}

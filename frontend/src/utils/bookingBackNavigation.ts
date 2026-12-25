export type BookingStep = 1 | 2 | 3 | 4;

export interface BookingStepReadiness {
  hasStep1Selection: boolean;
  hasValidLocation: boolean;
  isLabCategory: boolean;
  hasSelectedLab: boolean;
}

export type WebBackAction =
  | { type: 'POP_HISTORY' }
  | { type: 'STEP_REPLACE'; targetStep: BookingStep }
  | { type: 'FALLBACK_HOME' };

export function clampWebBookingStep(rawStep: number): BookingStep {
  if (!Number.isFinite(rawStep) || rawStep <= 1) return 1;
  if (rawStep === 2) return 2;
  if (rawStep === 3) return 3;
  return 4;
}

export function parseBookingStepFromSearch(search: string): BookingStep {
  const params = new URLSearchParams(search || '');
  const raw = params.get('step');
  if (!raw) return 1;
  const parsed = Number(raw);
  return clampWebBookingStep(parsed);
}

/**
 * Builds the booking route URL preserving all existing query parameters
 * while syncing ?step=2|3|4 (omitting ?step on step 1 for canonical initial URL).
 */
export function buildBookingStepUrl(pathname: string, search: string, targetStep: BookingStep): string {
  const params = new URLSearchParams(search || '');
  if (targetStep <= 1) {
    params.delete('step');
  } else {
    params.set('step', String(targetStep));
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Clamps deep-linked or stale browser-forward steps down to the furthest completed step.
 */
export function canNavigateToBookingStep(
  requestedStep: number,
  readiness: BookingStepReadiness
): BookingStep {
  const target = clampWebBookingStep(requestedStep);
  if (target >= 2 && !readiness.hasStep1Selection) {
    return 1;
  }
  if (target >= 3 && !readiness.hasValidLocation) {
    return 2;
  }
  if (target >= 4 && readiness.isLabCategory && !readiness.hasSelectedLab) {
    return 3;
  }
  return target;
}

export function resolveWebBackAction(
  currentStep: number,
  currentSearch: string,
  historyIdx: number | null | undefined
): WebBackAction {
  const safeStep = clampWebBookingStep(currentStep);
  const canPop = typeof historyIdx === 'number' && historyIdx > 0;

  if (safeStep > 1) {
    const urlStep = parseBookingStepFromSearch(currentSearch);
    if (urlStep === safeStep && canPop) {
      return { type: 'POP_HISTORY' };
    }
    return { type: 'STEP_REPLACE', targetStep: clampWebBookingStep(safeStep - 1) };
  }

  return canPop ? { type: 'POP_HISTORY' } : { type: 'FALLBACK_HOME' };
}

export function createWebBackGuard(cooldownMs = 220) {
  let lastHandledAt = 0;

  return {
    tryAcquire(now = Date.now()): boolean {
      if (now - lastHandledAt < cooldownMs) {
        return false;
      }
      lastHandledAt = now;
      return true;
    },
    reset(): void {
      lastHandledAt = 0;
    },
  };
}

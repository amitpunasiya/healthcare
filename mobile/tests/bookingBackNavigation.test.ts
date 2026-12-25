import {
  clampBookingStep,
  createBackActionCoordinator,
  resolveBackStepAction,
  shouldPreventBeforeRemove,
} from '../src/utils/bookingBackNavigation';

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// 1. Exact 1-step-at-a-time progression backward: 4 -> 3 -> 2 -> 1 -> Exit
assertEqual(resolveBackStepAction(4), { type: 'STEP_BACK', targetStep: 3 }, 'Step 4 Back -> Step 3');
assertEqual(resolveBackStepAction(3), { type: 'STEP_BACK', targetStep: 2 }, 'Step 3 Back -> Step 2');
assertEqual(resolveBackStepAction(2), { type: 'STEP_BACK', targetStep: 1 }, 'Step 2 Back -> Step 1');
assertEqual(resolveBackStepAction(1), { type: 'EXIT_FLOW' }, 'Step 1 Back -> Exit flow');
assertEqual(resolveBackStepAction(0), { type: 'EXIT_FLOW' }, 'Step 0 Back -> Exit flow');

// 2. Step bounds clamping
assertEqual(clampBookingStep(-2), 1, 'Clamp -2 -> 1');
assertEqual(clampBookingStep(1), 1, 'Clamp 1 -> 1');
assertEqual(clampBookingStep(2), 2, 'Clamp 2 -> 2');
assertEqual(clampBookingStep(3), 3, 'Clamp 3 -> 3');
assertEqual(clampBookingStep(4), 4, 'Clamp 4 -> 4');
assertEqual(clampBookingStep(9), 4, 'Clamp 9 -> 4');

// 3. beforeRemove intercepts hardware/stack GO_BACK/POP on steps 2-4, allows step 1 & forward navigations
for (const s of [2, 3, 4]) {
  assertEqual(shouldPreventBeforeRemove('GO_BACK', s, false), true, `GO_BACK prevented on step ${s}`);
  assertEqual(shouldPreventBeforeRemove('POP', s, false), true, `POP prevented on step ${s}`);
  assertEqual(shouldPreventBeforeRemove('POP_TO_TOP', s, false), true, `POP_TO_TOP prevented on step ${s}`);
  assertEqual(shouldPreventBeforeRemove('REPLACE', s, false), false, `REPLACE allowed on step ${s}`);
  assertEqual(shouldPreventBeforeRemove('NAVIGATE', s, false), false, `NAVIGATE allowed on step ${s}`);
  assertEqual(shouldPreventBeforeRemove('GO_BACK', s, true), false, `allowExit permits GO_BACK on step ${s}`);
}
assertEqual(shouldPreventBeforeRemove('GO_BACK', 1, false), false, 'GO_BACK allowed on step 1');

// 4. Duplicate-event / double-back suppression coordinator
const coord = createBackActionCoordinator(240);
assertEqual(coord.tryAcquire(1000), true, 'First back acquire succeeds');
assertEqual(coord.tryAcquire(1050), false, 'Duplicate event within 50ms must be suppressed');
assertEqual(coord.tryAcquire(1200), false, 'Double-tap within 240ms cooldown must be suppressed');
assertEqual(coord.tryAcquire(1250), true, 'Intentional back after cooldown succeeds');
coord.reset();
assertEqual(coord.tryAcquire(1260), true, 'Reset clears cooldown on blur/focus');

console.log('✓ PASS: mobile bookingBackNavigation unit tests (all step-back, beforeRemove & debounce checks)');

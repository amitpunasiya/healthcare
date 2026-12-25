import assert from 'node:assert/strict';
import {
  buildBookingStepUrl,
  canNavigateToBookingStep,
  createWebBackGuard,
  parseBookingStepFromSearch,
  resolveWebBackAction,
} from '../src/utils/bookingBackNavigation';

// 1. Parse ?step= query parameter safely
assert.strictEqual(parseBookingStepFromSearch(''), 1);
assert.strictEqual(parseBookingStepFromSearch('?mode=HOME_VISIT'), 1);
assert.strictEqual(parseBookingStepFromSearch('?mode=HOME_VISIT&step=2'), 2);
assert.strictEqual(parseBookingStepFromSearch('?step=3&category=physiotherapy'), 3);
assert.strictEqual(parseBookingStepFromSearch('?step=4'), 4);
assert.strictEqual(parseBookingStepFromSearch('?step=99'), 4);
assert.strictEqual(parseBookingStepFromSearch('?step=invalid'), 1);

// 2. Preserve existing query parameters across step URLs & omit step=1
assert.strictEqual(buildBookingStepUrl('/book', '?mode=HOME_VISIT', 2), '/book?mode=HOME_VISIT&step=2');
assert.strictEqual(buildBookingStepUrl('/book', '?mode=HOME_VISIT&step=2', 3), '/book?mode=HOME_VISIT&step=3');
assert.strictEqual(buildBookingStepUrl('/book', '?mode=HOME_VISIT&step=3', 4), '/book?mode=HOME_VISIT&step=4');
assert.strictEqual(buildBookingStepUrl('/book', '?mode=HOME_VISIT&step=4', 1), '/book?mode=HOME_VISIT');
assert.strictEqual(buildBookingStepUrl('/book/svc-123', '', 2), '/book/svc-123?step=2');
assert.strictEqual(buildBookingStepUrl('/book/svc-123', '?step=2', 1), '/book/svc-123');

// 3. Readiness guard prevents jumping onto incomplete direct-linked steps
assert.strictEqual(
  canNavigateToBookingStep(4, {
    hasStep1Selection: false,
    hasValidLocation: false,
    isLabCategory: false,
    hasSelectedLab: true,
  }),
  1
);
assert.strictEqual(
  canNavigateToBookingStep(4, {
    hasStep1Selection: true,
    hasValidLocation: false,
    isLabCategory: false,
    hasSelectedLab: true,
  }),
  2
);
assert.strictEqual(
  canNavigateToBookingStep(4, {
    hasStep1Selection: true,
    hasValidLocation: true,
    isLabCategory: true,
    hasSelectedLab: false,
  }),
  3
);
assert.strictEqual(
  canNavigateToBookingStep(4, {
    hasStep1Selection: true,
    hasValidLocation: true,
    isLabCategory: true,
    hasSelectedLab: true,
  }),
  4
);

// 4. Simulated browser history traversal: Home (idx 0) -> Step 1 -> Step 2 -> Step 3 -> Step 4
interface HistoryEntry {
  url: string;
  idx: number;
}
const historyStack: HistoryEntry[] = [
  { url: '/', idx: 0 },
  { url: '/book?mode=HOME_VISIT', idx: 1 },
  { url: '/book?mode=HOME_VISIT&step=2', idx: 2 },
  { url: '/book?mode=HOME_VISIT&step=3', idx: 3 },
  { url: '/book?mode=HOME_VISIT&step=4', idx: 4 },
];
let cursor = 4;
const popOnce = () => {
  const cur = historyStack[cursor];
  const search = cur.url.includes('?') ? cur.url.slice(cur.url.indexOf('?')) : '';
  const uiStep = parseBookingStepFromSearch(search);
  const act = resolveWebBackAction(uiStep, search, cur.idx);
  assert.strictEqual(act.type, 'POP_HISTORY');
  cursor -= 1;
  return historyStack[cursor];
};

assert.strictEqual(popOnce().url, '/book?mode=HOME_VISIT&step=3', 'Step 4 Back -> Step 3');
assert.strictEqual(popOnce().url, '/book?mode=HOME_VISIT&step=2', 'Step 3 Back -> Step 2');
assert.strictEqual(popOnce().url, '/book?mode=HOME_VISIT', 'Step 2 Back -> Step 1');
assert.strictEqual(popOnce().url, '/', 'Step 1 Back -> Previous screen (Home)');

// 5. Direct-entry fallback when user lands directly on /book in a new tab (idx === 0)
assert.deepStrictEqual(resolveWebBackAction(1, '?mode=HOME_VISIT', 0), { type: 'FALLBACK_HOME' });
assert.deepStrictEqual(resolveWebBackAction(3, '?mode=HOME_VISIT', 0), { type: 'STEP_REPLACE', targetStep: 2 });

// 6. Double-back click guard
const guard = createWebBackGuard(220);
assert.strictEqual(guard.tryAcquire(5000), true);
assert.strictEqual(guard.tryAcquire(5100), false);
assert.strictEqual(guard.tryAcquire(5250), true);

console.log('✓ PASS: web bookingBackNavigation unit tests (history stack, step clamping, double-back guard)');

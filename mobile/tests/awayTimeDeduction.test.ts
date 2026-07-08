import { subtractAwayTimeFromElapsed } from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('before target: away time is subtracted normally, floored at 0', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(300, 60, 1500), 240);
  assert.strictEqual(subtractAwayTimeFromElapsed(30, 60, 1500), 0);
});

test('away period entirely within overtime: no deduction at all -- the goal was already secured', () => {
  // 10 minutes into overtime (target 1500, elapsed 2100), away for the last
  // 9m52s of it. Was already at 1508s (past target) when the away period
  // started, so none of it is genuine pre-target distraction -- overtime
  // credit should be untouched, not nearly wiped out down to +8s.
  assert.strictEqual(subtractAwayTimeFromElapsed(2100, 592, 1500), 2100);
  assert.strictEqual(subtractAwayTimeFromElapsed(1530, 10, 1500), 1530);
});

test('away period spans the target boundary: pre-target portion still deducted, floored at target', () => {
  // Away started 60s before target (elapsed 1440) and ran 180s, ending 120s
  // into overtime (elapsed 1620). Some of the away time was genuine
  // pre-target distraction, so the old floor-at-target behavior still
  // applies rather than preserving the full overtime.
  assert.strictEqual(subtractAwayTimeFromElapsed(1620, 180, 1500), 1500);
});

test('untargeted rep (target 0): floors at 0, never at target', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(500, 600, 0), 0);
});

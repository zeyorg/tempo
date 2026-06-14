import { shouldShowSubSixtyWarning } from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('shows warning on first tap when elapsed < 60 in non-Recovery mode', () => {
  assert.strictEqual(shouldShowSubSixtyWarning(45, false, false), true);
  assert.strictEqual(shouldShowSubSixtyWarning(0, false, false), true);
  assert.strictEqual(shouldShowSubSixtyWarning(59, false, false), true);
});

test('does not show warning when elapsed >= 60', () => {
  assert.strictEqual(shouldShowSubSixtyWarning(60, false, false), false);
  assert.strictEqual(shouldShowSubSixtyWarning(90, false, false), false);
  assert.strictEqual(shouldShowSubSixtyWarning(3600, false, false), false);
});

test('does not show warning on second tap (warning already shown)', () => {
  assert.strictEqual(shouldShowSubSixtyWarning(45, false, true), false);
});

test('does not show warning in Recovery mode', () => {
  assert.strictEqual(shouldShowSubSixtyWarning(30, true, false), false);
  assert.strictEqual(shouldShowSubSixtyWarning(0, true, false), false);
});

test('Recovery mode with warning already shown also returns false', () => {
  assert.strictEqual(shouldShowSubSixtyWarning(30, true, true), false);
});

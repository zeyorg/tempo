import { subtractAwayTimeFromElapsed } from '../src/shared/lib/sessionHelpers';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('before target: away time is subtracted normally, floored at 0', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(300, 60, 1500), 240);
  assert.strictEqual(subtractAwayTimeFromElapsed(30, 60, 1500), 0);
});

test('past target: subtracting away time never drops elapsed below target', () => {
  // 30s into overtime (target 1500), logging a 60s away period should not
  // "reset" the rep back to still counting down -- it floors at target.
  assert.strictEqual(subtractAwayTimeFromElapsed(1530, 60, 1500), 1500);
  // Away time shorter than the overtime portion doesn't need the floor at
  // all -- it should still subtract normally.
  assert.strictEqual(subtractAwayTimeFromElapsed(1530, 10, 1500), 1520);
});

test('past target: away time shorter than the overtime portion reduces overtime credit normally', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(1600, 30, 1500), 1570);
});

test('untargeted rep (target 0): floors at 0, never at target', () => {
  assert.strictEqual(subtractAwayTimeFromElapsed(500, 600, 0), 0);
});

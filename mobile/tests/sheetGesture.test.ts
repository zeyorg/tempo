import {
  DEFAULT_DISMISS_DISTANCE,
  DEFAULT_DISMISS_VELOCITY,
  UPWARD_RUBBER_BAND,
  resolveSheetDragOffset,
  shouldDismissSheet,
} from '../src/shared/lib/sheetGesture';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('resolveSheetDragOffset follows the finger 1:1 when dragging down', () => {
  assert.strictEqual(resolveSheetDragOffset(0), 0);
  assert.strictEqual(resolveSheetDragOffset(80), 80);
  assert.strictEqual(resolveSheetDragOffset(240), 240);
});

test('resolveSheetDragOffset rubber-bands when dragging up past the open position', () => {
  assert.strictEqual(resolveSheetDragOffset(-100), -100 * UPWARD_RUBBER_BAND);
  // Upward travel is heavily damped, so a big pull barely moves the sheet.
  assert.ok(Math.abs(resolveSheetDragOffset(-200)) < 200);
});

test('shouldDismissSheet dismisses when dragged past the distance threshold', () => {
  assert.strictEqual(shouldDismissSheet(DEFAULT_DISMISS_DISTANCE + 1, 0), true);
  assert.strictEqual(shouldDismissSheet(DEFAULT_DISMISS_DISTANCE, 0), false);
  assert.strictEqual(shouldDismissSheet(20, 0), false);
});

test('shouldDismissSheet dismisses on a fast downward flick even if barely dragged', () => {
  assert.strictEqual(shouldDismissSheet(10, DEFAULT_DISMISS_VELOCITY + 1), true);
  assert.strictEqual(shouldDismissSheet(10, DEFAULT_DISMISS_VELOCITY), false);
});

test('shouldDismissSheet ignores upward drags and upward flicks', () => {
  assert.strictEqual(shouldDismissSheet(-150, -2000), false);
});

test('shouldDismissSheet honors custom thresholds', () => {
  assert.strictEqual(shouldDismissSheet(60, 0, 50, 9999), true);
  assert.strictEqual(shouldDismissSheet(60, 0, 200, 9999), false);
});

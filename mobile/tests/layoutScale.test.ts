import { DESIGN_WIDTH, MAX_LAYOUT_SCALE, MIN_LAYOUT_SCALE, getLayoutScale, scaled } from '../src/shared/lib/layoutScale';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('layout scale is 1 at the Max design width and above', () => {
  assert.strictEqual(getLayoutScale(DESIGN_WIDTH), 1);
  assert.strictEqual(getLayoutScale(430), MAX_LAYOUT_SCALE);
  assert.strictEqual(getLayoutScale(500), MAX_LAYOUT_SCALE);
});

test('layout scale shrinks proportionally on narrower phones', () => {
  assert.strictEqual(getLayoutScale(375), 375 / 430);
  assert.strictEqual(getLayoutScale(393), 393 / 430);
});

test('layout scale floors at the minimum for very narrow widths', () => {
  assert.strictEqual(getLayoutScale(320), MIN_LAYOUT_SCALE);
  assert.strictEqual(getLayoutScale(280), MIN_LAYOUT_SCALE);
});

test('layout scale falls back to 1 for missing/invalid widths', () => {
  assert.strictEqual(getLayoutScale(0), MAX_LAYOUT_SCALE);
  assert.strictEqual(getLayoutScale(-375), MAX_LAYOUT_SCALE);
});

test('scaled() rounds design metrics to the device scale', () => {
  const regular = getLayoutScale(375);
  assert.strictEqual(scaled(300, regular), 262);
  assert.strictEqual(scaled(236, regular), 206);
  assert.strictEqual(scaled(24, regular), 21);
  assert.strictEqual(scaled(300, getLayoutScale(430)), 300);
});

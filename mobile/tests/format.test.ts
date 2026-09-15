import { formatDuration } from '../src/shared/lib/format';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('formatDuration: whole-second values are unaffected', () => {
  assert.strictEqual(formatDuration(0), '0s');
  assert.strictEqual(formatDuration(45), '45s');
  assert.strictEqual(formatDuration(60), '1m');
  assert.strictEqual(formatDuration(90), '1m 30s');
  assert.strictEqual(formatDuration(3600), '1h');
  assert.strictEqual(formatDuration(3660), '1h 1m');
});

test('formatDuration: clamps negative input to 0s', () => {
  assert.strictEqual(formatDuration(-5), '0s');
});

// F-135: a fractional remainder that rounds up to 60 must carry into the next
// unit instead of rendering an impossible "60s"/"Xm 60s".
test('formatDuration: a sub-minute fractional value rounding up to 60s carries into 1m', () => {
  assert.strictEqual(formatDuration(59.5), '1m');
});

test('formatDuration: a fractional remainder rounding up to 60s carries into the next minute', () => {
  assert.strictEqual(formatDuration(119.5), '2m');
  assert.strictEqual(formatDuration(179.5), '3m');
});

test('formatDuration: a fractional remainder rounding up to 60m carries into the next hour', () => {
  assert.strictEqual(formatDuration(3599.5), '1h');
});

test('formatDuration: a fractional remainder that rounds down does not carry', () => {
  assert.strictEqual(formatDuration(59.4), '59s');
  assert.strictEqual(formatDuration(119.4), '1m 59s');
});

import { formatClock } from '../src/shared/lib/dateTime';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('formatClock: under an hour stays MM:SS', () => {
  assert.strictEqual(formatClock(0), '00:00');
  assert.strictEqual(formatClock(59), '00:59');
  assert.strictEqual(formatClock(9 * 60 + 23), '09:23');
  assert.strictEqual(formatClock(59 * 60 + 59), '59:59');
});

test('formatClock: an hour or more switches to H:MM:SS', () => {
  assert.strictEqual(formatClock(60 * 60), '1:00:00');
  assert.strictEqual(formatClock(60 * 60 + 90), '1:01:30');
  assert.strictEqual(formatClock(2 * 3600 + 5 * 60 + 9), '2:05:09');
  assert.strictEqual(formatClock(12 * 3600 + 34 * 60 + 56), '12:34:56');
});

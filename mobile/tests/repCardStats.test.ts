import { getRepCardTargetStats } from '../src/shared/lib/repCardStats';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// F-116: a session with no real target must show no target and no fabricated
// hit rate -- not fall back to its own actual duration, which mathematically
// guarantees a fake 100% "Hit" and disagrees with the same session's detail
// modal ("No target").

test('getRepCardTargetStats: a session with no real target reports null target and null efficiency', () => {
  const stats = getRepCardTargetStats(undefined, 27);
  assert.strictEqual(stats.target, null);
  assert.strictEqual(stats.efficiency, null);
});

test('getRepCardTargetStats: a session with targetDurationMinutes 0 is treated the same as no target', () => {
  const stats = getRepCardTargetStats(0, 10);
  assert.strictEqual(stats.target, null);
  assert.strictEqual(stats.efficiency, null);
});

test('getRepCardTargetStats: a real target computes a real efficiency percentage', () => {
  assert.deepStrictEqual(getRepCardTargetStats(25, 20), { target: 25, efficiency: 80 });
  assert.deepStrictEqual(getRepCardTargetStats(25, 25), { target: 25, efficiency: 100 });
});

test('getRepCardTargetStats: efficiency is capped at 100% for an over-target rep', () => {
  assert.deepStrictEqual(getRepCardTargetStats(20, 35), { target: 20, efficiency: 100 });
});

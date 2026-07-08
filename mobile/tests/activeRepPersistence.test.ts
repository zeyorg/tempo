import { isSessionTooStaleToResume, recomputeResumedElapsedSeconds, STALE_REP_MAX_AGE_MS } from '../src/shared/lib/activeRepPersistence';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('recompute: running rep -- banked time plus wall-clock since the segment started', () => {
  const now = 1_000_000;
  // Rep ran for 5 minutes (banked), then a new running segment started 90s before "now".
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 5 * 60 * 1000, runStartMs: now - 90_000, now }),
    5 * 60 + 90,
  );
});

test('recompute: paused/urge rep (runStartMs null) -- exactly the banked time, no wall-clock added', () => {
  const now = 2_000_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 12 * 60 * 1000, runStartMs: null, now }),
    12 * 60,
  );
});

test('recompute: Recovery reset (untargeted) resumes the same way as a targeted rep -- pure wall-clock math has no target dependency', () => {
  const now = 500_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 20_000, runStartMs: now - 40_000, now }),
    60,
  );
});

test('recompute: clock skew (runStartMs briefly after now) never goes negative', () => {
  const now = 100_000;
  assert.strictEqual(
    recomputeResumedElapsedSeconds({ accumulatedMs: 3_000, runStartMs: now + 5_000, now }),
    3,
  );
});

test('staleness: fresh rep is never stale', () => {
  const now = 1_700_000_000_000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - 60_000, now }), false);
});

test('staleness: exactly at the cutoff is not yet stale, just past it is', () => {
  const now = 1_700_000_000_000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - STALE_REP_MAX_AGE_MS, now }), false);
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - STALE_REP_MAX_AGE_MS - 1, now }), true);
});

test('staleness: a custom cutoff overrides the default', () => {
  const now = 1_700_000_000_000;
  const oneHourMs = 60 * 60 * 1000;
  assert.strictEqual(isSessionTooStaleToResume({ sessionStartTime: now - 2 * oneHourMs, now, maxAgeMs: oneHourMs }), true);
});

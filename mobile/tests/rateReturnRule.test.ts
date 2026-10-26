import { deriveLiveRepOutcome } from '../src/shared/lib/activeRepLifecycle';
import { getRepStatus, hasMeaningfulReturn, hasRateReturn, refusedCleanFallback } from '../src/shared/lib/trainingMetrics';
import type { PauseBlock, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const START = 1_700_000_000_000;

// An urge `pausedAt` seconds into the rep, returned at `returnedAt` seconds when a return was recorded.
function urge(pausedAt: number, returnedAt?: number): PauseBlock {
  return {
    type: 'urge',
    startTime: START + pausedAt * 1000,
    durationSeconds: 30,
    pausedAtElapsedSeconds: pausedAt,
    ...(returnedAt === undefined ? {} : { returnedToFocusAtElapsedSeconds: returnedAt }),
  } as PauseBlock;
}

// A rep on a 25-minute plan that ran `durationSeconds` of wall clock.
function rep(pauses: PauseBlock[], durationSeconds: number, extra: Partial<SessionData> = {}): SessionData {
  return {
    startTime: START,
    endTime: START + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: 25,
    pauses,
    ...extra,
  } as SessionData;
}

// The span from the urge to the end (380s) clears the 300s minimum for a 25-minute plan.
const unrecorded = () => rep([urge(120)], 500);

test('R2-Q57: a finished rep whose urge has no recorded return defaults to Escaped', () => {
  assert.strictEqual(hasRateReturn(unrecorded()), false);
  assert.strictEqual(deriveLiveRepOutcome(unrecorded(), hasRateReturn), 'failed');
});

test('R2-Q57: reaching the full target does not count an unrecorded urge as a return', () => {
  const session = rep([urge(120)], 1500);
  assert.strictEqual(hasRateReturn(session), false);
  assert.strictEqual(deriveLiveRepOutcome(session, hasRateReturn), 'failed');
});

test('R2-Q57: a recorded return still counts, with or without reaching the target', () => {
  assert.strictEqual(hasRateReturn(rep([urge(120, 150)], 500)), true);
  assert.strictEqual(hasRateReturn(rep([urge(1400, 1420)], 1500)), true);
});

test('R2-Q57: a recovered rep keeps the wall-clock fallback', () => {
  assert.strictEqual(hasRateReturn(rep([urge(120)], 500, { recoveredFromStaleRep: true })), true);
});

test('R2-Q57: legacy sessions without a stored outcome keep the wall-clock fallback', () => {
  assert.strictEqual(hasRateReturn(unrecorded(), true), true);
  assert.strictEqual(getRepStatus(unrecorded()), 'returned');
  assert.strictEqual(refusedCleanFallback(undefined, unrecorded(), true), 'returned');
});

test('R2-Q57: analytics keep the existing rule for stored reps', () => {
  assert.strictEqual(hasMeaningfulReturn(unrecorded()), true);
});

test('R2-Q57: a refused Clean defaults to Escaped without a recorded return; a stored outcome is kept', () => {
  assert.strictEqual(refusedCleanFallback(undefined, unrecorded()), 'failed');
  assert.strictEqual(refusedCleanFallback('returned', unrecorded()), 'returned');
});

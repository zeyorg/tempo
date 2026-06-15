import { getLifetimeTotals } from '../src/shared/lib/trainingMetrics';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const DAY_MS = 24 * 60 * 60 * 1000;

let seq = 0;
// Anchored at local midday so each `daysAgo` lands cleanly on its own calendar day.
function repDaysAgo(daysAgo: number, durationSeconds = 15 * 60, overrides: Partial<SessionData> = {}): SessionData {
  seq += 1;
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  const start = noon.getTime() - daysAgo * DAY_MS;
  return {
    id: `lt-${seq}`,
    type: 'Problem Solving',
    mode: 'Light',
    depth: 'Shallow',
    startTime: start,
    endTime: start + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: 15,
    goal: 'lifetime test rep',
    pauses: [],
    ...overrides,
  };
}

test('getLifetimeTotals is all zeros for an empty account', () => {
  assert.deepStrictEqual(getLifetimeTotals([]), { totalReps: 0, totalFocusSeconds: 0, longestStreak: 0 });
});

test('getLifetimeTotals counts countable reps and sums focus time', () => {
  const totals = getLifetimeTotals([
    repDaysAgo(0, 20 * 60),
    repDaysAgo(1, 10 * 60),
    repDaysAgo(1, 30, { id: 'sub-minute' }), // sub-60s rep does not count
  ]);
  assert.strictEqual(totals.totalReps, 2);
  assert.strictEqual(totals.totalFocusSeconds, 20 * 60 + 10 * 60);
});

test('getLifetimeTotals reports the longest consecutive-day run', () => {
  // Active on days 0,1,2 (run of 3), gap, then day 6 — longest streak is 3.
  const totals = getLifetimeTotals([
    repDaysAgo(0),
    repDaysAgo(1),
    repDaysAgo(2),
    repDaysAgo(6),
  ]);
  assert.strictEqual(totals.longestStreak, 3);
});

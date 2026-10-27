import { getProgressTrend } from '../src/shared/lib/progressTrend';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.now();

let seq = 0;

// Places a session on day 3 of the target week (weeksAgo=0 is the most recent
// 7-day window, matching getProgressTrend's own windowIndex math), comfortably
// inside that window regardless of what hour "now" happens to be.
function weekStart(weeksAgo: number): number {
  return NOW - weeksAgo * WEEK_MS - 3 * DAY_MS;
}

function urgeRep(weeksAgo: number, firstUrgeMinute: number): SessionData {
  seq += 1;
  const startTime = weekStart(weeksAgo);
  return {
    id: `pt-urge-${seq}`,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 20 * 60 * 1000,
    durationSeconds: 20 * 60,
    targetDurationMinutes: 20,
    goal: 'progress trend urge rep',
    pauses: [{
      type: 'urge',
      startTime: startTime + firstUrgeMinute * 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: firstUrgeMinute * 60,
      returnedToFocusAtElapsedSeconds: firstUrgeMinute * 60 + 400,
    }],
  };
}

function plainRep(weeksAgo: number, durationMinutes: number): SessionData {
  seq += 1;
  const startTime = weekStart(weeksAgo);
  return {
    id: `pt-plain-${seq}`,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + durationMinutes * 60 * 1000,
    durationSeconds: durationMinutes * 60,
    targetDurationMinutes: durationMinutes,
    goal: 'progress trend plain rep',
    pauses: [],
  };
}

function metric(sessions: SessionData[], key: 'fuse' | 'returnRate' | 'minutes') {
  return getProgressTrend(sessions).metrics.find(m => m.key === key) ?? null;
}

// F-104 (a): a genuinely noisy single week must not flip the reported
// direction on its own -- the smoothed 3-week signal must win when it
// disagrees with a naive newest-vs-previous-week comparison.
test('a noisy single-week dip does not flip the fuse trend direction away from the smoothed 3-week signal', () => {
  const sessions = [
    urgeRep(0, 2), // most recent week: a one-off early urge (the "noise")
    urgeRep(1, 10),
    urgeRep(2, 10),
    // Prior 3-week baseline, all lower than the recent group's average.
    urgeRep(3, 5),
    urgeRep(4, 5),
    urgeRep(5, 5),
  ];
  const fuse = metric(sessions, 'fuse');
  assert.ok(fuse, 'expected a fuse metric');
  // Naive newest(2) vs previous(10) would report 'down' -- the smoothed
  // 3-week average (10, 10, 2 => ~7.3) against the prior 3-week average (5)
  // is still higher, so the real signal is 'up'.
  assert.strictEqual(fuse!.confident, true);
  assert.strictEqual(fuse!.direction, 'up');
});

// F-104 (b): fewer than 3 qualifying recent weeks must report the existing
// neutral "not enough data yet" copy, not a confident directional claim.
test('fewer than 3 qualifying weeks reports the early-progress state, not a direction', () => {
  const sessions = [urgeRep(0, 5)]; // only the current week has any data at all
  const fuse = metric(sessions, 'fuse');
  assert.ok(fuse, 'expected a fuse metric (it does have SOME series data)');
  assert.strictEqual(fuse!.confident, false);
  assert.strictEqual(fuse!.direction, null);
  assert.strictEqual(fuse!.caption, 'Your fuse trend shows up after a few reps with urges.');
});

test('the return-rate trend also requires each of the 3 recent weeks to individually qualify', () => {
  // Two of the three recent weeks have zero handled urges -- summed across all
  // three it would clear the old ">= 3 total" bar (3 attempts, 3 returns), but
  // per-week it must not report a confident direction.
  const sessions = [
    urgeRep(0, 5), // 1 attempt this week
    // weeksAgo 1 and 2: no urges at all
    urgeRep(3, 5), urgeRep(3, 5),
    urgeRep(4, 5),
  ];
  const returnRate = metric(sessions, 'returnRate');
  assert.ok(returnRate, 'expected a returnRate metric');
  assert.strictEqual(returnRate!.confident, false);
  assert.strictEqual(returnRate!.direction, null);
});

// F-104 (c): Focus Time previously hardcoded confident: true with no gate at
// all. It must now also require every one of the recent 3 weeks to have some
// tracked time before reporting a direction.
test('focus time does not report a confident direction when one of the recent 3 weeks has zero minutes', () => {
  const sessions = [
    plainRep(0, 15),
    plainRep(1, 15),
    // weeksAgo 2 (still inside the "recent 3" window) has no session at all.
    plainRep(3, 15), plainRep(4, 15), plainRep(5, 15),
  ];
  const minutes = metric(sessions, 'minutes');
  assert.ok(minutes, 'expected a minutes metric');
  assert.strictEqual(minutes!.confident, false);
  assert.strictEqual(minutes!.direction, null);
});

test('focus time reports a confident smoothed direction when all recent and prior weeks have data', () => {
  const sessions = [
    plainRep(0, 20), plainRep(1, 20), plainRep(2, 20), // recent 3 weeks: avg 20
    plainRep(3, 10), plainRep(4, 10), plainRep(5, 10), // prior 3 weeks: avg 10
  ];
  const minutes = metric(sessions, 'minutes');
  assert.ok(minutes, 'expected a minutes metric');
  assert.strictEqual(minutes!.confident, true);
  assert.strictEqual(minutes!.direction, 'up');
  assert.strictEqual(minutes!.current, 20);
  assert.strictEqual(minutes!.previous, 10);
});

test('return-rate trend: a rep saved Escaped is not a return even when its urge has a wall-clock comeback (R2-Q57)', () => {
  const startTime = NOW - 60 * 60 * 1000;
  const escaped: SessionData = {
    id: 'pt-escaped-urge',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 25 * 60 * 1000,
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
    goal: 'progress trend escaped urge',
    outcome: 'failed',
    pauses: [{ type: 'urge', startTime: startTime + 10 * 60 * 1000, durationSeconds: 30, pausedAtElapsedSeconds: 600 }],
  };
  const returnRate = metric([escaped], 'returnRate');
  assert.ok(returnRate, 'expected a returnRate metric');
  assert.strictEqual(returnRate!.series[returnRate!.series.length - 1], 0);
});

function emergencyUrgeRep(weeksAgo: number, durationSeconds: number, route: 'Phone' | 'Email'): SessionData {
  seq += 1;
  const startTime = weekStart(weeksAgo);
  return {
    id: `pt-emergency-${seq}`,
    type: 'Focus',
    mode: 'Light',
    depth: 'Shallow',
    startTime,
    endTime: startTime + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: 0,
    goal: 'Emergency urge surf',
    outcome: 'completed',
    isEmergencyUrge: true,
    actualEscapeRoute: route,
    pauses: [{
      type: 'urge',
      startTime,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 0,
      returnedToFocusAtElapsedSeconds: 30,
    }],
  };
}

test('emergency urge surfs do not add focus return attempts in the progress trend', () => {
  const ordinary = [
    { ...urgeRep(0, 5), outcome: 'failed' as const },
    { ...urgeRep(1, 7), outcome: 'returned' as const },
    { ...urgeRep(2, 8), outcome: 'returned' as const },
    { ...urgeRep(3, 6), outcome: 'returned' as const },
    { ...urgeRep(4, 9), outcome: 'failed' as const },
    { ...urgeRep(5, 10), outcome: 'returned' as const },
  ];
  const baseline = getProgressTrend(ordinary);
  const withEmergencySurfs = getProgressTrend([
    ...ordinary,
    emergencyUrgeRep(0, 30, 'Phone'),
    emergencyUrgeRep(4, 90, 'Email'),
  ]);
  const baselineReturns = baseline.metrics.find(m => m.key === 'returnRate');

  assert.ok(baseline.hasData, 'ordinary focus reps produce trend data');
  assert.ok(baselineReturns, 'ordinary urge reps produce a return-rate trend');
  assert.strictEqual(baselineReturns!.series[baselineReturns!.series.length - 1], 0);
  assert.strictEqual(baselineReturns!.series[baselineReturns!.series.length - 2], 1);
  assert.deepStrictEqual(withEmergencySurfs, baseline);
});

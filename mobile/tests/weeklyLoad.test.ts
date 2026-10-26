import { getWeeklyLoadTrend } from '../src/shared/lib/analytics';
import { calculateDailyLoad, calculateWeeklyLoadScore, isCountableLoadSession } from '../src/shared/lib/load';
import { buildFocusTankBreakdownForDay, getFocusLoadSessionsForDay } from '../src/shared/lib/focusTankBreakdown';
import { startOfDay, subDays } from 'date-fns';
import { SessionData } from '../src/shared/types';

const DAY_MS = 24 * 60 * 60 * 1000;

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();
  return {
    id: overrides.id || `session-${now}-${Math.random()}`,
    type: overrides.type || 'Focus',
    mode: overrides.mode || 'Moderate',
    depth: overrides.depth || 'Deep',
    startTime: overrides.startTime ?? now,
    endTime: overrides.endTime ?? now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 15,
    goal: overrides.goal || 'Test rep',
    pauses: overrides.pauses || [],
    rating: overrides.rating || { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
    ...overrides,
  };
}

function todayLoad(sessions: SessionData[]): number {
  const trend = getWeeklyLoadTrend(sessions);
  return trend[trend.length - 1].load; // last entry is today
}

test('isCountableLoadSession: a normal rep counts', () => {
  assert.strictEqual(isCountableLoadSession(session()), true);
});

test('isCountableLoadSession: sub-60s reps do not count', () => {
  assert.strictEqual(isCountableLoadSession(session({ durationSeconds: 45 })), false);
});

test('isCountableLoadSession: emergency urges do not count', () => {
  assert.strictEqual(isCountableLoadSession(session({ isEmergencyUrge: true, durationSeconds: 300 })), false);
});

test('isCountableLoadSession: recovery always counts, even when short', () => {
  assert.strictEqual(isCountableLoadSession(session({ mode: 'Recovery', durationSeconds: 30 })), true);
});

test('weekly load: a 15m Moderate deep rep adds its full points today', () => {
  // 15 minutes * Moderate(1.0) factor = 15 points
  assert.strictEqual(Math.round(todayLoad([session({ durationSeconds: 15 * 60 })])), 15);
});

test('weekly load: sub-60s reps and emergency urges do not inflate the bar', () => {
  const sessions = [
    session({ id: 'real', durationSeconds: 15 * 60 }),         // counts: 15
    session({ id: 'short', durationSeconds: 30 }),             // excluded
    session({ id: 'urge', isEmergencyUrge: true, durationSeconds: 300 }), // excluded
  ];
  assert.strictEqual(Math.round(todayLoad(sessions)), 15);
});

test('weekly load: a day of only sub-60s reps reads as zero load', () => {
  assert.strictEqual(todayLoad([session({ durationSeconds: 20 }), session({ durationSeconds: 59 })]), 0);
});

test('weekly load: week offset pages back exactly 7 days', () => {
  const today = startOfDay(new Date()).getTime();
  const previousWeekSession = session({ startTime: today - 7 * DAY_MS + 60 * 60 * 1000, durationSeconds: 15 * 60 });
  const trend = getWeeklyLoadTrend([previousWeekSession], 1);
  assert.strictEqual(Math.round(trend[trend.length - 1].load), 15);
  assert.strictEqual(todayLoad([previousWeekSession]), 0);
});

test('per-day tank: scopes rows and used points to that day only', () => {
  const dayStart = startOfDay(subDays(new Date(), 3)).getTime();
  const onDay = session({ id: 'on', startTime: dayStart + 60 * 60 * 1000, durationSeconds: 15 * 60 });
  const otherDay = session({ id: 'other', startTime: dayStart - 2 * DAY_MS, durationSeconds: 15 * 60 });

  const breakdown = buildFocusTankBreakdownForDay([onDay, otherDay], dayStart, true);
  assert.strictEqual(breakdown.rows.length, 1);
  assert.strictEqual(breakdown.usedPoints, 15);
  assert.ok(breakdown.capacityPoints >= 120);
});

test('calculateDailyLoad: excludes sub-60s reps and emergency urges from the live today total', () => {
  // Regression test (TEM-256): calculateDailyLoad feeds the Dashboard/Plan/
  // Recovery/Settings "used points" total directly -- unlike the weekly trend
  // and per-day breakdown paths above, it used to filter only by startTime,
  // silently including sessions the breakdown's own rows already exclude.
  const sessions = [
    session({ id: 'real', durationSeconds: 15 * 60 }),
    session({ id: 'short', durationSeconds: 45 }),
    session({ id: 'urge', isEmergencyUrge: true, durationSeconds: 300 }),
  ];
  assert.strictEqual(Math.round(calculateDailyLoad(sessions)), 15);
});

// F-137: calculateWeeklyLoadScore has zero call sites today, but it must still
// gate by isCountableLoadSession like its sibling calculateDailyLoad -- a pure
// correctness fix to dead-but-soon-to-be-live code, closed before it ever ships
// behind a real UI surface.
test('calculateWeeklyLoadScore excludes sub-60s reps and emergency urges like calculateDailyLoad does', () => {
  const withNoise = [
    session({ id: 'real', durationSeconds: 15 * 60 }),
    session({ id: 'short', durationSeconds: 45 }),
    session({ id: 'urge', isEmergencyUrge: true, durationSeconds: 300 }),
  ];
  const clean = [session({ id: 'real-2', durationSeconds: 15 * 60 })];
  assert.strictEqual(calculateWeeklyLoadScore(withNoise), calculateWeeklyLoadScore(clean));
});

test('per-day tank: excludes sub-60s reps and emergency urges', () => {
  const dayStart = startOfDay(subDays(new Date(), 2)).getTime();
  const at = (mins: number) => dayStart + mins * 60 * 1000;
  const sessions = [
    session({ id: 'real', startTime: at(10), durationSeconds: 15 * 60 }),
    session({ id: 'short', startTime: at(40), durationSeconds: 30 }),
    session({ id: 'urge', startTime: at(70), isEmergencyUrge: true, durationSeconds: 300 }),
  ];

  assert.strictEqual(getFocusLoadSessionsForDay(sessions, dayStart).length, 1);
  assert.strictEqual(buildFocusTankBreakdownForDay(sessions, dayStart, true).usedPoints, 15);
});

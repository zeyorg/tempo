import {
  aggregateReturnRateByWeek,
  aggregateReturnRateByWindow,
  getAvgDurationWindow,
  getCommitmentHitsLastFourWeeks,
  getEarliestSessionDayOffset,
  getTrainingDaysInWindow,
} from '../src/shared/lib/premiumAnalytics';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const DAY_MS = 24 * 60 * 60 * 1000;

function session(overrides: Partial<SessionData> = {}): SessionData {
  const startTime = overrides.startTime ?? Date.now();
  return {
    id: overrides.id || `session-${startTime}`,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + (overrides.durationSeconds ?? 25 * 60) * 1000,
    durationSeconds: overrides.durationSeconds ?? 25 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 25,
    goal: 'Test rep',
    outcome: overrides.outcome ?? 'completed',
    pauses: overrides.pauses || [],
    ...overrides,
  };
}

function urgeSession(startTime: number, returned: boolean): SessionData {
  return session({
    startTime,
    outcome: returned ? 'returned' : 'failed',
    durationSeconds: returned ? 25 * 60 : 6 * 60,
    pauses: [{
      type: 'urge',
      startTime: startTime + 5 * 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 5 * 60,
      ...(returned ? { returnedToFocusAtElapsedSeconds: 6 * 60 } : {}),
    }],
  });
}

test('premium analytics: aggregates weekly return rate through getUrgeInsights semantics', () => {
  const monday = new Date(2026, 0, 5).getTime();
  const points = aggregateReturnRateByWeek([
    urgeSession(monday, true),
    urgeSession(monday + DAY_MS, false),
    urgeSession(monday + 7 * DAY_MS, true),
  ]);

  assert.strictEqual(points.length, 2);
  assert.strictEqual(points[0].attempts, 2);
  assert.ok(points[0].returnRate !== null && Math.abs(points[0].returnRate - 0.5) < 0.001);
  assert.strictEqual(points[1].returnRate, 1);
});

test('premium analytics: return rate windows use available data inside the selected range', () => {
  const now = new Date(2026, 0, 30, 12).getTime();
  const points = aggregateReturnRateByWindow([
    urgeSession(now - 50 * DAY_MS, true),
    urgeSession(now - 10 * DAY_MS, true),
    urgeSession(now - 2 * DAY_MS, false),
    urgeSession(now + DAY_MS, true),
  ], 30, now);

  assert.strictEqual(points.reduce((sum, point) => sum + point.attempts, 0), 2);
  assert.ok(points.every(point => point.weekStart >= new Date(2026, 0, 1).getTime()));
});

test('premium analytics: duration windows exclude sub-60s reps', () => {
  const now = new Date(2026, 0, 29, 12).getTime();
  const thisWeek = now - DAY_MS;
  const fourWeeksAgo = now - 28 * DAY_MS;
  const avgNow = getAvgDurationWindow([
    session({ startTime: thisWeek, durationSeconds: 30 }),
    session({ startTime: thisWeek + 1000, durationSeconds: 40 * 60 }),
    session({ startTime: fourWeeksAgo, durationSeconds: 20 * 60 }),
  ], 0, now);
  const avgPast = getAvgDurationWindow([
    session({ startTime: thisWeek, durationSeconds: 40 * 60 }),
    session({ startTime: fourWeeksAgo, durationSeconds: 20 * 60 }),
  ], 4, now);

  assert.strictEqual(avgNow, 40);
  assert.strictEqual(avgPast, 20);
});

test('premium analytics: commitment counts last 4 rolling weeks that meet frequency', () => {
  const now = new Date(2026, 0, 29, 12).getTime();
  const sessions = [
    session({ startTime: now - DAY_MS }),
    session({ startTime: now - 2 * DAY_MS }),
    session({ startTime: now - 8 * DAY_MS }),
    session({ startTime: now - 9 * DAY_MS }),
    session({ startTime: now - 16 * DAY_MS }),
    session({ startTime: now - 24 * DAY_MS }),
    session({ startTime: now - 25 * DAY_MS }),
  ];

  assert.strictEqual(getCommitmentHitsLastFourWeeks(sessions, 2, now), 3);
});

test('premium analytics: earliest session offset caps historical navigation', () => {
  const now = new Date(2026, 0, 29, 12).getTime();
  const offset = getEarliestSessionDayOffset([session({ startTime: now - 15 * DAY_MS })], now);
  assert.strictEqual(offset, 15);
});

// --- F-008: DST-crossing calendar-day arithmetic ---------------------------
// 2026-03-08 is the US spring-forward transition in America/New_York (that
// local day is only 23 hours). Flooring a millisecond difference between two
// local midnights by a fixed 24h used to undercount the calendar-day gap by
// one whenever the window spanned this day.

test('getEarliestSessionDayOffset: a spring-forward (23h) day in the gap still counts as exactly one day', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    const now = new Date(2026, 2, 9, 12, 0).getTime(); // 2026-03-09 noon, the day after the transition
    const earliestSession = session({ startTime: new Date(2026, 2, 8, 8, 0).getTime() }); // 2026-03-08 08:00
    const offset = getEarliestSessionDayOffset([earliestSession], now);
    // Old fixed-24h-ms code computed floor(23h / 24h) = 0 here; the correct
    // calendar-day gap between 03-08 and 03-09 is 1.
    assert.strictEqual(offset, 1);
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

test('getTrainingDaysInWindow: a window ending on the spring-forward day includes a session from earlier that same (23h) day', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    // now is exactly 1 week after the transition; the fixed-ms code
    // subtracts a full 168h (this week was only 167h), landing the window's
    // end on 2026-03-07 (one calendar day earlier than intended) instead of
    // the correct 2026-03-08.
    const now = new Date(2026, 2, 15, 0, 30).getTime();
    const sessionOnTransitionDay = session({ startTime: new Date(2026, 2, 8, 0, 15).getTime() });

    const days = getTrainingDaysInWindow([sessionOnTransitionDay], 1, now);
    assert.strictEqual(days, 1, 'the 2026-03-08 session must fall inside the "1 week ago" window, not be excluded');
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

test('getAvgDurationWindow: a window ending on the spring-forward day includes a rep from earlier that same (23h) day', () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';

  try {
    const now = new Date(2026, 2, 15, 0, 30).getTime();
    const repOnTransitionDay = session({ startTime: new Date(2026, 2, 8, 0, 15).getTime(), durationSeconds: 42 * 60 });

    const avg = getAvgDurationWindow([repOnTransitionDay], 1, now);
    assert.strictEqual(avg, 42, 'the 2026-03-08 rep must fall inside the "1 week ago" window, not be excluded');
  } finally {
    if (previousTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previousTimezone;
    }
  }
});

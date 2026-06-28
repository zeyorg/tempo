import {
  aggregateReturnRateByWeek,
  aggregateReturnRateByWindow,
  getAvgDurationWindow,
  getCommitmentHitsLastFourWeeks,
  getEarliestSessionDayOffset,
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

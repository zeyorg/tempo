import { getUrgeInsights } from '../src/shared/lib/urgeInsights';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function localTimeDaysAgo(daysAgo: number, hour: number): number {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

function emergencySurf(id: string, daysAgo: number, hour: number, durationSeconds: number, route: 'Other' | 'Anxiety'): SessionData {
  const startTime = localTimeDaysAgo(daysAgo, hour);
  return {
    id,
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

test('emergency surfs do not change urge totals, routes, returns, categories, or hour patterns', () => {
  const returnedStart = localTimeDaysAgo(3, 8);
  const failedStart = localTimeDaysAgo(1, 16);
  const ordinary: SessionData[] = [
    {
      id: 'ordinary-returned',
      type: 'Focus',
      mode: 'Moderate',
      depth: 'Deep',
      startTime: returnedStart,
      endTime: returnedStart + 15 * 60_000,
      durationSeconds: 15 * 60,
      targetDurationMinutes: 15,
      goal: 'Returned focus rep',
      outcome: 'returned',
      actualEscapeRoute: 'Phone',
      actualEscapeRoutes: ['Phone', 'Email'],
      pauses: [
        { type: 'urge', startTime: returnedStart + 5 * 60_000, durationSeconds: 30, pausedAtElapsedSeconds: 5 * 60, returnedToFocusAtElapsedSeconds: 5 * 60 + 30, category: 'Restless' },
        { type: 'urge', startTime: returnedStart + 8 * 60_000, durationSeconds: 30, pausedAtElapsedSeconds: 8 * 60, returnedToFocusAtElapsedSeconds: 8 * 60 + 30, category: 'Phone' },
      ],
    },
    {
      id: 'ordinary-escaped',
      type: 'Focus',
      mode: 'Moderate',
      depth: 'Deep',
      startTime: failedStart,
      endTime: failedStart + 12 * 60_000,
      durationSeconds: 12 * 60,
      targetDurationMinutes: 20,
      goal: 'Escaped focus rep',
      outcome: 'failed',
      actualEscapeRoute: 'Short-form content',
      pauses: [
        { type: 'urge', startTime: failedStart + 2 * 60_000, durationSeconds: 30, pausedAtElapsedSeconds: 2 * 60, category: 'Hard task' },
      ],
    },
  ];
  const baseline = getUrgeInsights(ordinary);
  const withEmergencySurfs = getUrgeInsights([
    ...ordinary,
    emergencySurf('emergency-short', 0, 22, 30, 'Other'),
    emergencySurf('emergency-legacy', 5, 6, 90, 'Anxiety'),
  ]);

  assert.strictEqual(baseline.totalUrges, 3);
  assert.strictEqual(baseline.attemptsCount, 2);
  assert.strictEqual(baseline.returnsCount, 1);
  assert.strictEqual(baseline.returnRate, 0.5);
  assert.strictEqual(baseline.hourBuckets[8].count, 2);
  assert.strictEqual(baseline.hourBuckets[16].count, 1);
  assert.strictEqual(baseline.hourBuckets[22].count, 0);
  assert.deepStrictEqual(baseline.routeShares.map(item => item.route).sort(), ['Email', 'Phone', 'Short-form content']);
  assert.deepStrictEqual(withEmergencySurfs, baseline);
});

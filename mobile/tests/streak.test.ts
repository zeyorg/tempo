import { getProgressionInfo, resolveTrainingDays } from '../src/shared/lib/progression';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

// Local noon `offset` days ago, to dodge midnight/DST edges while keeping the date key stable.
function dayStart(offset: number): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - offset);
  return d;
}

function sessionOnDay(offset: number): SessionData {
  const start = dayStart(offset).getTime();
  return {
    id: `s-${offset}-${Math.random()}`,
    type: 'Problem Solving',
    mode: 'Light',
    depth: 'Deep',
    startTime: start,
    endTime: start + 15 * 60 * 1000,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'streak test rep',
    pauses: [],
  };
}

test('a normal consecutive run counts today and back', () => {
  const sessions = [0, 1, 2].map(sessionOnDay);
  assert.strictEqual(getProgressionInfo(sessions).streak, 3);
});

test('a rest day is transparent: it never breaks the streak', () => {
  // Activity on the last 8 days except 3 days ago.
  const missing = 3;
  const sessions = [0, 1, 2, 3, 4, 5, 6, 7].filter(o => o !== missing).map(sessionOnDay);

  // Treated as an every-day streak, the gap breaks it after 3 days.
  const everyDay = getProgressionInfo(sessions).streak;
  assert.strictEqual(everyDay, 3);

  // Mark that gap's weekday as a rest day and the chain should sail past it.
  const restWeekday = dayStart(missing).getDay();
  const trainingDays = [0, 1, 2, 3, 4, 5, 6].filter(d => d !== restWeekday);
  const restAware = getProgressionInfo(sessions, trainingDays).streak;
  assert.ok(restAware > everyDay, `rest-aware streak ${restAware} should exceed every-day streak ${everyDay}`);
});

test('a lapsed streak reports the run that just ended', () => {
  // Nothing today / yesterday / 2 days ago; a 4-day run before that.
  const sessions = [3, 4, 5, 6].map(sessionOnDay);
  const info = getProgressionInfo(sessions);
  assert.strictEqual(info.streak, 0);
  assert.strictEqual(info.brokenStreak, 4);
});

test('resolveTrainingDays prefers explicit setting, then schedule, then undefined', () => {
  assert.deepStrictEqual(resolveTrainingDays({ trainingDays: [1, 2, 3] }), [1, 2, 3]);
  assert.strictEqual(resolveTrainingDays(undefined), undefined);
  assert.deepStrictEqual(
    resolveTrainingDays({
      scheduledReps: [{ id: 'x', hour: 9, minute: 0, daysOfWeek: [3, 1], durationMinutes: 25, enabled: true }],
    }),
    [1, 3],
  );
});

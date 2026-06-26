import assert from 'assert';
import { getWeeklyConsistency } from '../src/shared/lib/weeklyConsistency';
import { SessionData } from '../src/shared/types';

function rep(iso: string): SessionData {
  const startTime = new Date(`${iso}T12:00:00`).getTime();
  return {
    id: iso,
    type: 'focus',
    mode: 'Light',
    depth: 'Deep',
    startTime,
    endTime: startTime + 1_200_000,
    durationSeconds: 1_200,
    goal: 'weekly consistency rep',
  };
}

test('weekly consistency uses a local Monday-to-Sunday boundary', () => {
  const now = new Date('2026-06-26T12:00:00').getTime(); // Friday
  const info = getWeeklyConsistency([
    rep('2026-06-21'),
    rep('2026-06-22'),
    rep('2026-06-24'),
    rep('2026-06-26'),
  ], now);

  assert.strictEqual(info.daysTrainedThisWeek, 3);
  assert.strictEqual(info.daysElapsedThisWeek, 5);
  assert.strictEqual(info.label, '3 of 5 days this week');
});

test('weekly consistency uses singular day copy on Monday', () => {
  const now = new Date('2026-06-22T12:00:00').getTime(); // Monday
  const info = getWeeklyConsistency([], now);

  assert.strictEqual(info.daysElapsedThisWeek, 1);
  assert.strictEqual(info.label, '0 of 1 day this week');
});

test('weekly consistency can summarize repeated consistent weeks', () => {
  const now = new Date('2026-06-26T12:00:00').getTime();
  const info = getWeeklyConsistency([
    rep('2026-06-08'),
    rep('2026-06-10'),
    rep('2026-06-12'),
    rep('2026-06-15'),
    rep('2026-06-17'),
    rep('2026-06-19'),
    rep('2026-06-22'),
    rep('2026-06-24'),
    rep('2026-06-26'),
  ], now);

  assert.strictEqual(info.consecutiveConsistentWeeks, 3);
  assert.strictEqual(info.label, '3 weeks consistent');
});

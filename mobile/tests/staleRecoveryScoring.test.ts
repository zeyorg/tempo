import assert from 'assert';
import { getStaminaTracking } from '../src/shared/lib/stamina';
import { getFocusRepMetrics } from '../src/shared/lib/trainingMetrics';
import { getWeeklyConsistency } from '../src/shared/lib/weeklyConsistency';
import type { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
function recoveredRep(startTime: number, id: string): SessionData {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 15 * 60_000,
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Recovered rep',
    outcome: 'completed',
    isManual: true,
    recoveredFromStaleRep: true,
  };
}

test('recovered manual history counts in totals and weekly consistency', () => {
  const now = new Date('2026-08-11T12:00:00').getTime();
  const recovered = recoveredRep(new Date('2026-08-10T12:00:00').getTime(), 'manual-1');
  assert.strictEqual(getFocusRepMetrics([recovered]).totalReps, 1);
  assert.strictEqual(getWeeklyConsistency([recovered], { targetDays: 3, now }).daysTrainedThisWeek, 1);
});

test('recovered manual history never advances stamina', () => {
  const sessions = [recoveredRep(1, 'manual-1'), recoveredRep(2, 'manual-2')];
  const stamina = getStaminaTracking(sessions);
  assert.strictEqual(stamina.level, 1);
  assert.strictEqual(stamina.completionsHit, 0);
});

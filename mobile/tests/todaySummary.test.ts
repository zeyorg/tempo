import { getTodaySummary } from '../src/shared/lib/todaySummary';
import { SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();
  return {
    id: overrides.id || `session-${now}-${Math.random()}`,
    type: 'Focus',
    mode: 'Light',
    depth: 'Deep',
    startTime: overrides.startTime ?? now,
    endTime: overrides.endTime ?? now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: 15,
    goal: 'Focus rep',
    outcome: 'completed',
    ...overrides,
  };
}

test('getTodaySummary defaults to the current wall-clock day', () => {
  const s = session({ startTime: Date.now() });
  const summary = getTodaySummary([s]);
  assert.strictEqual(summary.focusCount, 1);
});

// F-044: a rep started before local midnight and saved just after it must
// still count toward the day the user experienced it on when the caller
// supplies that rep's own startTime as the reference, not wall-clock "now".
test('getTodaySummary with an explicit referenceTime counts a rep by its own start day, not wall-clock now', () => {
  const beforeMidnight = new Date(2026, 8, 3, 23, 50, 0).getTime(); // Sep 3, 11:50 PM local
  const afterMidnight = new Date(2026, 8, 4, 0, 20, 0).getTime(); // Sep 4, 12:20 AM local (save time)

  const overnightRep = session({ startTime: beforeMidnight, endTime: afterMidnight, durationSeconds: 30 * 60 });

  // Using wall-clock "now" (afterMidnight) as the reference, the Sep 3 rep
  // does not belong to the Sep 4 "today" bucket -- reproducing the bug.
  const wallClockSummary = getTodaySummary([overnightRep], afterMidnight);
  assert.strictEqual(wallClockSummary.focusCount, 0);

  // Using the rep's own startTime as the reference (the fix), it counts.
  const ownDaySummary = getTodaySummary([overnightRep], overnightRep.startTime);
  assert.strictEqual(ownDaySummary.focusCount, 1);
  assert.strictEqual(ownDaySummary.completed, 1);
});

test('getTodaySummary excludes sessions from a different day than the reference', () => {
  const today = Date.now();
  const yesterday = today - 24 * 60 * 60 * 1000;
  const todayRep = session({ startTime: today });
  const yesterdayRep = session({ startTime: yesterday });

  const summary = getTodaySummary([todayRep, yesterdayRep], today);
  assert.strictEqual(summary.focusCount, 1);
});

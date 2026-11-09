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

test('emergency urge routes do not change the main or latest route in today summary', () => {
  const referenceTime = Date.now();
  const date = new Date(referenceTime);
  const at = (hour: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0, 0).getTime();
  const ordinary = [
    session({ id: 'today-phone', startTime: at(8), actualEscapeRoute: 'Phone' }),
    session({ id: 'today-email', startTime: at(9), actualEscapeRoute: 'Email' }),
  ];
  const emergencySurfs = [
    session({
      id: 'today-emergency-short',
      startTime: at(10),
      durationSeconds: 30,
      isEmergencyUrge: true,
      actualEscapeRoute: 'Other',
      pauses: [{ type: 'urge', startTime: at(10), durationSeconds: 30, pausedAtElapsedSeconds: 0, returnedToFocusAtElapsedSeconds: 30 }],
    }),
    session({
      id: 'today-emergency-legacy',
      startTime: at(11),
      durationSeconds: 90,
      isEmergencyUrge: true,
      actualEscapeRoute: 'Other',
      pauses: [{ type: 'urge', startTime: at(11), durationSeconds: 30, pausedAtElapsedSeconds: 0, returnedToFocusAtElapsedSeconds: 30 }],
    }),
  ];

  const baseline = getTodaySummary(ordinary, referenceTime);
  const withEmergencySurfs = getTodaySummary([...ordinary, ...emergencySurfs], referenceTime);

  assert.strictEqual(baseline.mainRoute, 'Phone');
  assert.strictEqual(baseline.latestRoute, 'Email');
  assert.strictEqual(withEmergencySurfs.mainRoute, baseline.mainRoute);
  assert.strictEqual(withEmergencySurfs.latestRoute, baseline.latestRoute);
  assert.strictEqual(withEmergencySurfs.focusCount, baseline.focusCount);
  assert.strictEqual(withEmergencySurfs.emergencyUrges, 2);
});

test('getTodaySummary focus minutes and urges exclude sub-60s reps', () => {
  const urge = { type: 'urge' as const, startTime: Date.now(), durationSeconds: 5 };
  const summary = getTodaySummary([
    session({ durationSeconds: 10 * 60, pauses: [urge] }),
    session({ durationSeconds: 45, pauses: [urge] }),
  ]);
  assert.strictEqual(summary.focusMinutes, 10);
  assert.strictEqual(summary.urges, 1);
});

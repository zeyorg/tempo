import fs from 'fs';
import path from 'path';
import {
  getDueScheduledRep,
  getScheduledRepWeekdayStart,
  isScheduledRepDueNow,
  sortScheduledReps,
  withScheduledRepWeekdayStarts,
} from '../src/shared/lib/scheduledRep';
import { ScheduledRep, SessionData } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const dashboardSource = fs.readFileSync(path.join(__dirname, '../src/screens/DashboardScreen.tsx'), 'utf8');
const settingsSource = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');

function makeRep(overrides: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id: 'rep-1',
    hour: 9,
    minute: 0,
    durationMinutes: 25,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    mode: 'Moderate',
    depth: 'Deep',
    label: 'Morning writing',
    enabled: true,
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionData> = {}): SessionData {
  return {
    id: 's-1',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: Date.now(),
    endTime: Date.now(),
    durationSeconds: 1500,
    goal: 'Focus rep',
    ...overrides,
  };
}

// F-004: a Sunday 23:30 schedule's 60-minute due window must still be active
// at Monday 00:15, instead of hard-clipping because the weekday changed.
test('F-004: a schedule due window survives crossing midnight', () => {
  const rep = makeRep({ hour: 23, minute: 30, daysOfWeek: [0] }); // Sunday 23:30
  const mondayJustAfterMidnight = new Date(2026, 8, 14, 0, 15); // Monday 2026-09-14 00:15
  assert.strictEqual(mondayJustAfterMidnight.getDay(), 1, 'sanity: this date is a Monday');
  assert.strictEqual(isScheduledRepDueNow(rep, mondayJustAfterMidnight, []), true);
  assert.deepStrictEqual(getDueScheduledRep([rep], mondayJustAfterMidnight, []), rep);
});

test('F-004: the same schedule is not due once the 60-minute window has fully elapsed', () => {
  const rep = makeRep({ hour: 23, minute: 30, daysOfWeek: [0] });
  const wellPastWindow = new Date(2026, 8, 14, 1, 0); // Monday 01:00 -- 90 minutes after 23:30
  assert.strictEqual(isScheduledRepDueNow(rep, wellPastWindow, []), false);
});

// F-027: once a session has been started for a rep's current occurrence, that
// occurrence must stop being offered as due again within the same window.
test('F-027: a completed occurrence is no longer due for the rest of its window', () => {
  const rep = makeRep({ id: 'rep-27', hour: 9, minute: 0, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
  const startedAt = new Date(2026, 8, 14, 9, 0); // 09:00, occurrence start
  const stillInWindow = new Date(2026, 8, 14, 9, 25); // 09:25, 25 min later, saved
  const sessionForThisOccurrence = makeSession({ scheduledRepId: 'rep-27', startTime: startedAt.getTime() });

  assert.strictEqual(isScheduledRepDueNow(rep, stillInWindow, []), true, 'sanity: due before completion');
  assert.strictEqual(
    isScheduledRepDueNow(rep, stillInWindow, [sessionForThisOccurrence]),
    false,
    'no longer due once a session for this occurrence exists',
  );
  assert.strictEqual(getDueScheduledRep([rep], stillInWindow, [sessionForThisOccurrence]), null);
});

test('F-027: a session from a prior occurrence does not suppress a new due occurrence', () => {
  const rep = makeRep({ id: 'rep-27b', hour: 9, minute: 0, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
  const yesterdaysCompletion = makeSession({
    scheduledRepId: 'rep-27b',
    startTime: new Date(2026, 8, 13, 9, 5).getTime(),
  });
  const todayDuringWindow = new Date(2026, 8, 14, 9, 10);
  assert.strictEqual(isScheduledRepDueNow(rep, todayDuringWindow, [yesterdaysCompletion]), true);
});

// F-027 follow-up: the occurrence-consumption check must use the exact
// occurrence anchor, not one reconstructed from a rounded elapsed-minute
// count -- a rounded reconstruction drifts by up to +/-30s depending on which
// second of the check-time minute `now` lands on, which could make a session
// started moments ago wrongly read as still not completed.
test('F-027: a session started seconds ago is recognized as completed regardless of the current second', () => {
  const rep = makeRep({ id: 'rep-27c', hour: 9, minute: 0, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] });
  const occurrenceStart = new Date(2026, 8, 14, 9, 0, 0).getTime();
  const sessionStartedThreeSecondsIn = makeSession({ scheduledRepId: 'rep-27c', startTime: occurrenceStart + 3_000 });

  // Check at several different seconds-within-the-minute past the session's
  // start -- a rounding-based reconstruction of the occurrence anchor passes
  // some of these and silently fails others.
  for (const secondsLater of [4, 15, 29, 30, 31, 45, 59, 60, 90]) {
    const checkTime = new Date(occurrenceStart + 3_000 + secondsLater * 1000);
    assert.strictEqual(
      isScheduledRepDueNow(rep, checkTime, [sessionStartedThreeSecondsIn]),
      false,
      `expected not due when checked ${secondsLater}s after the session started`,
    );
  }
});

// F-055: a rep that is currently due must never be sorted behind two nearer
// future schedules and fall out of a "next two" preview slice.
test('F-055: a currently-due rep sorts ahead of nearer same-day future reps', () => {
  const now = new Date(2026, 8, 14, 9, 30); // Monday 09:30
  const dueRep = makeRep({ id: 'A', hour: 9, minute: 0, daysOfWeek: [1] }); // due since 09:00
  const laterToday = makeRep({ id: 'B', hour: 8, minute: 0, daysOfWeek: [2] }); // Tuesday 08:00
  const evenLater = makeRep({ id: 'C', hour: 8, minute: 0, daysOfWeek: [3] }); // Wednesday 08:00

  const sorted = sortScheduledReps([laterToday, evenLater, dueRep], now, []);
  assert.strictEqual(sorted[0].id, 'A', 'the due rep must be first, not pushed out by a full week');

  const preview = sorted.slice(0, 2);
  assert.ok(preview.some(rep => rep.id === 'A'), 'the due rep must survive a two-item preview slice');
});

// F-051: removing the last selected training day must be rejected instead of
// silently reinterpreted as "every day".
test('F-051: Settings blocks deselecting the final training day', () => {
  assert.match(
    settingsSource,
    /const toggleTrainingDay = \(day: number\) => \{\s*if \(trainingDays\.length === 1 && trainingDays\.includes\(day\)\) \{\s*Alert\.alert\(/,
  );
});

// F-054: Dashboard's scheduled-rep editor must reject saving a schedule with
// zero selected days, matching Settings and Plan Session.
test('F-054: Dashboard schedule edit modal rejects a zero-day save', () => {
  assert.match(
    dashboardSource,
    /const save = \(\) => \{\s*if \(draft\.daysOfWeek\.length === 0\) \{\s*Alert\.alert\('Pick at least one day'/,
  );
});

// Both day-editing surfaces must route through the same helper: an edit that
// adds a weekday cannot back-project it, and saving must not erase a series'
// saved escape route.
test('both series editors stamp added weekdays and preserve a saved escape route', () => {
  assert.match(settingsSource, /withScheduledRepWeekdayStarts\(/);
  assert.match(dashboardSource, /onSave\(withScheduledRepWeekdayStarts\(/);
  assert.doesNotMatch(settingsSource, /escapeRoute: undefined/);
  assert.doesNotMatch(dashboardSource, /escapeRoute: undefined/);
});

test('a weekday added to an existing series starts on the day it was added', () => {
  const previous = makeRep({ daysOfWeek: [1], startsOnDayKey: '2026-10-05' });
  const added = withScheduledRepWeekdayStarts(previous, { ...previous, daysOfWeek: [1, 3] }, '2026-10-20');
  assert.strictEqual(added.weekdayStartsOn?.['3'], '2026-10-20', 'the new Wednesday begins today');
  assert.strictEqual(added.weekdayStartsOn?.['1'], undefined, 'the existing Monday keeps the series start');
  assert.strictEqual(getScheduledRepWeekdayStart(added, 1, '2026-11-01'), '2026-10-05');
  assert.strictEqual(getScheduledRepWeekdayStart(added, 3, '2026-11-01'), '2026-10-20');

  // A kept stamp survives an unrelated edit.
  const moved = withScheduledRepWeekdayStarts(added, { ...added, hour: 10, daysOfWeek: [1, 3] }, '2026-10-25');
  assert.strictEqual(moved.weekdayStartsOn?.['3'], '2026-10-20');

  // Removing the day drops its stamp, so re-adding it later starts fresh.
  const removed = withScheduledRepWeekdayStarts(moved, { ...moved, daysOfWeek: [1] }, '2026-10-26');
  assert.strictEqual(removed.weekdayStartsOn, undefined);
  const readded = withScheduledRepWeekdayStarts(removed, { ...removed, daysOfWeek: [1, 3] }, '2026-10-27');
  assert.strictEqual(readded.weekdayStartsOn?.['3'], '2026-10-27');
});

test('a legacy series with no start day uses today as its projectable floor', () => {
  const legacy = makeRep();
  assert.strictEqual(getScheduledRepWeekdayStart(legacy, 2, '2026-10-27'), '2026-10-27');
});

test('a sub-60s or manual session does not complete a scheduled occurrence', () => {
  const rep = makeRep({ id: 'rep-short', hour: 9, minute: 0 });
  const startedAt = new Date(2026, 8, 14, 9, 0).getTime();
  const now = new Date(2026, 8, 14, 9, 25);
  const short = makeSession({ scheduledRepId: 'rep-short', startTime: startedAt, durationSeconds: 45 });
  const manual = makeSession({ scheduledRepId: 'rep-short', startTime: startedAt, isManual: true });
  assert.strictEqual(isScheduledRepDueNow(rep, now, [short, manual]), true);
});

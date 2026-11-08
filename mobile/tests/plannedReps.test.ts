import { addCalendarDays, dayKeyToLocalNoonDate, getMonthGridDayKeys, getWeekDayKeys, isValidDayKey } from '../src/shared/lib/calendar';
import {
  createPlannedRep,
  editPlannedRep,
  expandScheduledRepOccurrences,
  findSavedSessionForPlanReference,
  getActivePlannedReps,
  getPlanOccurrenceCompletion,
  isValidPlannedRep,
  isValidSessionPlanReference,
  mergePlannedReps,
  migratePlannedRepCategoryNames,
  removePlannedRep,
  sortPlannedRepsByTime,
} from '../src/shared/lib/plannedReps';
import type { PlannedRep, ScheduledRep, SessionData, SessionPlanReference } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function planned(id: string, overrides: Partial<PlannedRep> = {}): PlannedRep {
  return {
    id,
    dayKey: '2026-10-27',
    goal: 'Write',
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

function session(id: string, overrides: Partial<SessionData> = {}): SessionData {
  const startTime = new Date(2026, 9, 27, 9).getTime();
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 60_000,
    durationSeconds: 60,
    goal: 'Write',
    ...overrides,
  };
}

test('week day keys start Monday and cross a year boundary by calendar dates', () => {
  assert.deepStrictEqual(getWeekDayKeys('2026-12-31'), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
});

test('day keys round-trip civil dates and calendar stepping survives DST across time zones', () => {
  const environment = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
  const originalTimeZone = environment.TZ;
  try {
    for (const timeZone of ['America/New_York', 'America/Los_Angeles', 'Asia/Manila', 'Pacific/Kiritimati']) {
      environment.TZ = timeZone;
      assert.strictEqual(isValidDayKey('2024-02-29'), true);
      assert.strictEqual(isValidDayKey('2023-02-29'), false);
      assert.strictEqual(isValidDayKey('2024-02-30'), false);
      assert.strictEqual(addCalendarDays('2024-03-09', 1), '2024-03-10');
      assert.strictEqual(addCalendarDays('2024-03-10', 1), '2024-03-11');
      assert.strictEqual(getWeekDayKeys('2024-03-10').length, 7);
      const monthGrid = getMonthGridDayKeys('2024-02-15');
      assert.strictEqual(monthGrid[0], '2024-01-29');
      assert.strictEqual(monthGrid[monthGrid.length - 1], '2024-03-03');
    }
  } finally {
    environment.TZ = originalTimeZone;
  }
});

test('month grid is Monday-first and includes the whole surrounding week range', () => {
  const grid = getMonthGridDayKeys('2024-02-15');
  assert.strictEqual(grid[0], '2024-01-29');
  assert.strictEqual(grid[grid.length - 1], '2024-03-03');
  assert.strictEqual(grid.length, 35);
  assert.strictEqual(dayKeyToLocalNoonDate(grid[0]).getDay(), 1);
  assert.strictEqual(dayKeyToLocalNoonDate(grid[grid.length - 1]).getDay(), 0);
});

test('createPlannedRep keeps its stable id and initializes both clocks', () => {
  const input: Omit<PlannedRep, 'createdAt' | 'updatedAt' | 'deletedAt'> = {
    id: 'plan-1',
    dayKey: '2026-12-31',
    time: '09:05',
    goal: 'Write outline',
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    reminderEnabled: true,
  };
  assert.deepStrictEqual(createPlannedRep(input, 5_000), {
    ...input,
    createdAt: 5_000,
    updatedAt: 5_000,
  });
});

test('planned record and reference validators reject malformed or extra consumed fields', () => {
  const valid = planned('valid');
  assert.strictEqual(isValidPlannedRep(valid), true);
  assert.strictEqual(isValidPlannedRep({ ...valid, mode: 'Focus' }), false);
  assert.strictEqual(isValidPlannedRep({ ...valid, unexpected: true }), false);
  assert.strictEqual(isValidPlannedRep({ ...valid, updatedAt: 999 }), false);
  assert.strictEqual(isValidPlannedRep({ ...valid, deletedAt: 999 }), false);
  assert.strictEqual(isValidPlannedRep({ ...valid, goal: `before${String.fromCharCode(0)}after` }), false);
  assert.strictEqual(isValidPlannedRep({ ...valid, goal: String.fromCharCode(0xd800) }), false);
  const reference: SessionPlanReference = { kind: 'one-off', sourceId: 'valid', occurrenceDayKey: '2026-10-27' };
  assert.strictEqual(isValidSessionPlanReference(reference), true);
  assert.strictEqual(isValidSessionPlanReference({ ...reference, extra: true }), false);
  assert.strictEqual(isValidSessionPlanReference({ ...reference, occurrenceDayKey: '2026-02-30' }), false);
});

test('removePlannedRep rejects a non-integer deletion clock instead of writing an invalid tombstone', () => {
  assert.throws(() => removePlannedRep([planned('plan-bad-clock')], 'plan-bad-clock', 1_500.5), /deletion clock/i);
});

test('accepted edits advance semantic clocks past equal or earlier supplied clocks and win merge in either order', () => {
  const current = planned('monotonic-edit', { goal: 'z', updatedAt: 2_000 });
  for (const suppliedClock of [2_000, 1_500]) {
    const edited = editPlannedRep([current], current.id, { goal: 'a' }, suppliedClock);
    assert.strictEqual(edited[0].updatedAt, 2_001);
    assert.strictEqual(current.updatedAt, 2_000);
    assert.strictEqual(mergePlannedReps(edited, [current])[0].goal, 'a');
    assert.strictEqual(mergePlannedReps([current], edited)[0].goal, 'a');
  }
});

test('editPlannedRep rejects supplied clocks that are negative or not safe integers', () => {
  const current = planned('invalid-edit-clock');
  for (const invalidClock of [-1, 1_500.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => editPlannedRep([current], current.id, { goal: 'changed' }, invalidClock));
  }
});

test('editPlannedRep rejects an edit when no safe integer clock can exceed the current record', () => {
  const current = planned('edit-clock-ceiling', { updatedAt: Number.MAX_SAFE_INTEGER });
  assert.throws(() => editPlannedRep([current], current.id, { goal: 'changed' }, 2_000), /clock/i);
});

test('editing is immutable and removal retains a monotonic per-record tombstone', () => {
  const original = planned('plan-edit', { time: '09:05', category: 'Study' });
  const edited = editPlannedRep([original], original.id, { dayKey: '2026-10-28', time: undefined }, 2_000);
  assert.notStrictEqual(edited[0], original);
  assert.strictEqual(edited[0].dayKey, '2026-10-28');
  assert.strictEqual(edited[0].time, undefined);
  assert.strictEqual(edited[0].updatedAt, 2_000);
  assert.strictEqual(original.dayKey, '2026-10-27');
  assert.strictEqual(original.time, '09:05');

  const removed = removePlannedRep(edited, original.id, 1_500);
  assert.deepStrictEqual(getActivePlannedReps(removed), []);
  assert.strictEqual(removed[0].deletedAt, 2_000);
  assert.strictEqual(removed[0].updatedAt, 2_000);
  assert.deepStrictEqual(removePlannedRep(removed, original.id, 3_000), removed);
});

test('planned rep merge is per-id LWW and deletion wins equal-clock stale-device conflicts', () => {
  const local = planned('a', { goal: 'newer local', updatedAt: 3_000 });
  const stale = planned('a', { goal: 'stale remote', updatedAt: 2_000 });
  const tiedDeletion = planned('a', { goal: 'deleted', updatedAt: 3_000, deletedAt: 3_000 });
  const cloudOnly = planned('b');
  const merged = mergePlannedReps([local], [stale, tiedDeletion, cloudOnly]);
  assert.deepStrictEqual(merged.map(record => record.id), ['a', 'b']);
  assert.strictEqual(merged[0].deletedAt, 3_000);
  assert.strictEqual(mergePlannedReps([tiedDeletion], [planned('a', { updatedAt: 2_000 })])[0].deletedAt, 3_000);
});

test('planned rep merge uses a locale-independent tie-break for equal-clock concurrent edits', () => {
  const lower = planned('same-clock', { goal: 'a', updatedAt: 2_000 });
  const upper = planned('same-clock', { goal: 'A', updatedAt: 2_000 });
  assert.strictEqual(mergePlannedReps([lower], [upper])[0].goal, 'a');
});

test('planned rep merge uses Unicode codepoint ordering for equal-clock concurrent edits', () => {
  const privateUse = planned('unicode-tie', { goal: String.fromCodePoint(0xE000), updatedAt: 2_000 });
  const emoji = planned('unicode-tie', { goal: '😀', updatedAt: 2_000 });
  assert.strictEqual(mergePlannedReps([privateUse], [emoji])[0].goal, '😀');
});

test('timed planned records sort before untimed records and preserve equal-time order', () => {
  const early = planned('early', { time: '08:00' });
  const firstSameTime = planned('same-a', { time: '09:00' });
  const secondSameTime = planned('same-b', { time: '09:00' });
  const untimed = planned('anytime');
  assert.deepStrictEqual(
    sortPlannedRepsByTime([untimed, secondSameTime, early, firstSameTime]).map(record => record.id),
    ['early', 'same-b', 'same-a', 'anytime'],
  );
});

test('recurring templates expand to inclusive local dated occurrences without changing templates', () => {
  const sundayTemplate: ScheduledRep = {
    id: 'weekly-id',
    hour: 9,
    minute: 5,
    daysOfWeek: [0, 2],
    durationMinutes: 25,
    mode: 'Intense',
    depth: 'Deep',
    label: 'Writing',
    enabled: true,
  };
  const disabled: ScheduledRep = { ...sundayTemplate, id: 'disabled', enabled: false };
  const templates = [sundayTemplate, disabled];
  const before = JSON.stringify(templates);
  const occurrences = expandScheduledRepOccurrences(templates, '2026-09-13', '2026-09-15', '2026-09-13');
  assert.deepStrictEqual(occurrences.map(item => [item.dayKey, item.time, item.planReference]), [
    ['2026-09-13', '09:05', { kind: 'recurring', sourceId: 'weekly-id', occurrenceDayKey: '2026-09-13' }],
    ['2026-09-15', '09:05', { kind: 'recurring', sourceId: 'weekly-id', occurrenceDayKey: '2026-09-15' }],
  ]);
  assert.strictEqual(occurrences[0].scheduledRep, sundayTemplate);
  assert.strictEqual(JSON.stringify(templates), before);
});

test('a recurring series never projects occurrences before its stored start day', () => {
  const template: ScheduledRep = {
    id: 'series-start',
    hour: 9,
    minute: 0,
    daysOfWeek: [1],
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    enabled: true,
    startsOnDayKey: '2026-10-12',
  };
  // Range starts two Mondays before the series did: only the 12th and 19th exist.
  const occurrences = expandScheduledRepOccurrences([template], '2026-09-28', '2026-10-19', '2026-10-19');
  assert.deepStrictEqual(occurrences.map(item => item.dayKey), ['2026-10-12', '2026-10-19']);
});

test('a weekday added to an older series does not claim that weekday in past weeks', () => {
  const template: ScheduledRep = {
    id: 'series-added-day',
    hour: 9,
    minute: 0,
    daysOfWeek: [1, 3],
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    enabled: true,
    startsOnDayKey: '2026-10-05',
    // Wednesday was added on Tue 2026-10-20, so only the 21st onwards counts.
    weekdayStartsOn: { '3': '2026-10-20' },
  };
  const occurrences = expandScheduledRepOccurrences([template], '2026-10-05', '2026-10-26', '2026-10-26');
  assert.deepStrictEqual(occurrences.map(item => item.dayKey), [
    '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-21', '2026-10-26',
  ]);
});

test('a legacy series without a start day only projects from today, never invented history', () => {
  const legacy: ScheduledRep = {
    id: 'legacy-series',
    hour: 9,
    minute: 0,
    daysOfWeek: [1],
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    enabled: true,
  };
  const occurrences = expandScheduledRepOccurrences([legacy], '2026-09-28', '2026-10-19', '2026-10-05');
  assert.deepStrictEqual(occurrences.map(item => item.dayKey), ['2026-10-05', '2026-10-12', '2026-10-19']);
});

test('planned completion requires an exact countable saved occurrence and exposes its session id', () => {
  const reference: SessionPlanReference = { kind: 'one-off', sourceId: 'plan-1', occurrenceDayKey: '2026-10-27' };
  const matching = (id: string, extra: Partial<SessionData> = {}) => session(id, { planReference: reference, ...extra });
  const sessions = [
    matching('short', { durationSeconds: 59 }),
    matching('manual', { isManual: true }),
    matching('abandoned', { recoveredFromStaleRep: true }),
    matching('emergency', { isEmergencyUrge: true }),
    matching('recovery', { mode: 'Recovery' }),
    session('wrong-day', { planReference: { ...reference, occurrenceDayKey: '2026-10-28' } }),
    matching('saved-countable'),
  ];
  assert.deepStrictEqual(getPlanOccurrenceCompletion(reference, sessions), { completed: true, sessionId: 'saved-countable' });
  assert.strictEqual(findSavedSessionForPlanReference(
    { ...reference, occurrenceDayKey: '2026-10-29' }, sessions,
  ), null);
});

test('legacy scheduledRepId links complete only their recurring local date and remain countability-gated', () => {
  const reference: SessionPlanReference = { kind: 'recurring', sourceId: 'weekly-id', occurrenceDayKey: '2026-10-27' };
  const linked = session('legacy', { scheduledRepId: 'weekly-id' });
  const otherDay = session('legacy-old', { scheduledRepId: 'weekly-id', startTime: new Date(2026, 9, 26, 9).getTime() });
  const short = session('legacy-short', { scheduledRepId: 'weekly-id', durationSeconds: 59 });
  const manual = session('legacy-manual', { scheduledRepId: 'weekly-id', isManual: true });
  assert.strictEqual(findSavedSessionForPlanReference(reference, [otherDay, short, manual]), null);
  assert.strictEqual(getPlanOccurrenceCompletion(reference, [otherDay, linked]).sessionId, 'legacy');
});

// TEM-274 data-consistency defect: a rename must reach saved one-off plans. The helper mirrors
// migrateScheduledRepCategoryNames, and every changed record advances its edit clock by the same rule.
test('renaming a category migrates the category name on saved one-off plans', () => {
  const saved = [planned('a', { category: 'Study', updatedAt: 1_000 }), planned('b', { category: 'Work', updatedAt: 1_000 })];
  const migrated = migratePlannedRepCategoryNames(saved, new Map([['Study', 'Coursework']]), 5_000);
  assert.strictEqual(migrated[0].category, 'Coursework');
  assert.strictEqual(migrated[1].category, 'Work');
});

test('plans the rename does not touch keep their exact object identity', () => {
  const untouched = planned('b', { category: 'Work' });
  const migrated = migratePlannedRepCategoryNames([planned('a', { category: 'Study' }), untouched], new Map([['Study', 'Coursework']]), 5_000);
  assert.strictEqual(migrated[1], untouched);
});

test('each renamed plan advances its edit clock past its previous value, using the same rule as every edit', () => {
  const ahead = planned('ahead', { category: 'Study', updatedAt: 9_000 });
  const behind = planned('behind', { category: 'Study', updatedAt: 1_000 });
  const migrated = migratePlannedRepCategoryNames([ahead, behind], new Map([['Study', 'Coursework']]), 5_000);
  assert.strictEqual(migrated[0].updatedAt, 9_001, 'a clock already ahead of now still moves strictly forward');
  assert.strictEqual(migrated[1].updatedAt, 5_000, 'a clock behind now takes the current time');
  assert.strictEqual(ahead.updatedAt, 9_000, 'the input record is not mutated');
});

test('an empty rename map, a tombstoned plan, and an unrelated category leave records exactly as they were', () => {
  const tombstone = planned('gone', { category: 'Study', updatedAt: 2_000, deletedAt: 2_000 });
  const records = [tombstone, planned('other', { category: 'Work' })];
  assert.strictEqual(migratePlannedRepCategoryNames(records, new Map(), 5_000), records);
  const migrated = migratePlannedRepCategoryNames(records, new Map([['Study', 'Coursework']]), 5_000);
  assert.strictEqual(migrated, records, 'a rename that touches no live plan returns the same array');
  assert.strictEqual(migrated[0].category, 'Study', 'tombstones keep their name');
});

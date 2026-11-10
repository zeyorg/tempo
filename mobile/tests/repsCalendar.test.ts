import { addCalendarMonths, dayKeyToLocalNoonDate, getMonthGridDayKeys, getWeekDayKeys, resolveMonthSheetAnchor } from '../src/shared/lib/calendar';
import {
  buildRepCalendarSections,
  getDashboardNextPlan,
  getPlanCalendarEntries,
  getRepCalendarMarkers,
} from '../src/shared/lib/repsCalendar';
import type { PlannedRep, ScheduledRep, SessionData, UserState } from '../src/shared/types';

 declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function plan(id: string, overrides: Partial<PlannedRep> = {}): PlannedRep {
  return {
    id,
    dayKey: '2026-10-27',
    goal: `Plan ${id}`,
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

function recurring(id: string, overrides: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id,
    hour: 9,
    minute: 0,
    daysOfWeek: [2],
    durationMinutes: 30,
    mode: 'Intense',
    depth: 'Deep',
    enabled: true,
    label: `Series ${id}`,
    ...overrides,
  };
}

function session(id: string, dayKey: string, overrides: Partial<SessionData> = {}): SessionData {
  const date = dayKeyToLocalNoonDate(dayKey);
  date.setHours(10, 0, 0, 0);
  const startTime = date.getTime();
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 20 * 60_000,
    durationSeconds: 20 * 60,
    targetDurationMinutes: 20,
    goal: `Session ${id}`,
    outcome: 'completed',
    ...overrides,
  };
}

const unfiltered = {
  type: 'all' as const,
  outcome: 'any' as const,
  duration: 'any' as const,
  effort: 'any' as const,
  tags: [] as string[],
  category: null,
};

function state(sessions: SessionData[] = [], plannedReps: PlannedRep[] = [], scheduledReps: ScheduledRep[] = []): UserState {
  return { sessions, plannedReps, preferences: { scheduledReps }, onboardingComplete: true };
}

test('an open month follows a rolling today only until the user navigates', () => {
  assert.strictEqual(resolveMonthSheetAnchor('2026-10-31', '2026-11-01', true), '2026-11-01');
  assert.strictEqual(resolveMonthSheetAnchor('2026-09-30', '2026-11-01', false), '2026-09-30');
  assert.strictEqual(resolveMonthSheetAnchor('2026-10-31', '2026-11-01', false), '2026-10-31');
});

test('month stepping uses local calendar fields and clamps the selected day at month ends', () => {
  assert.strictEqual(addCalendarMonths('2024-01-31', 1), '2024-02-29');
  assert.strictEqual(addCalendarMonths('2024-02-29', 12), '2025-02-28');
  assert.strictEqual(addCalendarMonths('2024-03-31', -1), '2024-02-29');
  assert.strictEqual(getMonthGridDayKeys('2026-10-27')[0], '2026-09-28');
  assert.strictEqual(getWeekDayKeys('2026-10-27').length, 7);
});

test('calendar sections preserve a selected date and group a Monday-through-Sunday week', () => {
  const result = buildRepCalendarSections({
    state: state([session('mon', '2026-10-26'), session('tue', '2026-10-27'), session('next', '2026-11-02')]),
    selectedDayKey: '2026-10-27',
    scope: 'week',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-27',
  });
  assert.deepStrictEqual(result.map(section => section.dayKey), [
    '2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01',
  ]);
  assert.deepStrictEqual(result[0].completedSessions.map(item => item.id), ['mon']);
  assert.deepStrictEqual(result[1].completedSessions.map(item => item.id), ['tue']);
  assert.strictEqual(result[6].completedSessions.length, 0);
});

test('one-off plans and dated recurring occurrences stay visible when history filters match no saved session', () => {
  const result = buildRepCalendarSections({
    state: state(
      [session('escaped', '2026-10-27', { outcome: 'failed', durationSeconds: 60 * 60, category: 'Work' })],
      [plan('one', { time: '14:00', category: 'Study' })],
      [recurring('series')],
    ),
    selectedDayKey: '2026-10-27',
    scope: 'day',
    filters: { ...unfiltered, outcome: 'clean', duration: 'under15', category: 'Missing' },
    showPlanned: true,
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(result.length, 1);
  assert.deepStrictEqual(result[0].completedSessions, []);
  assert.deepStrictEqual(result[0].plannedEntries.map(item => [item.kind, item.planReference.sourceId]), [
    ['recurring', 'series'], ['one-off', 'one'],
  ]);
});

test('the independent Show planned reps toggle hides plans without changing active history filters', () => {
  const saved = session('clean', '2026-10-27', { category: 'Study' });
  const input = {
    state: state([saved], [plan('one')]),
    selectedDayKey: '2026-10-27',
    scope: 'day' as const,
    filters: { ...unfiltered, outcome: 'clean' as const },
    todayDayKey: '2026-10-27',
  };
  const shown = buildRepCalendarSections({ ...input, showPlanned: true });
  const hidden = buildRepCalendarSections({ ...input, showPlanned: false });
  assert.deepStrictEqual(shown[0].completedSessions.map(item => item.id), ['clean']);
  assert.strictEqual(shown[0].plannedEntries.length, 1);
  assert.deepStrictEqual(hidden[0].completedSessions.map(item => item.id), ['clean']);
  assert.strictEqual(hidden[0].plannedEntries.length, 0);
});

test('a saved countable session completes only its exact dated plan occurrence', () => {
  const referenced = session('saved-one', '2026-10-27', {
    planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' },
  });
  const result = buildRepCalendarSections({
    state: state([referenced], [plan('one'), plan('other', { dayKey: '2026-10-28' })]),
    selectedDayKey: '2026-10-27',
    scope: 'day',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(result[0].plannedEntries.length, 0);
  assert.deepStrictEqual(result[0].completedSessions.map(item => item.id), ['saved-one']);
  assert.strictEqual(getPlanCalendarEntries([plan('one')], [], [referenced], '2026-10-27', '2026-10-27', '2026-10-27')[0].savedSession?.id, 'saved-one');
});

test('manual, recovered, recovery, emergency, and sub-minute sessions never complete plan rows', () => {
  const ineligible = [
    session('manual', '2026-10-27', { isManual: true, planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' } }),
    session('recovered', '2026-10-27', { recoveredFromStaleRep: true, planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' } }),
    session('recovery', '2026-10-27', { mode: 'Recovery', type: 'Recovery', planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' } }),
    session('emergency', '2026-10-27', { isEmergencyUrge: true, planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' } }),
    session('short', '2026-10-27', { durationSeconds: 59, planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' } }),
  ];
  const result = buildRepCalendarSections({
    state: state(ineligible, [plan('one')]),
    selectedDayKey: '2026-10-27',
    scope: 'day',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(result[0].plannedEntries.length, 1);
});

test('calendar marker map can show completed and planned dots together for one date', () => {
  const markers = getRepCalendarMarkers(
    [session('done', '2026-10-27')],
    [plan('one', { dayKey: '2026-10-27' })],
    [],
    '2026-10-26',
    '2026-11-01',
    '2026-10-27',
  );
  assert.deepStrictEqual(markers.get('2026-10-27'), { completed: true, completedCount: 1, planned: true });
  assert.deepStrictEqual(markers.get('2026-10-26'), { completed: false, completedCount: 0, planned: false });
});

test('completed plan occurrences mark history only, including exact recurring legacy IDs', () => {
  const referenced = session('done', '2026-10-27', {
    planReference: { kind: 'one-off', sourceId: 'one', occurrenceDayKey: '2026-10-27' },
  });
  const legacyRecurring = session('legacy', '2026-10-27', { scheduledRepId: 'series' });
  const markers = getRepCalendarMarkers(
    [referenced, legacyRecurring],
    [plan('one')],
    [recurring('series')],
    '2026-10-27',
    '2026-10-27',
    '2026-10-27',
  );
  assert.deepStrictEqual(markers.get('2026-10-27'), { completed: true, completedCount: 2, planned: false });
});

test('calendar marker counts every loggable rep on a day for the heatmap', () => {
  const markers = getRepCalendarMarkers(
    [session('a', '2026-10-27'), session('b', '2026-10-27'), session('c', '2026-10-27'), session('d', '2026-10-28')],
    [],
    [],
    '2026-10-27',
    '2026-10-28',
    '2026-10-28',
  );
  assert.strictEqual(markers.get('2026-10-27')?.completedCount, 3);
  assert.strictEqual(markers.get('2026-10-28')?.completedCount, 1);
});

test('dashboard next plan combines one-offs and recurring occurrences and ignores completed and removed plans', () => {
  const tomorrow = '2026-10-28';
  const next = getDashboardNextPlan({
    plannedReps: [
      plan('past', { dayKey: '2026-10-26' }),
      plan('completed', { dayKey: '2026-10-27' }),
      plan('later', { dayKey: '2026-10-29', time: '08:00' }),
      plan('first', { dayKey: tomorrow, time: '11:00' }),
      plan('untimed', { dayKey: tomorrow }),
      plan('removed', { dayKey: tomorrow, deletedAt: 2_000, updatedAt: 2_000 }),
    ],
    scheduledReps: [recurring('series', { daysOfWeek: [4], hour: 9, minute: 0 })],
    sessions: [session('saved', '2026-10-27', {
      planReference: { kind: 'one-off', sourceId: 'completed', occurrenceDayKey: '2026-10-27' },
    })],
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(next?.planReference.sourceId, 'first');
  assert.strictEqual(next?.dayKey, tomorrow);
  assert.strictEqual(next?.time, '11:00');
});

test('dashboard next plan chooses the nearest recurring occurrence when it precedes one-offs', () => {
  const next = getDashboardNextPlan({
    plannedReps: [plan('tomorrow', { dayKey: '2026-10-28', time: '10:00' })],
    scheduledReps: [recurring('series', { daysOfWeek: [2], hour: 8, minute: 0 })],
    sessions: [],
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(next?.kind, 'recurring');
  assert.strictEqual(next?.dayKey, '2026-10-27');
});

test('dashboard next plan sees one-offs beyond the old horizon and only expands recurring plans to their next week', () => {
  const day31 = plan('day-31', { dayKey: '2026-11-27', time: '09:00' });
  const farYear = plan('far-year', { dayKey: '2045-10-27', time: '08:00' });
  const withoutRecurrence = getDashboardNextPlan({
    plannedReps: [farYear, day31],
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(withoutRecurrence?.planReference.sourceId, 'day-31');
  assert.strictEqual(withoutRecurrence?.dayKey, '2026-11-27');
  const farYearOnly = getDashboardNextPlan({ plannedReps: [farYear], todayDayKey: '2026-10-27' });
  assert.strictEqual(farYearOnly?.planReference.sourceId, 'far-year');
  assert.strictEqual(farYearOnly?.dayKey, '2045-10-27');

  const withCloserRecurrence = getDashboardNextPlan({
    plannedReps: [farYear, day31],
    scheduledReps: [recurring('series', { daysOfWeek: [4], hour: 8 })],
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(withCloserRecurrence?.kind, 'recurring');
  assert.strictEqual(withCloserRecurrence?.dayKey, '2026-10-29');

  const noIncompletePlan = getDashboardNextPlan({
    plannedReps: [
      plan('completed-far', { dayKey: '2045-10-27' }),
      plan('deleted-far', { dayKey: '2046-10-27', deletedAt: 3_000, updatedAt: 3_000 }),
    ],
    sessions: [session('saved-far', '2045-10-27', {
      planReference: { kind: 'one-off', sourceId: 'completed-far', occurrenceDayKey: '2045-10-27' },
    })],
    todayDayKey: '2026-10-27',
  });
  assert.strictEqual(noIncompletePlan, null);
  assert.strictEqual(getDashboardNextPlan({ todayDayKey: '2026-10-27' }), null);
});

test('dashboard keeps the next weekly occurrence after today\'s series occurrence is completed', () => {
  const today = '2026-10-27'; // Tuesday
  const next = getDashboardNextPlan({
    scheduledReps: [recurring('series', { daysOfWeek: [2], hour: 9, startsOnDayKey: '2026-10-06' })],
    sessions: [session('done', today, {
      planReference: { kind: 'recurring', sourceId: 'series', occurrenceDayKey: today },
    })],
    todayDayKey: today,
  });
  assert.strictEqual(next?.kind, 'recurring');
  assert.strictEqual(next?.dayKey, '2026-11-03');
});

test('a recurring series only projects from its recorded start day, never into earlier weeks', () => {
  const series = recurring('series', { daysOfWeek: [1], startsOnDayKey: '2026-10-19' });
  const beforeStart = buildRepCalendarSections({
    state: state([], [], [series]),
    selectedDayKey: '2026-10-12',
    scope: 'week',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-26',
  });
  assert.strictEqual(beforeStart[0].plannedEntries.length, 0);

  const startedWeek = buildRepCalendarSections({
    state: state([], [], [series]),
    selectedDayKey: '2026-10-19',
    scope: 'week',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-26',
  });
  assert.deepStrictEqual(startedWeek[0].plannedEntries.map(entry => entry.dayKey), ['2026-10-19']);
});

test('a legacy series with no recorded start never claims a past occurrence', () => {
  const result = buildRepCalendarSections({
    state: state([], [], [recurring('series', { daysOfWeek: [1] })]),
    selectedDayKey: '2026-10-12',
    scope: 'week',
    filters: unfiltered,
    showPlanned: true,
    todayDayKey: '2026-10-26',
  });
  assert.strictEqual(result[0].plannedEntries.length, 0);
});
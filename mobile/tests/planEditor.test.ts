import {
  buildPlannedRepFields,
  completePlanEditorSave,
  focusStopFromModeDepth,
  formatPlanFocusLabel,
  formatPlanTime,
  getDefaultPlanTime,
  getPlanEditorLocks,
  getPlanReminderContent,
  getPlanStartSetup,
  getPlanTiming,
  modeDepthFromFocusStop,
  validatePlanDraft,
  type PlanDraftValues,
} from '../src/shared/lib/planEditor';
import { createPlannedRep, editPlannedRep } from '../src/shared/lib/plannedReps';
import type { PlanCalendarEntry } from '../src/shared/lib/repsCalendar';
import type { PlannedRep } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const TODAY = '2026-10-27';
const NOW_MINUTES = 9 * 60 + 30;

function draft(overrides: Partial<PlanDraftValues> = {}): PlanDraftValues {
  return {
    goal: 'Read chapter 4',
    dayKey: '2026-10-28',
    time: '14:00',
    durationMinutes: 25,
    stop: 'Moderate',
    category: 'Study',
    predictedEscapeRoute: 'Phone',
    reminderEnabled: true,
    ...overrides,
  };
}

function context(original?: { dayKey: string; time?: string }) {
  return { todayDayKey: TODAY, nowMinutes: NOW_MINUTES, original };
}

test('validation requires a goal, a bounded goal length, and a positive whole duration', () => {
  assert.strictEqual(validatePlanDraft(draft({ goal: '   ' }), context()), 'goal-required');
  assert.strictEqual(validatePlanDraft(draft({ goal: 'x'.repeat(241) }), context()), 'goal-too-long');
  assert.strictEqual(validatePlanDraft(draft({ durationMinutes: 0 }), context()), 'invalid-duration');
  assert.strictEqual(validatePlanDraft(draft({ durationMinutes: 2.5 }), context()), 'invalid-duration');
  assert.strictEqual(validatePlanDraft(draft(), context()), null);
});

test('a new plan on a past date is rejected while today and later dates pass', () => {
  assert.strictEqual(validatePlanDraft(draft({ dayKey: '2026-10-26' }), context()), 'past-date');
  assert.strictEqual(validatePlanDraft(draft({ dayKey: TODAY, time: null }), context()), null);
  assert.strictEqual(validatePlanDraft(draft({ dayKey: '2026-10-28' }), context()), null);
});

test('an existing past plan can be edited in place, but moving it into the past is rejected', () => {
  const original = { dayKey: '2026-10-26', time: '14:00' };
  assert.strictEqual(
    validatePlanDraft(draft({ dayKey: '2026-10-26', time: '14:00', goal: 'Renamed' }), context(original)),
    null,
  );
  assert.strictEqual(
    validatePlanDraft(draft({ dayKey: '2026-10-25', time: '14:00' }), context(original)),
    'past-date',
  );
});

test('a timed plan earlier than now today is rejected, but Any time and unchanged times are accepted', () => {
  assert.strictEqual(validatePlanDraft(draft({ dayKey: TODAY, time: '08:00' }), context()), 'past-time');
  assert.strictEqual(validatePlanDraft(draft({ dayKey: TODAY, time: '10:00' }), context()), null);
  assert.strictEqual(validatePlanDraft(draft({ dayKey: TODAY, time: null }), context()), null);
  assert.strictEqual(
    validatePlanDraft(draft({ dayKey: TODAY, time: '08:00', goal: 'Edited' }), context({ dayKey: TODAY, time: '08:00' })),
    null,
  );
});

test('malformed day keys and clock times are rejected before any write', () => {
  assert.strictEqual(validatePlanDraft(draft({ dayKey: '2026-02-30' }), context()), 'invalid-date');
  assert.strictEqual(validatePlanDraft(draft({ time: '25:00' }), context()), 'invalid-time');
});

test('focus stops map to the exact stored mode and depth pairs and back', () => {
  assert.deepStrictEqual(modeDepthFromFocusStop('Shallow'), { mode: 'Light', depth: 'Shallow' });
  assert.deepStrictEqual(modeDepthFromFocusStop('Light'), { mode: 'Light', depth: 'Deep' });
  assert.deepStrictEqual(modeDepthFromFocusStop('Moderate'), { mode: 'Moderate', depth: 'Deep' });
  assert.deepStrictEqual(modeDepthFromFocusStop('Deep'), { mode: 'Intense', depth: 'Deep' });
  assert.strictEqual(focusStopFromModeDepth('Light', 'Shallow'), 'Shallow');
  assert.strictEqual(focusStopFromModeDepth('Light', 'Deep'), 'Light');
  assert.strictEqual(focusStopFromModeDepth('Moderate', 'Deep'), 'Moderate');
  assert.strictEqual(focusStopFromModeDepth('Intense', 'Deep'), 'Deep');
});

test('built plan fields trim text and omit empty optional values for an Any time plan', () => {
  const fields = buildPlannedRepFields(draft({
    goal: '  Read  ',
    category: '  Study ',
    time: null,
    predictedEscapeRoute: null,
    reminderEnabled: true,
  }));
  assert.strictEqual(fields.goal, 'Read');
  assert.strictEqual(fields.category, 'Study');
  assert.strictEqual(fields.time, undefined);
  assert.strictEqual(fields.predictedEscapeRoute, undefined);
  assert.strictEqual(fields.reminderEnabled, undefined, 'a reminder needs a start time');
});

test('editing with rebuilt fields clears optional values instead of keeping stale ones', () => {
  const created: PlannedRep = createPlannedRep({ id: 'plan-1', ...buildPlannedRepFields(draft()) }, 1_000);
  assert.strictEqual(created.time, '14:00');
  assert.strictEqual(created.reminderEnabled, true);
  const [edited] = editPlannedRep([created], 'plan-1', buildPlannedRepFields(draft({
    time: null,
    category: null,
    predictedEscapeRoute: null,
    reminderEnabled: false,
  })), 2_000);
  assert.ok(!('time' in edited), 'time is cleared to Any time');
  assert.ok(!('category' in edited));
  assert.ok(!('predictedEscapeRoute' in edited));
  assert.ok(!('reminderEnabled' in edited));
  assert.strictEqual(edited.goal, 'Read chapter 4');
  assert.strictEqual(edited.createdAt, 1_000);
});

test('timing classifies a plan as past, today, or future from local day keys', () => {
  assert.strictEqual(getPlanTiming('2026-10-26', TODAY), 'past');
  assert.strictEqual(getPlanTiming(TODAY, TODAY), 'today');
  assert.strictEqual(getPlanTiming('2026-10-28', TODAY), 'future');
});

function oneOffEntry(overrides: Partial<PlanCalendarEntry> = {}): PlanCalendarEntry {
  return {
    kind: 'one-off',
    dayKey: '2026-10-27',
    time: '14:00',
    goal: 'Read chapter 4',
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    category: 'Study',
    planReference: { kind: 'one-off', sourceId: 'plan-1', occurrenceDayKey: '2026-10-27' },
    plannedRep: {
      id: 'plan-1',
      dayKey: '2026-10-27',
      time: '14:00',
      goal: 'Read chapter 4',
      durationMinutes: 25,
      mode: 'Moderate',
      depth: 'Deep',
      category: 'Study',
      predictedEscapeRoute: 'Phone',
      createdAt: 1,
      updatedAt: 1,
    },
    completed: false,
    savedSession: null,
    ...overrides,
  };
}

test('starting a one-off plan carries its dated occurrence reference and prefilled setup', () => {
  const setup = getPlanStartSetup(oneOffEntry());
  assert.strictEqual(setup.goal, 'Read chapter 4');
  assert.strictEqual(setup.type, 'Focus');
  assert.strictEqual(setup.mode, 'Moderate');
  assert.strictEqual(setup.depth, 'Deep');
  assert.strictEqual(setup.durationMinutes, 25);
  assert.strictEqual(setup.category, 'Study');
  assert.strictEqual(setup.predictedEscapeRoute, 'Phone');
  assert.strictEqual(setup.scheduledRepId, undefined, 'one-off plans never borrow a recurring template id');
  assert.deepStrictEqual(setup.planReference, { kind: 'one-off', sourceId: 'plan-1', occurrenceDayKey: '2026-10-27' });
});

test('a past recurring occurrence starts on its own dated occurrence with the template id', () => {
  const setup = getPlanStartSetup(oneOffEntry({
    kind: 'recurring',
    dayKey: '2026-10-26',
    time: '09:00',
    goal: '',
    durationMinutes: 30,
    mode: 'Intense',
    depth: 'Deep',
    category: undefined,
    planReference: { kind: 'recurring', sourceId: 'series-1', occurrenceDayKey: '2026-10-26' },
    plannedRep: undefined,
  }));
  assert.strictEqual(setup.goal, 'Focus rep');
  assert.strictEqual(setup.mode, 'Intense');
  assert.strictEqual(setup.durationMinutes, 30);
  assert.strictEqual(setup.scheduledRepId, 'series-1');
  assert.deepStrictEqual(setup.planReference, { kind: 'recurring', sourceId: 'series-1', occurrenceDayKey: '2026-10-26' });
  assert.strictEqual(setup.predictedEscapeRoute, undefined);
});

test('a recurring occurrence carries the series template escape route into start setup', () => {
  const setup = getPlanStartSetup(oneOffEntry({
    kind: 'recurring',
    dayKey: '2026-10-26',
    time: '09:00',
    goal: 'Morning writing',
    planReference: { kind: 'recurring', sourceId: 'series-1', occurrenceDayKey: '2026-10-26' },
    plannedRep: undefined,
    scheduledRep: {
      id: 'series-1',
      hour: 9,
      minute: 0,
      daysOfWeek: [1],
      durationMinutes: 30,
      mode: 'Intense',
      depth: 'Deep',
      escapeRoute: 'Email',
      enabled: true,
    },
  }));
  assert.strictEqual(setup.scheduledRepId, 'series-1');
  assert.strictEqual(setup.predictedEscapeRoute, 'Email');
});

test('the plan reminder copy names the duration and mode the same way the recurring reminder does', () => {
  const withGoal = getPlanReminderContent({
    goal: 'Read chapter 4', durationMinutes: 25, mode: 'Intense', depth: 'Deep',
  });
  assert.strictEqual(withGoal.title, 'Read chapter 4: 25-min Deep Work rep');
  assert.match(withGoal.body, /25-min Deep Work rep starts now/);
  const shallow = getPlanReminderContent({
    goal: '', durationMinutes: 15, mode: 'Light', depth: 'Shallow',
  });
  assert.strictEqual(shallow.title, '15-min Shallow rep');
});

test('plan times read as local 12-hour clock labels and untimed plans read as Any time', () => {
  assert.strictEqual(formatPlanTime('00:05'), '12:05 AM');
  assert.strictEqual(formatPlanTime('09:00'), '9:00 AM');
  assert.strictEqual(formatPlanTime('12:30'), '12:30 PM');
  assert.strictEqual(formatPlanTime('23:59'), '11:59 PM');
});

test('the default start time for a new plan is the next full hour today, or 9:00 on a later day', () => {
  assert.strictEqual(getDefaultPlanTime('2026-10-27', TODAY, 9 * 60 + 30), '10:00');
  assert.strictEqual(getDefaultPlanTime('2026-10-27', TODAY, 9 * 60), '10:00');
  assert.strictEqual(getDefaultPlanTime('2026-10-28', TODAY, 9 * 60 + 30), '09:00');
});

test('the plan focus label names the same focus stop the editor shows', () => {
  assert.strictEqual(formatPlanFocusLabel('Light', 'Shallow'), 'Focus / Shallow');
  assert.strictEqual(formatPlanFocusLabel('Intense', 'Deep'), 'Focus / Deep');
  assert.strictEqual(formatPlanFocusLabel('Moderate', 'Deep'), 'Focus / Moderate');
});

function deferredResult<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(next => { resolve = next; });
  return { promise, resolve };
}

// TEM-274 editor defect: the lock is one pure decision, so every control reads the same answer.
test('while a Plan Rep save is pending every mutating control is locked, and all of them unlock when it settles', () => {
  const locked = getPlanEditorLocks(true);
  assert.deepStrictEqual(Object.keys(locked).sort(), [
    'cancel', 'category', 'date', 'depth', 'duration', 'goal', 'intensity', 'manageCategories', 'reminder', 'remove', 'route', 'save', 'time',
  ]);
  assert.ok(Object.values(locked).every(isLocked => isLocked === true));
  assert.ok(Object.values(getPlanEditorLocks(false)).every(isLocked => isLocked === false));
});

// TEM-274 editor defect: the editor closes only for the draft that was saved.
test('a completed Plan Rep save closes the editor once, for the draft it was started from', async () => {
  let closed = 0;
  const saved = await completePlanEditorSave({
    save: async () => true,
    isSameDraftOpen: () => true,
    isOperationCurrent: () => true,
    onSaved: () => { closed += 1; },
  });
  assert.strictEqual(saved, true);
  assert.strictEqual(closed, 1);
});

test('a Save that finishes after another draft replaced its draft reports not saved and closes nothing', async () => {
  let draftStillOpen = true;
  let closed = 0;
  const finish = deferredResult<boolean>();
  const completion = completePlanEditorSave({
    save: () => finish.promise,
    isSameDraftOpen: () => draftStillOpen,
    isOperationCurrent: () => true,
    onSaved: () => { closed += 1; },
  });
  draftStillOpen = false;
  finish.resolve(true);
  assert.strictEqual(await completion, false);
  assert.strictEqual(closed, 0);
});

test('a Save that finishes after an account boundary closes nothing, even when the same draft is still open', async () => {
  let closed = 0;
  const saved = await completePlanEditorSave({
    save: async () => true,
    isSameDraftOpen: () => true,
    isOperationCurrent: () => false,
    onSaved: () => { closed += 1; },
  });
  assert.strictEqual(saved, false);
  assert.strictEqual(closed, 0);
});

test('a rejected Save keeps the editor open and never reports success', async () => {
  let closed = 0;
  const saved = await completePlanEditorSave({
    save: async () => false,
    isSameDraftOpen: () => true,
    isOperationCurrent: () => true,
    onSaved: () => { closed += 1; },
  });
  assert.strictEqual(saved, false);
  assert.strictEqual(closed, 0);
});

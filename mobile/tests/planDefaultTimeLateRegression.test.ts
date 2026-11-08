import { getDefaultPlanTime, getPlanReminderTimingNotice, validatePlanDraft, type PlanDraftValues } from '../src/shared/lib/planEditor';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const today = '2026-10-27';
const draft: PlanDraftValues = {
  goal: 'Read', dayKey: today, time: null, durationMinutes: 25,
  stop: 'Moderate', category: null, predictedEscapeRoute: null, reminderEnabled: false,
};

test('late today defaults to a non-past time that validation accepts', () => {
  for (const [nowMinutes, expected] of [[1380, '23:01'], [1381, '23:02'], [1439, '23:59']] as const) {
    const time = getDefaultPlanTime(today, today, nowMinutes);
    assert.strictEqual(time, expected);
    assert.strictEqual(validatePlanDraft({ ...draft, time }, { todayDayKey: today, nowMinutes }), null);
    assert.strictEqual(validatePlanDraft(draft, { todayDayKey: today, nowMinutes }), null);
  }
});

test('daytime and future dates retain their defaults and validation rules', () => {
  const nowMinutes = 570;
  assert.strictEqual(getDefaultPlanTime(today, today, nowMinutes), '10:00');
  assert.strictEqual(getDefaultPlanTime('2026-10-28', today, 1439), '09:00');
  assert.strictEqual(validatePlanDraft({ ...draft, time: '09:00' }, { todayDayKey: today, nowMinutes }), 'past-time');
  assert.strictEqual(validatePlanDraft({ ...draft, dayKey: '2026-10-28', time: '09:00' }, { todayDayKey: today, nowMinutes: 1439 }), null);
});

test('an enabled reminder at or before the current minute explains it will not fire', () => {
  assert.match(getPlanReminderTimingNotice(today, '23:59', today, 1439) ?? '', /will not fire/i);
  assert.match(getPlanReminderTimingNotice(today, '23:58', today, 1439) ?? '', /will not fire/i);
  assert.strictEqual(getPlanReminderTimingNotice(today, '23:59', today, 1438), null);
  assert.strictEqual(getPlanReminderTimingNotice('2026-10-28', '09:00', today, 1439), null);
  assert.strictEqual(getPlanReminderTimingNotice(today, null, today, 1439), null);
});

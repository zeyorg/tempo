import assert from 'assert';
import {
  DEFAULT_REMINDER_TIME,
  WEEKLY_TARGET_OPTIONS,
  effectiveWeeklyTarget,
  formatReminderTime,
  formatWeeklyTarget,
  isValidReminderTimeInput,
  parseReminderTime,
  reminderTimeChanged,
  reminderTimeOrDefault,
  serializeReminderTime,
  weeklyTargetChanged,
} from '../src/shared/lib/trainingSchedule';

declare const test: (name: string, fn: () => void) => void;

test('an unset training time is the 9:00 morning nudge the scheduler already uses', () => {
  assert.deepStrictEqual(DEFAULT_REMINDER_TIME, { hour: 9, minute: 0 });
  assert.deepStrictEqual(reminderTimeOrDefault(undefined), { hour: 9, minute: 0 });
  // An unreadable stored value falls back the same way the scheduler does.
  assert.deepStrictEqual(reminderTimeOrDefault('not a time'), { hour: 9, minute: 0 });
  assert.strictEqual(formatReminderTime(undefined), '9:00 AM');
});

test('a stored HH:MM training time formats in 12-hour form', () => {
  assert.deepStrictEqual(parseReminderTime('18:30'), { hour: 18, minute: 30 });
  assert.strictEqual(formatReminderTime('18:30'), '6:30 PM');
  assert.strictEqual(formatReminderTime('00:05'), '12:05 AM', 'the midnight hour is 12 AM');
  assert.strictEqual(formatReminderTime('12:00'), '12:00 PM', 'the noon hour is 12 PM');
  assert.strictEqual(formatReminderTime('23:45'), '11:45 PM');
});

test('malformed or out-of-range stored training times do not parse', () => {
  for (const value of ['24:00', '12:60', '9', 'abc', '']) {
    assert.strictEqual(parseReminderTime(value), null, `"${value}" is rejected`);
  }
  assert.strictEqual(parseReminderTime(undefined), null);
});

test('serializing writes zero-padded HH:MM that parses back to the same time', () => {
  assert.strictEqual(serializeReminderTime({ hour: 6, minute: 5 }), '06:05');
  assert.deepStrictEqual(parseReminderTime(serializeReminderTime({ hour: 21, minute: 15 })), { hour: 21, minute: 15 });
});

test('a typed web training time must be two-digit HH:MM on 15-minute steps', () => {
  assert.strictEqual(isValidReminderTimeInput('18:30'), true);
  assert.strictEqual(isValidReminderTimeInput('00:00'), true);
  assert.strictEqual(isValidReminderTimeInput('18:20'), false, 'minutes must land on a 15-minute step');
  assert.strictEqual(isValidReminderTimeInput('9:00'), false, 'the hour needs two digits');
  assert.strictEqual(isValidReminderTimeInput('24:00'), false);
  assert.strictEqual(isValidReminderTimeInput('1830'), false);
});

test('choosing the default time is not a change, so nothing is rescheduled for it', () => {
  assert.strictEqual(reminderTimeChanged(undefined, { hour: 9, minute: 0 }), false);
  assert.strictEqual(reminderTimeChanged('09:00', { hour: 9, minute: 0 }), false);
  assert.strictEqual(reminderTimeChanged('09:00', { hour: 9, minute: 15 }), true);
  assert.strictEqual(reminderTimeChanged(undefined, { hour: 18, minute: 30 }), true);
});

test('the weekly target offers 1 to 7 days and labels them the way onboarding does', () => {
  assert.deepStrictEqual([...WEEKLY_TARGET_OPTIONS], [1, 2, 3, 4, 5, 6, 7]);
  assert.strictEqual(formatWeeklyTarget(1), '1× / week');
  assert.strictEqual(formatWeeklyTarget(3), '3× / week');
  assert.strictEqual(formatWeeklyTarget(7), 'Daily');
});

test('an unset or out-of-range weekly target reads as the onboarding default, clamped to 1-7', () => {
  assert.strictEqual(effectiveWeeklyTarget(undefined), 3);
  assert.strictEqual(effectiveWeeklyTarget(5), 5);
  assert.strictEqual(effectiveWeeklyTarget(9), 7);
  assert.strictEqual(effectiveWeeklyTarget(0), 1);
});

test('a weekly target change is detected against the effective value only', () => {
  assert.strictEqual(weeklyTargetChanged(undefined, 3), false, 'unset reads as 3, so 3 is not a change');
  assert.strictEqual(weeklyTargetChanged(3, 3), false);
  assert.strictEqual(weeklyTargetChanged(3, 5), true);
  assert.strictEqual(weeklyTargetChanged(undefined, 1), true);
});

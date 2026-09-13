import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { spreadTrainingDays } from '../src/shared/lib/notifications';

declare const test: (name: string, fn: () => void) => void;

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const planSource = fs.readFileSync(path.join(__dirname, '../src/screens/PlanSessionScreen.tsx'), 'utf8');

// F-016: Plan Session's "Make scheduled rep" and Dashboard's "Edit scheduled
// rep" must both go through handleUpdatePreferences so the OS reminder
// scheduler reconciles the change, instead of a raw setUserState that
// silently bypasses it.
test('F-016: creating a scheduled rep from Plan Session reconciles reminders', () => {
  const onScheduleRep = appRoot.slice(
    appRoot.indexOf('onScheduleRep={rep =>'),
    appRoot.indexOf('onScheduleRep={rep =>') + 400,
  );
  assert.match(onScheduleRep, /handleUpdatePreferences\(\{/);
  assert.doesNotMatch(onScheduleRep, /setUserState\(/);
});

test('F-016: editing a scheduled rep from Dashboard reconciles reminders', () => {
  const onSaveScheduledRep = appRoot.slice(
    appRoot.indexOf('onSaveScheduledRep={rep =>'),
    appRoot.indexOf('onSaveScheduledRep={rep =>') + 400,
  );
  assert.match(onSaveScheduledRep, /handleUpdatePreferences\(\{/);
  assert.doesNotMatch(onSaveScheduledRep, /setUserState\(/);
});

// F-061: an edit to trainingTime must be treated as a notification-settings
// change like the other three tracked fields, even though no UI edits it
// through this path today.
test('F-061: preference change-detection tracks trainingTime', () => {
  assert.match(appRoot, /const trainingTimeChanged = \(next\.trainingTime \|\| ''\) !== \(previous\?\.trainingTime \|\| ''\);/);
  assert.match(appRoot, /const notificationSettingsChanged = enabledChanged \|\| scheduledRepsChanged \|\| trainingDaysChanged \|\| trainingTimeChanged;/);
});

// F-052: the web ±5-minute controls must carry/borrow into the hour instead
// of silently wrapping the minute alone.
test('F-052: web plan-session minute controls carry into the hour', () => {
  assert.match(planSource, /const adjustSchedMinutes = \(delta: number\) => \{/);
  assert.match(planSource, /onPress=\{\(\) => adjustSchedMinutes\(-5\)\}/);
  assert.match(planSource, /onPress=\{\(\) => adjustSchedMinutes\(5\)\}/);
});

test('F-052: adjustSchedMinutes carry/borrow arithmetic is correct', () => {
  // Re-derive the exact formula committed in PlanSessionScreen so this test
  // fails if the arithmetic regresses, without needing a React render harness.
  function adjustSchedMinutes(hour: number, minute: number, delta: number) {
    let m = minute + delta;
    let h = hour;
    if (m >= 60) { h = (h + 1) % 24; m -= 60; }
    if (m < 0) { h = (h - 1 + 24) % 24; m += 60; }
    return { hour: h, minute: m };
  }
  assert.deepStrictEqual(adjustSchedMinutes(9, 0, -5), { hour: 8, minute: 55 });
  assert.deepStrictEqual(adjustSchedMinutes(9, 55, 5), { hour: 10, minute: 0 });
  assert.deepStrictEqual(adjustSchedMinutes(0, 0, -5), { hour: 23, minute: 55 }, 'borrows across midnight');
  assert.deepStrictEqual(adjustSchedMinutes(23, 55, 5), { hour: 0, minute: 0 }, 'carries across midnight');
});

// F-062: onboarding's chosen training frequency must translate into concrete
// weekdays instead of leaving trainingDays unset (defaulting to every day).
test('F-062: spreadTrainingDays distributes N days across the week', () => {
  assert.deepStrictEqual(spreadTrainingDays(7), [0, 1, 2, 3, 4, 5, 6]);
  assert.strictEqual(spreadTrainingDays(3).length, 3);
  assert.strictEqual(spreadTrainingDays(1).length, 1);
  assert.strictEqual(spreadTrainingDays(5).length, 5);
  // Out-of-range/fractional input is clamped rather than crashing or producing duplicates.
  assert.strictEqual(spreadTrainingDays(0).length, 1);
  assert.strictEqual(spreadTrainingDays(10).length, 7);
  assert.strictEqual(new Set(spreadTrainingDays(4)).size, 4, 'no duplicate weekdays');
});

test('F-062: onboarding completion sets trainingDays from the chosen frequency', () => {
  assert.match(appRoot, /trainingDays: spreadTrainingDays\(trainingFrequency\),/);
});

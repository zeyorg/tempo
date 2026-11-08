import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { adjustClockTime } from '../src/shared/lib/dateTime';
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
  assert.match(appRoot, /const trainingTimeChanged = \(nextWithHistory\.trainingTime \|\| ''\) !== \(previous\?\.trainingTime \|\| ''\);/);
  assert.match(appRoot, /const notificationSettingsChanged = enabledChanged \|\| scheduledRepsChanged \|\| trainingDaysChanged \|\| trainingTimeChanged(?: \|\| morningReminderChanged)?;/);
});

// F-052: the web ±5-minute controls must carry/borrow into the hour instead
// of silently wrapping the minute alone, and must do so as a single atomic
// setState update -- not two separate setState calls nested inside each
// other, which is not safe under React Strict Mode's double-invocation of
// updater functions (a nested call would fire twice, double-applying the
// hour carry/borrow).
test('F-052: web plan-session minute controls call the pure adjustClockTime helper through one atomic setSchedTime update', () => {
  assert.match(planSource, /import \{ adjustClockTime, ClockTime, formatDurationLabel \} from '\.\.\/shared\/lib\/dateTime';/);
  assert.match(planSource, /const \[schedTime, setSchedTime\] = useState<ClockTime>\(\{ hour: 9, minute: 0 \}\);/);
  assert.match(planSource, /const adjustSchedMinutes = \(delta: number\) => setSchedTime\(prev => adjustClockTime\(prev, delta\)\);/);
  assert.match(planSource, /onPress=\{\(\) => adjustSchedMinutes\(-5\)\}/);
  assert.match(planSource, /onPress=\{\(\) => adjustSchedMinutes\(5\)\}/);
  // No nested setState call may appear inside adjustSchedMinutes's body.
  const fnStart = planSource.indexOf('const adjustSchedMinutes = (delta: number) =>');
  const fnEnd = planSource.indexOf(';', fnStart) + 1;
  assert.doesNotMatch(planSource.slice(fnStart, fnEnd), /setSchedHour|setSchedMinute/);
});

test('F-052: adjustClockTime carry/borrow arithmetic is correct, including under repeated (Strict-Mode-style) invocation', () => {
  assert.deepStrictEqual(adjustClockTime({ hour: 9, minute: 0 }, -5), { hour: 8, minute: 55 });
  assert.deepStrictEqual(adjustClockTime({ hour: 9, minute: 55 }, 5), { hour: 10, minute: 0 });
  assert.deepStrictEqual(adjustClockTime({ hour: 0, minute: 0 }, -5), { hour: 23, minute: 55 }, 'borrows across midnight');
  assert.deepStrictEqual(adjustClockTime({ hour: 23, minute: 55 }, 5), { hour: 0, minute: 0 }, 'carries across midnight');
  // Pure: calling it twice with the same input (as React Strict Mode does to
  // an updater function to detect impurities) must return the same result
  // both times and never mutate the input object.
  const input = { hour: 9, minute: 0 };
  const first = adjustClockTime(input, -5);
  const second = adjustClockTime(input, -5);
  assert.deepStrictEqual(first, second);
  assert.deepStrictEqual(input, { hour: 9, minute: 0 }, 'input is not mutated');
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

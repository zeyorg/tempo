import fs from 'fs';
import path from 'path';
import {
  cancelDurationPicker,
  confirmDurationPicker,
  getDurationMinuteOptions,
  openDurationPicker,
  setDurationPickerHours,
  setDurationPickerMinutes,
  snapDurationMinutes,
  splitDurationMinutes,
} from '../src/shared/lib/durationPicker';
import { formatDurationLabel } from '../src/shared/lib/dateTime';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('duration picker normalizes values into five-minute hours and minutes', () => {
  assert.deepStrictEqual(splitDurationMinutes(5), { hours: 0, minutes: 5 });
  assert.deepStrictEqual(splitDurationMinutes(75), { hours: 1, minutes: 15 });
  assert.deepStrictEqual(splitDurationMinutes(180), { hours: 3, minutes: 0 });
  assert.strictEqual(snapDurationMinutes(17), 15);
  assert.strictEqual(snapDurationMinutes(18), 20);
  assert.strictEqual(snapDurationMinutes(1), 5);
  assert.strictEqual(snapDurationMinutes(999), 180);
});

test('duration picker preserves cancel state and constrains the three-hour maximum', () => {
  const opened = openDurationPicker(17);
  const changed = setDurationPickerMinutes(setDurationPickerHours(opened, 1), 15);
  assert.strictEqual(confirmDurationPicker(changed), 75);
  assert.strictEqual(cancelDurationPicker(changed), 17);

  const maximum = setDurationPickerHours(changed, 3);
  assert.deepStrictEqual(getDurationMinuteOptions(maximum.hours), [0]);
  assert.strictEqual(confirmDurationPicker(maximum), 180);
  assert.deepStrictEqual(setDurationPickerMinutes(maximum, 55), maximum);
});

test('duration picker preserves an untouched legacy duration but commits a wheel change', () => {
  const legacy = openDurationPicker(7);

  assert.strictEqual(legacy.hasChanged, false);
  assert.deepStrictEqual({ hours: legacy.hours, minutes: legacy.minutes }, { hours: 0, minutes: 5 });
  assert.strictEqual(confirmDurationPicker(legacy), 7);
  assert.strictEqual(formatDurationLabel(confirmDurationPicker(legacy)), '7m');

  const changed = setDurationPickerMinutes(legacy, 10);
  assert.strictEqual(changed.hasChanged, true);
  assert.strictEqual(confirmDurationPicker(changed), 10);

  const subFive = openDurationPicker(3);
  assert.strictEqual(confirmDurationPicker(subFive), 3);
});

test('long duration labels use explicit hours and minutes rather than decimals', () => {
  assert.strictEqual(formatDurationLabel(45), '45m');
  assert.strictEqual(formatDurationLabel(60), '1h');
  assert.strictEqual(formatDurationLabel(75), '1h 15m');
  assert.strictEqual(formatDurationLabel(90), '1h 30m');
  assert.strictEqual(formatDurationLabel(150), '2h 30m');
});

test('focus duration entry uses the picker while Reset retains text entry', () => {
  const source = (file: string) => fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', file), 'utf8');
  assert.match(source('PlanSessionScreen.tsx'), /DurationPickerSheet/);
  assert.match(source('DashboardScreen.tsx'), /DurationPickerSheet/);
  assert.match(source('SettingsScreen.tsx'), /DurationPickerSheet/);
  assert.match(source('RecoveryScreen.tsx'), /TextInputSheet/);
  assert.doesNotMatch(source('RecoveryScreen.tsx'), /DurationPickerSheet/);
});

test('iOS duration entry uses labelled SwiftUI wheels with intrinsic height', () => {
  const controls = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'shared', 'components', 'DurationPickerWheels.ios.tsx'),
    'utf8',
  );
  assert.match(controls, /from '@expo\/ui\/swift-ui'/);
  assert.strictEqual(controls.match(/pickerStyle\('wheel'\)/g)?.length, 2);
  assert.match(controls, /label="Hours"/);
  assert.match(controls, /label="Minutes"/);
  assert.match(controls, /matchContents=\{\{ vertical: true \}\}/);
  assert.doesNotMatch(controls, /height:/);
});

test('Android and web duration entry uses accessible native picker controls', () => {
  const controls = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'shared', 'components', 'DurationPickerWheels.tsx'),
    'utf8',
  );
  assert.match(controls, /from '@react-native-picker\/picker'/);
  assert.match(controls, /accessibilityLabel="Hours"/);
  assert.match(controls, /accessibilityLabel="Minutes"/);
  assert.strictEqual(controls.match(/Number\(value\)/g)?.length, 2);
});

test('Home owns the first-run picker at the full-screen dashboard root', () => {
  const dashboard = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'DashboardScreen.tsx'), 'utf8');
  const firstRunBanner = dashboard.slice(dashboard.indexOf('function FirstRunBanner'), dashboard.indexOf('const dashboardStyles'));
  assert.doesNotMatch(firstRunBanner, /<DurationPickerSheet/);
  assert.match(dashboard, /visible=\{firstRunCustomDurationOpen\}/);
});

test('duration picker presents above page-sheet modals instead of relying on local z-index', () => {
  const sheet = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'shared', 'components', 'DurationPickerSheet.tsx'),
    'utf8',
  );
  const draggableSheet = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'shared', 'components', 'DraggableSheet.tsx'),
    'utf8',
  );
  assert.match(sheet, /presentInModal/);
  assert.match(draggableSheet, /Platform\.OS === 'ios' \|\| presentInModal/);
});

test('progression surfaces share the explicit hours-and-minutes formatter', () => {
  const source = (file: string) => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
  for (const file of [
    'app/AppRoot.tsx',
    'screens/AnalyticsScreen.tsx',
    'shared/components/LevelProgressionSheet.tsx',
    'shared/components/LevelUpCelebration.tsx',
    'shared/components/StaminaRing.tsx',
  ]) {
    assert.match(source(file), /formatDurationLabel/, `${file} still renders raw minute targets`);
  }

  const analytics = source('screens/AnalyticsScreen.tsx');
  assert.match(analytics, /formatDurationLabel\(stamina\.currentDurationTarget\).*range\. Open level progression/);
  assert.doesNotMatch(analytics, /stamina\.currentDurationTarget\} minute target/);
});

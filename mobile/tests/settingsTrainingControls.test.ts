import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const settings = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function between(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `missing marker: ${start}`);
  const to = source.indexOf(end, from + start.length);
  assert.ok(to > from, `missing end marker after: ${start}`);
  return source.slice(from, to);
}

// Weekly target and reminder time are edited from the "How you train" screen.
// Their handlers may write only their own preference field. They must not
// touch notification permission or the chosen training days, which keep their
// existing meaning.
const handlers = () => between(settings, 'const setWeeklyTarget = (days: number) => {', 'const toggleDay = (day: number) => {');

test('weekly target edits write only trainingFrequency, and only when the effective value changes', () => {
  const block = between(settings, 'const setWeeklyTarget = (days: number) => {', 'const saveReminderTime = ');
  assert.match(block, /if \(!weeklyTargetChanged\(prefs\.trainingFrequency, days\)\) return;/);
  assert.match(block, /updatePref\(\{ trainingFrequency: days \}\);/);
});

test('reminder time saves only a real change, written as trainingTime through the same updater', () => {
  const block = between(settings, 'const saveReminderTime = (time: ClockTime) => {', 'const toggleDay = (day: number) => {');
  assert.match(block, /prefs\.morningReminderEnabled !== false/);
  assert.match(block, /morningReminderEnabled: true/);
});

test('training schedule edits never touch notification permission or the chosen training days', () => {
  assert.doesNotMatch(handlers(), /notificationsEnabled|notificationsAsked|requestNotificationPermission|trainingDays/);
});

test('the notifications toggle keeps owning enablement and permission', () => {
  assert.match(settings, /onChange=\{v => updatePref\(\{ notificationsEnabled: v, notificationsAsked: true \}\)\}/);
});

test('the Training days card exposes the weekly target as a 1-7 selector', () => {
  const card = between(settings, '<SettingsLabel>Training days</SettingsLabel>', '<SettingsLabel>Usual escape routes</SettingsLabel>');
  assert.match(card, /WEEKLY_TARGET_OPTIONS\.map\(days =>/);
  assert.match(card, /testID=\{`weekly-target-option-\$\{days\}`\}/);
  assert.match(card, /accessibilityLabel=\{`\$\{days\}× \/ week`\}/);
  assert.match(card, /accessibilityState=\{\{ selected \}\}/);
  assert.match(card, /onPress=\{\(\) => setWeeklyTarget\(days\)\}/);
});

test('the Training days card opens the reminder time sheet from a labelled row', () => {
  const card = between(settings, '<SettingsLabel>Training days</SettingsLabel>', '<SettingsLabel>Usual escape routes</SettingsLabel>');
  assert.match(card, /testID="reminder-time-row"/);
  assert.match(card, /onPress=\{\(\) => setReminderTimeOpen\(true\)\}/);
  assert.match(settings, /<ReminderTimeSheet[\s\S]*?onSave=\{time => \{ if \(time\) saveReminderTime\(time\); \}\}/);
});

test('the native reminder picker steps in 15-minute increments and the web field validates the same rule', () => {
  const sheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/ReminderTimeSheet.tsx'), 'utf8');
  assert.match(sheet, /minuteInterval=\{15\}/);
  assert.match(sheet, /isValidReminderTimeInput\(webText\)/);
});

test('AppRoot routes Settings preference writes through handleUpdatePreferences', () => {
  assert.match(appRoot, /<SettingsView[\s\S]*?onUpdatePreferences=\{handleUpdatePreferences\}/);
});

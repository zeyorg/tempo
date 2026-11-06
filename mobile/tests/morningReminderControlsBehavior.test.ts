import fs from 'fs';
import path from 'path';
import assert from 'assert';
import ts from 'typescript';
import { formatReminderTime } from '../src/shared/lib/trainingSchedule';

const React = require('react');
const settings = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
const onboarding = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');

function compile(source: string, names: string[], values: unknown[]) {
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...names, js)(...values);
}

function settingsControls(prefs: Record<string, unknown>, updates: Record<string, unknown>[]) {
  const start = settings.indexOf('        <MotionPressable\n          testID="reminder-time-row"');
  const end = settings.indexOf('      </Card>', start);
  assert.ok(start >= 0 && end > start);
  const jsx = settings.slice(start, end);
  const names = ['React', 'prefs', 'updatePref', 'setReminderTimeOpen', 'formatReminderTime', 'MotionPressable', 'Text', 'View', 'ChevronRight', 'Toggle', 'COLORS'];
  const values = [React, prefs, (patch: Record<string, unknown>) => updates.push({ ...prefs, ...patch }), () => {}, () => '9:00 AM', 'button', 'span', 'div', 'i', 'toggle', { inkSoft: '#000' }];
  return compile(`return <>${jsx}</>;`, names, values);
}

function nodes(element: any): any[] {
  if (!element || typeof element !== 'object') return [];
  return [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
}

test('settings morning reminder can be disabled and enabled without changing other preferences', () => {
  const prefs = { trainingTime: '09:00', notificationsEnabled: true, idleReminderEnabled: true };
  const updates: Record<string, unknown>[] = [];
  let tree = settingsControls(prefs, updates);
  let toggle = nodes(tree).find(node => node.props.label === 'Morning training reminder');
  assert.ok(toggle, 'morning reminder switch exists');
  assert.equal(toggle.props.value, true, 'legacy preference defaults to enabled');
  toggle.props.onChange(false);
  assert.deepEqual(updates[0], { ...prefs, morningReminderEnabled: false });
  tree = settingsControls(updates[0], updates);
  toggle = nodes(tree).find(node => node.props.label === 'Morning training reminder');
  assert.equal(toggle.props.value, false);
  const row = nodes(tree).find(node => node.props.testID === 'reminder-time-row');
  assert.match(row.props.accessibilityLabel, /off/i);
  assert.doesNotMatch(row.props.accessibilityLabel, /9:00/);
  toggle.props.onChange(true);
  assert.deepEqual(updates[1], { ...prefs, morningReminderEnabled: true });
});

test('onboarding names the morning-only choice and explains other nudges remain', () => {
  const start = onboarding.indexOf('function TrainingTimeRow(');
  const end = onboarding.indexOf('\nfunction ', start + 1);
  assert.ok(start >= 0 && end > start);
  const row = compile(`${onboarding.slice(start, end)}\nreturn TrainingTimeRow;`, ['React', 'MotionPressable', 'Text', 'ChevronRight', 'COLORS', 'formatTrainingTime'], [React, 'button', 'span', 'i', { inkSoft: '#000' }, () => '9:00 AM']);
  const rendered = row({ value: null, onPress: () => {} });
  assert.match(rendered.props.accessibilityLabel, /no morning training reminder/i);
  const sheetStart = onboarding.indexOf('        <MotionPressable\n          testID="reminder-picker-no-reminder"');
  const sheetEnd = onboarding.indexOf('        <View className="my-3 h-px bg-rule"', sheetStart);
  assert.ok(sheetStart >= 0 && sheetEnd > sheetStart);
  const choice = compile(`return <>${onboarding.slice(sheetStart, sheetEnd)}</>;`, ['React', 'MotionPressable', 'Text', 'View', 'Check', 'noReminder', 'setNoReminder', 'EMBER'], [React, 'button', 'span', 'div', 'i', true, () => {}, '#000']);
  const button = nodes(choice).find(node => node.props.testID === 'reminder-picker-no-reminder');
  assert.match(button.props.accessibilityLabel, /no morning training reminder/i);
  assert.match(JSON.stringify(choice), /other nudges/i);
});

test('an untouched onboarding reminder displays the scheduler default', () => {
  const start = onboarding.indexOf('function TrainingTimeRow(');
  const end = onboarding.indexOf('\nfunction ', start + 1);
  const formatStart = onboarding.indexOf('function formatTrainingTime(');
  const formatEnd = onboarding.indexOf('\nfunction ', formatStart + 1);
  const formatTrainingTime = compile(`${onboarding.slice(formatStart, formatEnd)}\nreturn formatTrainingTime;`, ['formatReminderTime'], [formatReminderTime]);
  const row = compile(`${onboarding.slice(start, end)}\nreturn TrainingTimeRow;`, ['React', 'MotionPressable', 'Text', 'ChevronRight', 'COLORS', 'formatTrainingTime'], [React, 'button', 'span', 'i', { inkSoft: '#000' }, formatTrainingTime]);
  const rendered = row({ value: undefined, onPress: () => {} });
  assert.match(rendered.props.accessibilityLabel, /9:00 AM/);
  assert.match(JSON.stringify(rendered.props.children), /9:00 AM/);
});

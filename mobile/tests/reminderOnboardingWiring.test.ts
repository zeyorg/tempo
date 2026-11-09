import assert from 'assert';
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;

const onboarding = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');
const sheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/ReminderTimeSheet.tsx'), 'utf8');
const root = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

test('onboarding preserves an explicit no-reminder selection and restores the picker selection', () => {
  assert.match(onboarding, /trainingTimeChoice/);
  assert.match(onboarding, /<ReminderTimeSheet[\s\S]*?allowNone/);
  assert.match(sheet, /setNoReminder\(allowNone && value === null\)/);
  assert.match(onboarding, /value === null \? 'No morning training reminder'/);
  assert.match(sheet, /if \(noReminder\) \{\s*onSave\(null\);/);
  assert.match(root, /trainingTime === null/);
  assert.match(root, /morningReminderEnabled: false/);
  assert.match(root, /userState\.preferences\?\.morningReminderEnabled/);
});

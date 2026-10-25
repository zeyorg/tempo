import assert from 'assert';
import fs from 'fs';
import path from 'path';

const settings = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

test('Settings offers Manage subscription only while the Premium entitlement is active', () => {
  const start = settings.indexOf('<SettingsLabel>Subscription</SettingsLabel>');
  const end = settings.indexOf('<SettingsLabel>Your data</SettingsLabel>');
  assert.ok(start > -1 && end > start, 'Subscription section sits before Your data');
  assert.ok(settings.includes('hasPremiumEntitlement && onManageSubscriptions && ('));
  assert.ok(settings.slice(start, end).includes('Manage subscription'));
});

test('AppRoot passes the native manage-subscriptions call into Settings', () => {
  assert.ok(appRoot.includes('onManageSubscriptions={manageRevenueCatSubscriptions}'));
});

test('the Manage subscription row says only: Cancel or change your plan', () => {
  const start = settings.indexOf('<SettingsLabel>Subscription</SettingsLabel>');
  const end = settings.indexOf('<SettingsLabel>Your data</SettingsLabel>');
  assert.ok(settings.slice(start, end).includes('>Cancel or change your plan</Text>'));
  assert.ok(!settings.includes('Premium stays on until the paid period ends'));
});

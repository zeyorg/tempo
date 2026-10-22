import assert from 'assert';
import fs from 'fs';
import path from 'path';

const analytics = fs.readFileSync(path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'), 'utf8');
const settings = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

test('the Profile screen no longer offers Sign out', () => {
  assert.ok(!analytics.includes('accessibilityLabel="Sign out"'));
  assert.ok(!analytics.includes('onSignOut'));
});

test('Settings shows the Account section when sign-out or delete exists, with Sign out above Delete account', () => {
  assert.ok(settings.includes('{accountEmail && (onSignOut || onDeleteAccount) && ('));
  const start = settings.indexOf('<SettingsLabel>Account</SettingsLabel>');
  const end = settings.indexOf('accessibilityLabel="Delete account"');
  assert.ok(start > -1 && end > start, 'Account section sits before Delete account');
  assert.ok(settings.slice(start, end).includes('accessibilityLabel="Sign out"'));
});

test('the Sign out warning says Premium turns off on this phone and the plan stays on the account', () => {
  assert.ok(settings.includes('Premium turns off on this phone. Your plan stays on your account.'));
});

test('AppRoot wires sign-out into Settings, not the Profile', () => {
  const settingsStart = appRoot.indexOf('<SettingsView');
  const profileStart = appRoot.indexOf('<AnalyticsView');
  assert.ok(settingsStart > -1 && profileStart > -1);
  const settingsBlock = appRoot.slice(settingsStart, appRoot.indexOf('/>', settingsStart));
  const profileBlock = appRoot.slice(profileStart, appRoot.indexOf('/>', profileStart));
  assert.ok(settingsBlock.includes('onSignOut={handleSignOut}'));
  assert.ok(!profileBlock.includes('onSignOut'));
});

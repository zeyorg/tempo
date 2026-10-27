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

test('Settings gates Account controls on a verified account rather than an email address', () => {
  assert.ok(settings.includes('{hasVerifiedAccount && (onSignOut || onDeleteAccount) && ('));
  assert.ok(!settings.includes('{accountEmail && (onSignOut || onDeleteAccount) && ('));
  const start = settings.indexOf('<SettingsLabel>Account</SettingsLabel>');
  const end = settings.indexOf('accessibilityLabel="Delete account"');
  assert.ok(start > -1 && end > start, 'Account section sits before Delete account');
  assert.ok(settings.slice(start, end).includes('accessibilityLabel="Sign out"'));
});

test('Settings uses safe generic account copy when a verified account has no email', () => {
  const account = settings.slice(settings.indexOf('<SettingsLabel>Account</SettingsLabel>'), settings.indexOf('hasPremiumEntitlement && onManageSubscriptions'));
  assert.ok(settings.includes("accountEmail ? `Signed in as ${accountEmail}` : 'Signed in to your Tempo account'"));
  assert.ok(settings.includes("accountEmail || 'your Tempo account'"));
  const deleteTitle = account.indexOf("'Delete your account?'");
  const deleteStart = account.lastIndexOf('Alert.alert(', deleteTitle);
  const deleteEnd = account.indexOf('disabled={deleteLoading}', deleteStart);
  const deleteFlow = account.slice(deleteStart, deleteEnd);
  assert.strictEqual((deleteFlow.match(/Alert\.alert\(/g) ?? []).length, 2, 'account deletion keeps its two confirmations');
});

test('the Sign out warning says Premium turns off on this phone and the plan stays on the account', () => {
  assert.ok(settings.includes('Premium turns off on this phone. Your plan stays on your account.'));
});

test('AppRoot wires verified account actions into Settings, not the Profile', () => {
  const settingsStart = appRoot.indexOf('<SettingsView');
  const profileStart = appRoot.indexOf('<AnalyticsView');
  assert.ok(settingsStart > -1 && profileStart > -1);
  const settingsBlock = appRoot.slice(settingsStart, appRoot.indexOf('/>', settingsStart));
  const profileBlock = appRoot.slice(profileStart, appRoot.indexOf('/>', profileStart));
  assert.ok(settingsBlock.includes('hasVerifiedAccount={hasVerifiedAccount}'));
  assert.ok(settingsBlock.includes('onSignOut={hasVerifiedAccount ? handleSignOut : undefined}'));
  assert.ok(settingsBlock.includes('onDeleteAccount={hasVerifiedAccount ? handleDeleteAccount : undefined}'));
  assert.ok(!profileBlock.includes('onSignOut'));
  assert.match(appRoot, /const hasVerifiedAccount = accountVerified\s+&& currentAuthenticatedOwnerId !== null\s+&& ownerIdRef\.current === currentAuthenticatedOwnerId;/);
});

test('Profile distinguishes a verified no-email account from signed-out guests', () => {
  assert.ok(analytics.includes('{accountEmail || hasVerifiedAccount ? ('));
  assert.ok(analytics.includes("accountEmail ?? 'Tempo account'"));
  const profileStart = appRoot.indexOf('<AnalyticsView');
  const profileBlock = appRoot.slice(profileStart, appRoot.indexOf('/>', profileStart));
  assert.ok(profileBlock.includes('hasVerifiedAccount={hasVerifiedAccount}'));
});

test('AppRoot verifies permanent identity independently of email and retains ownership checks', () => {
  const startup = appRoot.slice(
    appRoot.indexOf('supabase.auth.getUser().then('),
    appRoot.indexOf('const { data: sub }', appRoot.indexOf('supabase.auth.getUser().then(')),
  );
  const ownership = appRoot.slice(
    appRoot.indexOf('const handleOwnershipVerified'),
    appRoot.indexOf('const cloudSyncAuthorizationRef'),
  );
  const signedIn = appRoot.slice(
    appRoot.indexOf('const handleSignedIn'),
    appRoot.indexOf('const handleSignOut'),
  );
  assert.ok(startup.includes('isPermanentAuthUser(user)'));
  assert.ok(!startup.includes('if (email &&'));
  assert.ok(ownership.includes('!isPermanentAuthUser(data.user)'));
  assert.ok(ownership.includes('setAccountVerified(true)'));
  assert.ok(signedIn.includes('!isPermanentAuthUser(data.user)'));
  assert.ok(signedIn.includes('setAccountVerified(true)'));
});

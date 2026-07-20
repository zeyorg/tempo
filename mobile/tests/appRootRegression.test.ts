import fs from 'fs';
import path from 'path';

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const appScreens = fs.readFileSync(path.join(__dirname, '../src/screens/AppScreens.tsx'), 'utf8');
const screenTypes = fs.readFileSync(path.join(__dirname, '../src/screens/types.ts'), 'utf8');
const sessionHelpers = fs.readFileSync(path.join(__dirname, '../src/shared/lib/sessionHelpers.ts'), 'utf8');

test('removed reward and push-permission paths stay removed', () => {
  const combined = [appRoot, appScreens, screenTypes, sessionHelpers].join('\n');
  assert.ok(!combined.includes('LastSavedReward'));
  assert.ok(!combined.includes('lastSavedReward'));
  assert.ok(!combined.includes("'push-permission'"));
  assert.ok(!appScreens.includes('PushPermissionScreen'));
});

test('AppRoot state updaters remain free of sign-in and challenge side effects', () => {
  const signedIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  assert.ok(!signedIn.includes('setUserState(prev =>'));
  assert.ok(signedIn.indexOf('setUserState(next)') < signedIn.indexOf('saveUserState(next, userId)'));
  assert.ok(saveRating.indexOf('const { state: synced, newlyCompleted }') < saveRating.indexOf('setUserState(nextState)'));
  assert.ok(saveRating.indexOf('setUserState(nextState)') < saveRating.indexOf('if (newlyCompleted.length > 0)'));
});

test('unrelated preference edits do not reschedule notification work', () => {
  assert.ok(appRoot.includes('notificationSettingsChanged'));
  assert.ok(appRoot.includes('if (!notificationSettingsChanged) return;'));
});

test('custom Plan Session durations persist in user preferences', () => {
  assert.ok(appRoot.includes('onAddCustomDuration={duration =>'));
  assert.ok(appRoot.includes('customDurations: [...customDurations, duration].sort'));
});

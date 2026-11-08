// Structural regression tests for F-099's account-identity-boundary fix.
// AppRoot.tsx's account/reset handlers and useCloudSync.ts's own independent
// reconciliation effects cannot be rendered by this repo's test runner, so
// the WIRING itself is asserted structurally here, mirroring the existing
// pattern in mobile/tests/notificationAccountLifecycleRegression.test.ts for
// F-011's reminder-reconciliation wiring. Two DISTINCT helpers exist for two
// DISTINCT boundaries: resetAchievementUnlockTracking (sign-out, deletion --
// no accompanying successful sync to observe) and
// adoptAchievementUnlockTrackingForNewOwner (a different account's OWN
// verified, current, successful reconciliation -- which must also mark that
// sync observed, not just clear the stale baseline, or its backfill would
// wrongly wait for a second sync to finalize). The underlying MECHANISM
// (what each helper's state actually prevents or enables) is behaviorally
// tested against the pure achievements.ts functions directly in
// mobile/tests/sharedLogic.test.ts.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const useCloudSyncSource = fs.readFileSync(path.join(__dirname, '../src/supabase/useCloudSync.ts'), 'utf8');

function sliceFrom(source: string, marker: string, length = 900): string {
  const index = source.indexOf(marker);
  assert.ok(index >= 0, `expected to find "${marker}"`);
  return source.slice(index, index + length);
}

test('resetAchievementUnlockTracking is declared once and resets both F-099 tracking refs', () => {
  assert.match(
    appRoot,
    /const resetAchievementUnlockTracking = useCallback\(\(\) => \{\s*previousAchievementUnlockedRef\.current = null;\s*cloudSyncObservedSyncingRef\.current = false;\s*\}, \[\]\);/,
  );
});

// F-099 successful-adoption fix: a DISTINCT helper from resetAchievementUnlockTracking
// -- it clears the same baseline but marks the sync-observation flag TRUE
// (not false), since it is only ever called from a branch where a
// verified/current/successful reconciliation for the new owner just landed.
test('adoptAchievementUnlockTrackingForNewOwner is declared once, clears the baseline, and marks the new owner\'s sync observed', () => {
  assert.match(
    appRoot,
    /const adoptAchievementUnlockTrackingForNewOwner = useCallback\(\(\) => \{\s*previousAchievementUnlockedRef\.current = null;\s*cloudSyncObservedSyncingRef\.current = true;\s*\}, \[\]\);/,
  );
});

// Boundary 1 of 5: handleSignedIn, only on a genuinely different account, and
// only via the ADOPT helper (not the bare reset) since this branch runs after
// every verified/current guard above it has already passed (F-099
// successful-adoption fix).
test('handleSignedIn adopts tracking for a DIFFERENT account\'s verified sign-in, not on a same-owner merge', () => {
  // TEM-324 moved the durable adoption commit into prepareSignInCommit; the
  // guarded change-of-owner callback still owns the tracking adoption, and a
  // same-owner merge never calls it.
  const adoption = sliceFrom(appRoot, 'const commitSignInAdoption = () => {', 900);
  assert.match(adoption, /if \(!sameOwner\) adoptAchievementUnlockTrackingForNewOwner\(\);/);
});

// Boundary 2 of 5: handleSignOut, replacing local state with the anonymous/local identity.
test('handleSignOut resets tracking before replacing local state with the anonymous/local identity', () => {
  const block = sliceFrom(appRoot, 'Signing out replaces the account\'s identity');
  assert.match(block, /resetAchievementUnlockTracking\(\);/);
});

// Boundary 3 of 5: handleDeleteAccount, replacing local state with a fresh install.
test('handleDeleteAccount resets tracking before replacing local state with a fresh install', () => {
  const block = sliceFrom(appRoot, "The deleted account's identity is gone");
  assert.match(block, /resetAchievementUnlockTracking\(\);/);
});

// Boundaries 4 and 5 of 5: useCloudSync.ts has its OWN independent
// `!sameOwner` account-adoption logic in two separate effects (TEM-243
// "device has another account's leftovers, adopt the cloud copy verbatim"),
// entirely separate from handleSignedIn's. A prior version of this fix only
// reset tracking at the three AppRoot-level call sites above and missed
// these two -- an independent review caught it. Both now commit the callback
// inside account cleanup, after its final owner validation.
test('useCloudSync initial-pull adoption is committed from the account-cleanup callback', () => {
  const block = sliceFrom(useCloudSyncSource, 'const { remote, userId, sameOwner } = result;');
  assert.match(block, /commitOwnerChangeAfterCleanup\([\s\S]*commit => onAccountOwnerChanging\(userId, commit, remote\)[\s\S]*commitAdoption/);
  assert.match(block, /const commitAdoption = \(\) => \{[\s\S]*setUserState\([\s\S]*ownerIdRef\.current = userId;[\s\S]*if \(!sameOwner\) onDifferentAccountAdopted\?\.\(remote\)/);
});

test('useCloudSync foreground adoption is committed from the account-cleanup callback', () => {
  const block = sliceFrom(useCloudSyncSource, "const sub = AppState.addEventListener('change', status => {", 2500);
  assert.match(block, /commitOwnerChangeAfterCleanup\([\s\S]*commit => onAccountOwnerChanging\(result\.userId, commit, result\.remote\)[\s\S]*commitAdoption/);
  assert.match(block, /const commitAdoption = \(\) => \{[\s\S]*setUserState\([\s\S]*if \(!result\.sameOwner\) onDifferentAccountAdopted\?\.\(result\.remote\)/);
});

test('AppRoot wires the reminder-aware adoption handler into useCloudSync\'s onDifferentAccountAdopted parameter', () => {
  const block = sliceFrom(appRoot, 'useCloudSync(', 700);
  assert.match(block, /handleDifferentAccountAdopted,/);
  const handler = appRoot.slice(
    appRoot.indexOf('const handleDifferentAccountAdopted = useCallback'),
    appRoot.indexOf('const setUserStateFromRemote = useCallback'),
  );
  assert.match(handler, /adoptAchievementUnlockTrackingForNewOwner\(\);/);
  assert.match(handler, /reconcileNotificationsAfterAccountReplace\(next\);/);
});

test('AppRoot wires account-owned active-rep cleanup before cloud-owner adoption', () => {
  const callback = appRoot.slice(
    appRoot.indexOf('const commitCloudOwnerChange = useCallback'),
    appRoot.indexOf('const setUserStateFromRemote = useCallback'),
  );
  assert.match(callback, /clearActiveRepForAccountBoundary\(userId, false, undefined, \(\) => \{[\s\S]*if \(!commit\(\) \|\| ownerIdRef\.current !== userId\) return false;[\s\S]*cancelTrialReminderAfterAccountChange\(userId, false\);/);
  assert.match(callback, /\}, prepareCommit\);/);
  const block = sliceFrom(appRoot, 'useCloudSync(', 700);
  assert.match(block, /commitCloudOwnerChange,/);
});

// Structural regression tests for F-099's account-identity-boundary fix.
// AppRoot.tsx's account/reset handlers and useCloudSync.ts's own independent
// reconciliation effects cannot be rendered by this repo's test runner, so
// the WIRING itself -- that resetAchievementUnlockTracking is actually
// called at every place an account's identity can be replaced -- is
// asserted structurally here, mirroring the existing pattern in
// mobile/tests/notificationAccountLifecycleRegression.test.ts for F-011's
// reminder-reconciliation wiring. The underlying MECHANISM (what resetting
// the tracking state actually prevents, and what leaving it unreset would
// break) is behaviorally tested against the pure achievements.ts functions
// directly in mobile/tests/sharedLogic.test.ts.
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

// Boundary 1 of 5: handleSignedIn, only on a genuinely different account.
test('handleSignedIn resets tracking only when adopting a DIFFERENT account, not on a same-owner merge', () => {
  const block = sliceFrom(appRoot, "A different account's identity is taking over");
  assert.match(block, /if \(!sameOwner\) resetAchievementUnlockTracking\(\);/);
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
// these two -- an independent review caught it. Both must invoke the
// `onDifferentAccountAdopted` callback threaded in from AppRoot.
test('useCloudSync\'s initial-pull effect invokes onDifferentAccountAdopted on its own !sameOwner path', () => {
  const block = sliceFrom(useCloudSyncSource, 'const { remote, userId, sameOwner } = result;');
  assert.match(block, /if \(!sameOwner\) onDifferentAccountAdopted\?\.\(\);/);
});

test('useCloudSync\'s foreground-reconcile effect invokes onDifferentAccountAdopted on its own separate !sameOwner path', () => {
  const block = sliceFrom(useCloudSyncSource, "const sub = AppState.addEventListener('change', status => {", 1400);
  assert.match(block, /if \(!result\.sameOwner\) onDifferentAccountAdopted\?\.\(\);/);
});

test('AppRoot wires resetAchievementUnlockTracking into useCloudSync\'s onDifferentAccountAdopted parameter', () => {
  const block = sliceFrom(appRoot, 'useCloudSync(', 700);
  assert.match(block, /resetAchievementUnlockTracking,/);
});

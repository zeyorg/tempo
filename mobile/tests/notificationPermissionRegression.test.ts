// Regression tests for notification-permission bootstrap findings (F-012,
// F-013, F-014, F-071). The fixes live inside AppRoot.tsx's async
// first-rep/foreground handlers, which this repo's test runner cannot render,
// so each behavior is asserted structurally against the source text.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function slice(marker: string, length = 900): string {
  const index = appRoot.indexOf(marker);
  assert.ok(index >= 0, `expected to find "${marker}" in AppRoot.tsx`);
  return appRoot.slice(index, index + length);
}

// F-012: OS permission being available must not silently re-enable Tempo
// notifications after the user explicitly turned them off.
test('F-012: the already-granted first-rep path respects an explicit opt-out', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>');
  assert.match(block, /const explicitlyOptedOut = userState\.preferences\?\.notificationsEnabled === false;/);
  assert.match(block, /if \(alreadyGranted && !explicitlyOptedOut\) \{/);
});

// F-013: both first-rep enablement paths must reconcile existing scheduled
// reps' OS reminders, not just the daily family.
test('F-013: the already-granted first-rep path also reconciles scheduled-rep reminders', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1600);
  assert.match(block, /scheduleRepReminders\(userState\.preferences\?\.scheduledReps \|\| \[\], stamina\.currentDurationTarget/);
});

test('F-013: the notification-primer enable path also reconciles scheduled-rep reminders', () => {
  const block = slice('<NotificationPrimer', 1400);
  assert.match(block, /scheduleRepReminders\(userState\.preferences\?\.scheduledReps \|\| \[\], stamina\.currentDurationTarget/);
});

// F-014: a permission revoked in system Settings must correct the persisted
// preference instead of leaving Tempo claiming notifications are still on.
test('F-014: foreground/mount reconciliation corrects a revoked OS permission', () => {
  const block = slice('reconcileNotificationPermission');
  assert.match(block, /if \(Platform\.OS === 'web'\) return;/);
  assert.match(block, /checkNotificationPermissionGranted\(\)\.then\(granted => \{/);
  assert.match(block, /if \(prev\.preferences\?\.notificationsEnabled !== true\) return prev;/);
  assert.match(block, /notificationsEnabled: false/);
  assert.match(appRoot, /AppState\.addEventListener\('change', state => \{\s*if \(state === 'active'\) reconcileNotificationPermission\(\);/);
});

// F-071: if the async permission check resolves after the celebration has
// already dismissed, the primer must surface immediately instead of waiting
// for an unrelated later celebration to pick up a stale pending flag.
test('F-071: a late permission-check resolution shows the primer immediately when no celebration is active', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 2200);
  assert.match(block, /if \(celebrationOverlayActiveRef\.current\) \{\s*setNotifPrimerPending\(true\);\s*\} else \{\s*setShowNotificationPrimer\(true\);\s*\}/);
  assert.match(appRoot, /celebrationOverlayActiveRef\.current = celebration !== null \|\| levelUpPhase !== 'none' \|\| pendingChallengeCelebration !== null;/);
});

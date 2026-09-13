// Regression tests for notification-permission bootstrap findings (F-012,
// F-013, F-014, F-071). Most fixes live inside AppRoot.tsx's async
// first-rep/foreground handlers, which this repo's test runner cannot render,
// so those are asserted structurally against the source text. F-014's actual
// decision logic is a pure exported function and is tested for real below.
import fs from 'fs';
import path from 'path';
import { isNotificationDeliveryBlocked } from '../src/shared/lib/notifications';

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
// reps' OS reminders, not just the daily family -- and (F-011/F-145) must do
// so through the confirmed-cancellation gate, not a bare scheduleRepReminders.
test('F-013: the already-granted first-rep path reconciles scheduled-rep reminders through the confirmed-cancellation gate', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1700);
  assert.match(block, /applyReminderReconciliation\(\s*\{ \.\.\.\(userState\.preferences \|\| \{\}\), notificationsEnabled: true \},\s*updatedSessions,\s*\)/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

test('F-013: the notification-primer enable path reconciles scheduled-rep reminders through the confirmed-cancellation gate', () => {
  const block = slice('<NotificationPrimer', 1700);
  assert.match(block, /applyReminderReconciliation\(\s*\{ \.\.\.\(userState\.preferences \|\| \{\}\), notificationsEnabled: true \},\s*userState\.sessions,\s*\)/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

// F-014: a permission revoked in system Settings must be reflected in a
// separate runtime "blocked" signal, WITHOUT ever overwriting the user's
// saved notificationsEnabled preference -- OS capability and user intent are
// two different things and must not collapse into one persisted field.
test('F-014: isNotificationDeliveryBlocked is true only when the user wants notifications on but the OS is not granting them', () => {
  assert.strictEqual(isNotificationDeliveryBlocked(true, false), true, 'wants on, OS blocked -> blocked');
  assert.strictEqual(isNotificationDeliveryBlocked(true, true), false, 'wants on, OS granted -> not blocked');
  assert.strictEqual(isNotificationDeliveryBlocked(false, false), false, 'wants off, OS blocked -> not a delivery problem the user cares about');
  assert.strictEqual(isNotificationDeliveryBlocked(false, true), false, 'wants off, OS granted -> nothing to report');
});

test('F-014: the foreground/mount reconciliation effect never writes notificationsEnabled and instead sets the separate blocked signal', () => {
  const block = slice('const reconcileNotifications = () => {', 1200);
  assert.match(block, /if \(Platform\.OS === 'web'\) return;/);
  assert.match(block, /checkNotificationPermissionGranted\(\)\.then\(granted => \{\s*setNotificationsPermissionBlocked\(isNotificationDeliveryBlocked\(true, granted\)\);/);
  // The user's saved preference must never be assigned inside this effect --
  // only the read-only comparisons above should reference notificationsEnabled.
  assert.doesNotMatch(block, /notificationsEnabled: (true|false)/);
  assert.match(appRoot, /AppState\.addEventListener\('change', state => \{\s*if \(state === 'active'\) reconcileNotifications\(\);/);
});

// F-071: if the async permission check resolves after the celebration has
// already dismissed, the primer must surface immediately instead of waiting
// for an unrelated later celebration to pick up a stale pending flag.
test('F-071: a late permission-check resolution shows the primer immediately when no celebration is active', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 2200);
  assert.match(block, /if \(celebrationOverlayActiveRef\.current\) \{\s*setNotifPrimerPending\(true\);\s*\} else \{\s*setShowNotificationPrimer\(true\);\s*\}/);
  assert.match(appRoot, /celebrationOverlayActiveRef\.current = celebration !== null \|\| levelUpPhase !== 'none' \|\| pendingChallengeCelebration !== null;/);
});

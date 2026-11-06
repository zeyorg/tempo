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
test('F-012: the already-granted first-rep path respects current opt-out and request ownership', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1700);
  assert.ok(block.includes('const latestPreferences = userStateRef.current.preferences;'));
  assert.ok(block.includes('const explicitlyOptedOut = latestPreferences?.notificationsEnabled === false;'));
  assert.ok(block.includes('ownerIdRef.current !== expectedOwnerId'));
  assert.ok(block.includes('notificationEnabledRequestGenerationRef.current !== requestGeneration'));
  assert.ok(block.includes('alreadyGranted && !explicitlyOptedOut && latestPreferences?.notificationsEnabled !== true'));
});

// F-013: both first-rep enablement paths must reconcile existing scheduled
// reps' OS reminders, not just the daily family -- and (F-011/F-145) must do
// so through the confirmed-cancellation gate, not a bare scheduleRepReminders.
test('F-013: first-rep permission enablement feeds planned reps into the owner-aware reminder queue', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1700);
  assert.ok(block.includes('notificationsEnabled: true'));
  assert.doesNotMatch(block, /scheduleRepReminders\(/);

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf(']);', effectStart);
  const effect = appRoot.slice(effectStart, effectEnd);
  assert.ok(effect.includes('userState.preferences?.notificationsEnabled'));
  const queueStart = appRoot.indexOf('reconcile: (state, ownerId) => {');
  const queueEnd = appRoot.indexOf('record: recordReminderCancellationOutcome', queueStart);
  const queue = appRoot.slice(queueStart, queueEnd);
  assert.ok(queue.includes('plannedReps: state.plannedReps ?? []'));
  assert.ok(queue.includes('sessions: state.sessions'));
});

test('F-013: notification-primer enablement reconciles the latest planned reps for its captured owner', () => {
  const block = slice('<NotificationPrimer', 1700);
  assert.ok(block.includes('ownerIdRef.current !== ownerAtRequest'));
  assert.ok(block.includes('notificationEnabledRequestGenerationRef.current !== requestGeneration'));
  assert.ok(block.includes('applyReminderReconciliation(ownerAtRequest)'));
  assert.doesNotMatch(block, /scheduleRepReminders\(/);

  const queueStart = appRoot.indexOf('reconcile: (state, ownerId) => {');
  const queueEnd = appRoot.indexOf('record: recordReminderCancellationOutcome', queueStart);
  assert.ok(appRoot.slice(queueStart, queueEnd).includes('plannedReps: state.plannedReps ?? []'));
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

test('F-014: foreground reconciliation updates only the blocked signal and leaves saved preference untouched', () => {
  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const block = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(block.includes("Platform.OS === 'web'"));
  assert.ok(block.includes('checkNotificationPermissionGranted().then(granted =>'));
  assert.ok(block.includes('setNotificationsPermissionBlocked(isNotificationDeliveryBlocked(latestEnabled, granted))'));
  assert.doesNotMatch(block, /notificationsEnabled: (true|false)/);
  assert.ok(block.includes('applyReminderReconciliation(expectedOwnerId)'));

  const listenerStart = appRoot.indexOf("const subscription = AppState.addEventListener('change', state => {", reconcileEnd);
  const listenerEnd = appRoot.indexOf('return () => subscription.remove()', listenerStart);
  const listener = appRoot.slice(listenerStart, listenerEnd);
  assert.ok(listener.includes('reconcileNotificationState();'));
  assert.ok(listener.includes('retryTrialReminderOnForeground();'));
});

// F-071: if the async permission check resolves after the celebration has
// already dismissed, the primer must surface immediately instead of waiting
// for an unrelated later celebration to pick up a stale pending flag.
test('F-071: a late permission-check resolution shows the primer immediately when no celebration is active', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 2200);
  assert.match(block, /if \(celebrationOverlayActiveRef\.current\) \{\s*setNotifPrimerPending\(true\);\s*\} else \{\s*setShowNotificationPrimer\(true\);\s*\}/);
  assert.match(appRoot, /celebrationOverlayActiveRef\.current = celebration !== null \|\| levelUpPhase !== 'none' \|\| pendingChallengeCelebration !== null;/);
});

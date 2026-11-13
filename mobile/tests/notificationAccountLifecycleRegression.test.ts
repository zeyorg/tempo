// Regression tests for F-011 (account replacement/deletion leaking OS
// reminders), F-063 (reset-training-history leaving stale notification state),
// and F-145 (a failed cancellation never gets retried). AppRoot.tsx's
// account/reset handlers cannot be rendered by this repo's test runner, so
// their WIRING is asserted structurally here; the actual cancel-then-schedule
// safety property they depend on (reconcileReminders never schedules until
// cancellation is confirmed, and reports real success/failure) is
// behaviorally tested against a mocked expo-notifications module in
// mobile/tests/notifications.test.ts, and the device-local-vs-synced-state
// property of the retry marker is behaviorally tested in
// mobile/tests/reminderReconciliationStorage.test.ts.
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

// F-011: switching to a different account must reconcile OS reminders instead
// of leaving the prior account's requests scheduled, and must never schedule
// the new account's reminders except through the cancel-confirmed-first path.
test('F-011: adopting a different account\'s state routes through applyReminderReconciliation', () => {
  assert.match(appRoot, /const reconcileNotificationsAfterAccountReplace = useCallback\(\(next: UserState\) => \{\s*bumpReminderGeneration\(\);\s*applyCurrentOwnerReminderReconciliation\(next\.preferences, next\.sessions\)/);
  const start = appRoot.indexOf('const handleSignedIn = useCallback');
  const end = appRoot.indexOf('const handleStandardSignIn = useCallback', start);
  assert.ok(start >= 0 && end > start, 'the full sign-in handler must be present');
  const block = appRoot.slice(start, end);
  assert.match(block, /const source = userStateRef\.current;\s*const next = sameOwner \? mergeState\(source, remote\) : remote;/);
  assert.match(block, /if \(!sameOwner\) \{\s*reconcileNotificationsAfterAccountReplace\(next\);/);
});

// F-011: deleting the account must cancel its reminders through the same
// confirmed-cancellation path, not just wipe local data.
test('F-011: deleting the account routes through owner-fenced reminder reconciliation', () => {
  const start = appRoot.indexOf('// The deleted account\'s OS reminders otherwise keep firing indefinitely');
  const end = appRoot.indexOf('  }, [clearActiveRepForAccountBoundary', start);
  assert.ok(start >= 0 && end > start);
  assert.match(appRoot.slice(start, end), /reconcileNotificationsAfterAccountReplace\(freshState\);/);
});

test('TEM-285: sign-out clears the active-rep snapshot before auth changes and restores it on failure', () => {
  const start = appRoot.indexOf('const handleSignOut = useCallback(async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('const handleDeleteAccount', start));
  const clearSnapshotIndex = block.indexOf('await writeActiveRep(null);');
  const authSignOutIndex = block.indexOf('outcome = await authSignOut();');
  const failedSignOutIndex = block.indexOf('if (!outcome.ok)');
  const restoreSnapshotIndex = block.indexOf('await rollbackAccountExit()', failedSignOutIndex);
  const successfulCleanupIndex = block.indexOf('clearActiveRepForAccountBoundary(null, true, persisted)');
  const ownerResetIndex = block.indexOf('ownerIdRef.current = null;');
  const reconcileIndex = block.indexOf('reconcileNotificationsAfterAccountReplace(freshState)');

  assert.ok(clearSnapshotIndex >= 0 && clearSnapshotIndex < authSignOutIndex, 'do not sign out until the snapshot clear is durable');
  assert.ok(failedSignOutIndex > authSignOutIndex && restoreSnapshotIndex > failedSignOutIndex);
  assert.doesNotMatch(block.slice(failedSignOutIndex, block.indexOf('return;', failedSignOutIndex)), /writeActiveRep\(persisted\)/);
  assert.ok(successfulCleanupIndex > failedSignOutIndex, 'clear in-memory rep state only after sign-out succeeds');
  assert.ok(ownerResetIndex > failedSignOutIndex);
  assert.ok(reconcileIndex > ownerResetIndex, 'cancel reminders only after sign-out succeeds');
});

test('TEM-331: deletion prepares a bound marker before the request and clears only after confirmation', () => {
  const start = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('// Deep-link handler', start));
  const requestIndex = block.indexOf('outcome = await deleteAccount(deletionOperationId, authorizationCode);');
  const prepareIndex = block.indexOf('prepareLocalAccountReset(freshState, {');
  const boundPrepareIndex = block.indexOf('operationId: deletionOperationId');
  const confirmClearIndex = block.indexOf('completeLocalAccountDeletion(freshState, deletionOperationId)');
  const memoryClearIndex = block.indexOf('clearActiveRepForAccountBoundary(null, true, persisted, undefined, undefined, { skipDiskClear: true })');
  const failureIndex = block.indexOf("if (outcome.status === 'not-deleted')");

  assert.ok(requestIndex >= 0);
  assert.ok(prepareIndex >= 0 && prepareIndex < requestIndex, 'prepare the marker before the request');
  assert.ok(boundPrepareIndex > prepareIndex && boundPrepareIndex < requestIndex, 'bind the marker to the operation');
  assert.strictEqual(block.slice(0, requestIndex).indexOf('writeActiveRep(null)'), -1, 'no destructive rep clear before the response');
  assert.ok(confirmClearIndex > requestIndex, 'replace local state only after confirmed deletion');
  assert.ok(memoryClearIndex > requestIndex, 'clear the in-memory rep only after confirmed deletion');
  assert.ok(failureIndex > requestIndex);
  assert.ok(block.slice(failureIndex, block.indexOf('// Account + all cloud data', failureIndex)).includes('await cancelLocalAccountReset(deletionOperationId)'));
});

test('TEM-285: sign-out and deletion freeze timer writes before asynchronous boundary preflight', () => {
  const signOutStart = appRoot.indexOf('const handleSignOut = useCallback(async () => {');
  const deletionStart = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const signOut = appRoot.slice(signOutStart, deletionStart);
  const deletion = appRoot.slice(deletionStart, appRoot.indexOf('// Deep-link handler', deletionStart));

  for (const [name, block] of [['sign-out', signOut], ['deletion', deletion]]) {
    const boundaryIndex = block.indexOf('setActiveRepBoundaryInProgress(true);');
    const snapshotReadIndex = block.indexOf('await loadActiveRep()');
    const serverCleanupIndex = block.indexOf('await deactivateLiveActivityPushBeforeSignOut(activityId, initiatingUserId)');
    assert.ok(boundaryIndex >= 0 && boundaryIndex < snapshotReadIndex, `${name} must block timer writes before reading the snapshot`);
    assert.ok(boundaryIndex < serverCleanupIndex, `${name} must block timer writes before server cleanup`);
  }
});

// F-063: resetting training history must not permanently disable the
// first-rep notification primer, and must rebuild any already-scheduled
// reminder copy against the freshly-reset (lower) stamina target.
test('F-063: clearing data resets the first-rep primer gate and rebuilds stale reminder copy through the confirmed-cancellation gate', () => {
  const block = slice('const handleClearData = async () => {', 4200);
  assert.match(block, /hasFirstRealReturn: false,/);
  assert.match(block, /if \(preferences\?\.notificationsEnabled === true\) \{/);
  // applyReminderReconciliation (not a bare scheduleRepReminders) so this also
  // goes through the confirmed-cancellation gate (F-011/F-145).
  assert.match(block, /applyReminderReconciliation\(preferences, \[\]\)/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
  // Must read the account's live state (userStateRef), not the `userState`
  // render closure -- this handler is bound directly as a native Alert.alert
  // button, which captures whatever closure existed when the confirm dialog
  // opened, so a plain `userState` read here would silently use stale data if
  // any other update landed while that dialog was showing.
  assert.match(block, /const preferences = userStateRef\.current\.preferences;/);
  assert.match(block, /signedInUserId = await getSyncUserId\(\)/);
  assert.match(block, /getSessionHistoryResetScope\(ownerIdRef\.current, signedInUserId\)/);
  assert.match(block, /clearSessionHistory\(prev, Date\.now\(\), \{ syncAcrossDevices: resetScope === 'account' \}\)/);
  assert.match(block, /setUserState\(prev => \(\{/);
});

// F-145: a durably-recorded cancellation failure must be retried on the next
// mount/foreground -- driven by the device-local pending marker (not a
// blanket "notifications are off" retry), since that marker is the only
// accurate signal that a retry is actually needed. F-011: the marker itself
// must be device-local storage, not synced UserPreferences, or another
// device's ordinary preference sync could clear THIS device's real retry
// signal -- see mobile/tests/reminderReconciliationStorage.test.ts for the
// cross-device behavioral proof.
test('F-145: foreground/mount reconciliation retries via applyReminderReconciliation when a cancellation is durably pending', () => {
  assert.match(appRoot, /import \{ getPendingReminderCancellation, hasPendingReminderCancellationInMemory, setPendingReminderCancellation \} from '\.\.\/storage\/reminderReconciliation';/);
  const start = appRoot.indexOf('const reconcileNotifications = async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('    void reconcileNotifications().catch(', start));
  assert.match(block, /const canRetry = authIdentityResolvedRef\.current && !isAccountBoundaryInProgress\(\);\s*retryPendingReminderCancellation\(\{\s*stateLoaded: !loading && persistenceBarrierRef\.current\.hasLoadSucceeded\(\) && canRetry,\s*preferences: prefs,\s*sessions: userStateRef\.current\.sessions,\s*readPending: async \(\) => await getPendingReminderCancellation\(\) \|\| hasPendingReminderCancellationInMemory\(\),\s*reconcile: applyReminderReconciliation,\s*getCurrent: enabled && !permissionGranted \? getCancellationCurrent : getSchedulingCurrent,/);
  assert.match(appRoot, /import \{ retryPendingReminderCancellation \} from '\.\.\/shared\/lib\/reminderRetry';/);
});

// F-145: handleUpdatePreferences' disable path and handleDeleteAccount both
// route through applyReminderReconciliation (not a bare, unchecked
// cancelAllReminders()) so a failure there is durably recorded instead of
// silently assumed successful.
test('F-145: disabling notifications from Settings routes through applyReminderReconciliation', () => {
  const block = slice("if (!enabled) {", 400);
  assert.match(block, /if \(enabledChanged\) applyReminderReconciliation\(nextWithHistory, userState\.sessions\);/);
});

// F-011/F-145 follow-up: the enable-toggle path (and the "already enabled,
// something else changed" fallthrough) must ALSO route through
// applyReminderReconciliation, not call scheduleRepReminders directly --
// otherwise a stale reminder from an earlier failed disable could persist
// alongside a freshly-scheduled set with no failure ever recorded.
test('F-011/F-145: enabling notifications from Settings also routes through applyReminderReconciliation', () => {
  const start = appRoot.indexOf('requestNotificationPermission().then(granted => {');
  const block = appRoot.slice(start, appRoot.indexOf('  const handleExportData', start));
  assert.match(block, /applyReminderReconciliation\(userStateRef\.current\.preferences, userStateRef\.current\.sessions, \(\) => isCurrent\(\) \? userStateRef\.current : null\);/);
  assert.match(block, /applyReminderReconciliation\(nextWithHistory, userState\.sessions, \(\) =>[\s\S]*?\? userStateRef\.current : null\);/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

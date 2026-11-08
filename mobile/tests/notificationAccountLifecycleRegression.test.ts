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
test("F-011: account adoption reconciles the complete new owner's reminder state", () => {
  const signInStart = appRoot.indexOf('const handleSignedIn');
  const signInEnd = appRoot.indexOf('const handleStandardSignIn', signInStart);
  const signIn = appRoot.slice(signInStart, signInEnd);
  assert.ok(signIn.includes('ownerIdRef.current = userId;'));
  assert.ok(signIn.includes('setUserStateFromRemote(next);'), 'the wrapper synchronizes the adopted state and operation ref');
  // TEM-324 added the prepared-commit callback, so the adoption still runs from
  // account cleanup after its final owner validation.
  assert.match(signIn, /await clearActiveRepForAccountBoundary\(userId, false, undefined, commitSignInAdoption, prepareSignInCommit\)/);

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const reconcile = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(reconcile.includes('applyReminderReconciliation(expectedOwnerId)'));
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf(']);', effectStart);
  const effect = appRoot.slice(effectStart, effectEnd);
  assert.ok(effect.includes('userState.plannedReps'));
  assert.ok(effect.includes('userState.sessions'));
  assert.ok(effect.includes('userState.preferences?.notificationsEnabled'));
  assert.ok(effect.includes('reconcileNotificationState();'));

  const queueStart = appRoot.indexOf('reminderReconciliationQueueRef.current = createReminderReconciliationQueue');
  const queueEnd = appRoot.indexOf('const applyReminderReconciliation', queueStart);
  const queue = appRoot.slice(queueStart, queueEnd);
  assert.ok(queue.includes('ownerId: ownerIdRef.current'));
  assert.ok(queue.includes('plannedReps: state.plannedReps ?? []'));
  assert.ok(queue.includes('ownerIdRef.current === ownerId'));
  assert.ok(queue.includes('userStateRef.current === state'));
});

// F-011: deleting the account must cancel its reminders through the same
// confirmed-cancellation path, not just wipe local data.
test('F-011: deleting an account adopts empty local state and lets the owner-aware queue cancel its reminders', () => {
  const start = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const end = appRoot.indexOf('// Deep-link handler', start);
  const deletion = appRoot.slice(start, end);
  assert.ok(deletion.includes('ownerIdRef.current = null;'));
  assert.ok(deletion.includes('setUserStateAndRef(freshState);'));

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const reconcile = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(reconcile.includes('retryPendingReminderCancellation<CacheOwner>'));
  assert.ok(reconcile.includes('if (!retried) return applyReminderReconciliation(expectedOwnerId);'));
  const queueStart = appRoot.indexOf('reconcile: (state, ownerId) => {');
  const queueEnd = appRoot.indexOf('record: recordReminderCancellationOutcome', queueStart);
  const queue = appRoot.slice(queueStart, queueEnd);
  assert.ok(queue.includes('plannedReps: state.plannedReps ?? []'));
  assert.ok(queue.includes('sessions: state.sessions'));
  assert.ok(queue.includes('!isAccountBoundaryInProgress()'));
});

test('TEM-285: sign-out clears the active-rep snapshot before auth changes and restores it on failure', () => {
  const start = appRoot.indexOf('const handleSignOut = useCallback(async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('const handleDeleteAccount', start));
  const clearSnapshotIndex = block.indexOf('await writeActiveRep(null);');
  const authSignOutIndex = block.indexOf('outcome = await authSignOut();');
  const failedSignOutIndex = block.indexOf('if (!outcome.ok)');
  const restoreSnapshotIndex = block.indexOf('await restoreActiveRepAfterFailedAccountExit(', failedSignOutIndex);
  const successfulCleanupIndex = block.indexOf('clearActiveRepForAccountBoundary(null, true, persisted)');
  const ownerResetIndex = block.indexOf('ownerIdRef.current = null;');
  const freshStateIndex = block.indexOf('setUserStateAndRef(freshState);');

  assert.ok(clearSnapshotIndex >= 0 && clearSnapshotIndex < authSignOutIndex, 'do not sign out until the snapshot clear is durable');
  assert.ok(failedSignOutIndex > authSignOutIndex && restoreSnapshotIndex > failedSignOutIndex);
  assert.doesNotMatch(block.slice(failedSignOutIndex, block.indexOf('return;', failedSignOutIndex)), /writeActiveRep\(persisted\)/);
  assert.ok(successfulCleanupIndex > failedSignOutIndex, 'clear in-memory rep state only after sign-out succeeds');
  assert.ok(ownerResetIndex > failedSignOutIndex && freshStateIndex > ownerResetIndex);

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const reconcile = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(reconcile.includes('applyReminderReconciliation(expectedOwnerId)'), 'the state effect owns reminder cleanup after sign-out');
});

test('TEM-285: account deletion clears locally before the remote delete and restores on failure', () => {
  const start = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('// Deep-link handler', start));
  const clearSnapshotIndex = block.indexOf('await writeActiveRep(null);');
  const deleteIndex = block.indexOf('outcome = await deleteAccount(authorizationCode);');
  const failedDeleteIndex = block.indexOf('if (!outcome.ok)');
  const restoreSnapshotIndex = block.indexOf('restoreActiveRepAfterFailedAccountExit(', failedDeleteIndex);
  const cleanupIndex = block.indexOf('clearActiveRepForAccountBoundary(null, true, persisted)');

  assert.ok(clearSnapshotIndex >= 0 && clearSnapshotIndex < deleteIndex, 'do not delete the account until the local snapshot clear is durable');
  assert.ok(failedDeleteIndex > deleteIndex && restoreSnapshotIndex > failedDeleteIndex);
  assert.ok(cleanupIndex > failedDeleteIndex, 'clear in-memory rep state only after deletion succeeds');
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
test('F-063: clearing data resets the first-rep primer gate and the owner-aware state effect rebuilds reminder copy', () => {
  const start = appRoot.indexOf('const handleClearData = async () => {');
  const end = appRoot.indexOf('const handleExportData', start);
  const block = appRoot.slice(start, end);
  assert.match(block, /hasFirstRealReturn: false,/);
  assert.match(block, /signedInUserId = await getSyncUserId\(\)/);
  assert.match(block, /getSessionHistoryResetScope\(ownerIdRef\.current, signedInUserId\)/);
  assert.match(block, /clearSessionHistory\(prev, Date\.now\(\), \{ syncAcrossDevices: resetScope === 'account' \}\)/);
  assert.ok(block.includes('setUserState(prev => ({'));

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf(']);', effectStart);
  const effect = appRoot.slice(effectStart, effectEnd);
  assert.ok(effect.includes('userState.sessions'), 'cleared history invalidates reminder reconciliation');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const reconcile = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(reconcile.includes('applyReminderReconciliation(expectedOwnerId)'));
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

// F-145: a durably-recorded cancellation failure must be retried on the next
// mount/foreground -- driven by the device-local pending marker (not a
// blanket "notifications are off" retry), since that marker is the only
// accurate signal that a retry is actually needed. F-011: the marker itself
// must be device-local storage, not synced UserPreferences, or another
// device's ordinary preference sync could clear THIS device's real retry
// signal -- see mobile/tests/reminderReconciliationStorage.test.ts for the
// cross-device behavioral proof.
test('F-145: foreground/mount reconciliation retries a pending cancellation for the captured owner', () => {
  assert.match(appRoot, /import \{ getPendingReminderCancellation, setPendingReminderCancellation \} from '\.\.\/storage\/reminderReconciliation';/);
  const start = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const end = appRoot.indexOf('const retryTrialReminderOnForeground', start);
  const block = appRoot.slice(start, end);
  assert.ok(block.includes('stateLoaded: persistenceBarrierRef.current.hasLoadSucceeded()'));
  assert.ok(block.includes('ownerId: expectedOwnerId'));
  assert.ok(block.includes('getCurrentOwnerId: () => ownerIdRef.current'));
  assert.ok(block.includes('readPending: getPendingReminderCancellation'));
  assert.ok(block.includes('reconcile: applyReminderReconciliation'));
  assert.ok(block.includes('if (!retried) return applyReminderReconciliation(expectedOwnerId);'));
  assert.match(appRoot, /import \{ createReminderReconciliationQueue, retryPendingReminderCancellation \} from '\.\.\/shared\/lib\/reminderRetry';/);
});

// F-145: disabling notifications updates saved preference; the global
// owner-aware state effect then retries a pending cancellation and falls
// back to reconciliation when none is recorded.
test('F-145: disabling notifications uses the owner-aware state effect to record and retry cancellation', () => {
  const start = appRoot.indexOf('const handleUpdatePreferences');
  const end = appRoot.indexOf('const handleExportData', start);
  const update = appRoot.slice(start, end);
  assert.ok(update.includes('setUserState(prev => ({ ...prev, preferences: nextWithHistory }))'));
  assert.ok(update.includes('if (!notificationSettingsChanged) return;'));
  assert.ok(update.includes('if (!enabled || !enabledChanged) {'));
  assert.ok(update.includes('applyReminderReconciliation(ownerAtChange)'), 'disabling reminders immediately queues owner-aware cancellation');
  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const reconcileEnd = appRoot.indexOf('const retryTrialReminderOnForeground', reconcileStart);
  const reconcile = appRoot.slice(reconcileStart, reconcileEnd);
  assert.ok(reconcile.includes('setNotificationsPermissionBlocked(false)'));
  assert.ok(reconcile.includes('retryPendingReminderCancellation<CacheOwner>'));
  assert.ok(reconcile.includes('if (!retried) return applyReminderReconciliation(expectedOwnerId);'));
  assert.doesNotMatch(update, /cancelAllReminders\(/);
});

// F-011/F-145: explicit enable waits for native permission, then retries the
// owner-scoped queue. The state effect also reconciles after the preference
// write, so neither path bypasses cancellation confirmation.
test('F-011/F-145: enabling notifications from Settings queues reconciliation for the captured owner', () => {
  const start = appRoot.indexOf('void requestNotificationPermission().then(granted => {');
  const end = appRoot.indexOf('const handleExportData', start);
  const block = appRoot.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(block.includes('ownerIdRef.current !== ownerAtChange'));
  assert.ok(block.includes('notificationEnabledRequestGenerationRef.current !== permissionRequestGeneration'));
  assert.ok(block.includes('applyReminderReconciliation(ownerAtChange)'));
  assert.ok(block.includes('setUserState(prev => ({'));
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

// TEM-274 cross-account defect: every reminder family can expose private cache data on the lockscreen,
// so the entire set must use verified cache/auth ownership and an account-boundary generation.
test('TEM-274: the whole reminder set is guarded by verified ownership and account-boundary generations', () => {
  const queueStart = appRoot.indexOf('reconcile: (state, ownerId) => {');
  const queueEnd = appRoot.indexOf('record: recordReminderCancellationOutcome', queueStart);
  assert.ok(queueStart >= 0 && queueEnd > queueStart);
  const queue = appRoot.slice(queueStart, queueEnd);
  assert.ok(queue.includes('canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner(ownerIdRef.current, authenticatedOwnerIdRef.current, authIdentityResolvedRef.current)'));
  assert.ok(queue.includes('const accountGeneration = activeRepGenerationRef.current;'));
  assert.ok(queue.includes('activeRepGenerationRef.current === accountGeneration'));
  assert.match(appRoot, /identity: `[^`]*activeRepGenerationRef\.current/);
});

// TEM-274: a signed-out device resolves identity to null without changing the owner, so the reconcile
// effect must be told explicitly, or plan reminders stay unscheduled after a cold start.
test('TEM-274: reminder reconciliation re-runs when identity first resolves, including to signed-out', () => {
  const observeStart = appRoot.indexOf('const observeAuthenticatedOwner = useCallback(');
  const observeEnd = appRoot.indexOf('}, [refreshRevenueCatEntitlement]);', observeStart);
  assert.ok(observeStart >= 0 && observeEnd > observeStart);
  assert.match(appRoot.slice(observeStart, observeEnd), /if \(!wasResolved\) setIdentityResolutionVersion\(/);
  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf(']);', effectStart);
  assert.ok(appRoot.slice(effectStart, effectEnd).includes('identityResolutionVersion'));
});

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
  assert.ok(signedIn.indexOf('setUserState(next)') < signedIn.indexOf('persistUserState(next, userId)'));
  assert.ok(saveRating.indexOf('const { state: synced, newlyCompleted }') < saveRating.indexOf('setUserStateRaw(durableState)'));
  assert.ok(saveRating.indexOf('setUserStateRaw(durableState)') < saveRating.indexOf('if (newlyCompleted.length > 0)'));
});

test('account reconciliation owns the shared cloud authorization lifecycle', () => {
  const invalidator = appRoot.slice(appRoot.indexOf('const invalidateCloudAuthorization'), appRoot.indexOf('// Background cloud sync'));
  const rollback = appRoot.slice(appRoot.indexOf('const rollbackIncompleteSignIn'), appRoot.indexOf('// After a successful sign-in'));
  const signedIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  const signedOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  assert.ok(appRoot.includes('createCloudSyncAuthorization'));
  assert.ok(invalidator.includes('cloudSyncAuthorizationRef.current.invalidate()'));
  assert.ok(invalidator.includes('invalidateCloudSyncAuthorization()'));
  assert.ok(signedIn.includes('cloudSyncAuthorizationRef.current.verify(userId)'));
  assert.ok(signedIn.includes('invalidateCloudAuthorization()'));
  assert.match(rollback, /Alert\.alert\(\s*'Sign-in incomplete'/);
  assert.ok(!signedIn.slice(signedIn.indexOf('if (!result.verified)'), signedIn.indexOf('const { remote')).includes("navigate('profile'"));
  assert.ok(signedOut.includes('invalidateCloudAuthorization()'));
});

test('deleting a logged rep records a durable session tombstone', () => {
  assert.match(appRoot, /recordSessionDeletion\(prev, id, nextSemanticEditTime\(\)\)/);
});

// F-019: LogScreen's rep-edit save path (onUpdateSession) must run the same
// challenge lifecycle transition as any other save path, or an edited rep can
// make a challenge's *derived* view show complete while the persisted
// activeChallenges entry never actually transitions.
test('editing a logged rep syncs challenge progress like any other save path', () => {
  const onUpdateSession = appRoot.slice(
    appRoot.indexOf('onUpdateSession={updated'),
    appRoot.indexOf('initialDayKey={logInitialDayKey}'),
  );
  assert.ok(onUpdateSession.includes('syncChallengeProgress(withEdit)'), 'onUpdateSession must call syncChallengeProgress');
});

// F-023: the challenge auto-seed effect must rerun when session history changes
// while activeChallenges is still empty, so a previously-null suggestion (e.g.
// deep-cut before 10 total reps) is retried once it becomes eligible.
test('challenge auto-seed effect reruns when session history changes', () => {
  const effect = appRoot.slice(
    appRoot.indexOf('Suggest a new challenge whenever'),
    appRoot.indexOf('const handleStartSession'),
  );
  assert.match(effect, /\}, \[loading, userState\.onboardingComplete, userState\.activeChallenges, userState\.sessions\.length\]\)/);
});

test('local AppRoot updates stamp profile edit clocks while startup hydration stays raw', () => {
  assert.match(appRoot, /stampLocalProfileEdits\(\s*previous,\s*next,\s*nextSemanticEditTime/);
  assert.match(appRoot, /setUserStateRaw\(\{ \.\.\.base, repCategories \}\)/);
});

test('account exit prepares a durable local reset before remote sign-out or deletion', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  assert.ok(signOut.indexOf('prepareLocalAccountReset(freshState)') < signOut.indexOf('authSignOut()'));
  assert.ok(signOut.includes('runExact(() => completeLocalAccountReset'));
  assert.ok(signOut.includes('createFreshSignedOutState()'));
  assert.ok(signOut.includes('ownerIdRef.current = null'));
  assert.ok(deletion.indexOf('prepareLocalAccountReset(freshState, { deletesAccount: true })') < deletion.indexOf('deleteAccount()'));
  // F-058: deletion uses the copy-aware reset, so the old-data copy is removed with the account.
  assert.ok(deletion.includes('runExact(() => completeLocalAccountDeletion(freshState))'));
  assert.ok(deletion.includes('createFreshInstallState()'));
});

test('completed reps become durable before their rate recovery snapshot is cleared', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  assert.match(saveRating, /const handleSaveRating = async/);
  assert.ok(saveRating.indexOf('const durableOwnerId = ownerIdRef.current') < saveRating.indexOf('runExact('));
  assert.ok(saveRating.indexOf('runExact(') < saveRating.indexOf('await saveActiveRep(null)'));
  assert.match(appRoot, /persisted\.screen === 'rate'[\s\S]*userStateRef\.current\.sessions\.some/);
});

test('ordinary local persistence reports failures and retries pending state on foreground', () => {
  assert.match(appRoot, /persistUserState\(userState, ownerIdRef\.current\)\.catch/);
  assert.match(appRoot, /persistenceBarrierRef\.current\.retry\(\)/);
});

test('font timeout unlocks both the intro memo and the dashboard pager', () => {
  assert.match(appRoot, /\}, \[activeSession, loading, fontsLoaded, fontsTimedOut,/);
  assert.match(appRoot, /const isDashboardReady = !loading && \(fontsLoaded \|\| fontsTimedOut\)/);
});

test('auth deep links reconcile the verified callback identity before navigation', () => {
  const deepLinkStart = appRoot.indexOf('// Deep-link handler');
  const deepLinks = appRoot.slice(deepLinkStart, appRoot.indexOf('useEffect(() => {', deepLinkStart + 500));
  assert.match(appRoot, /const result = await establishSessionFromUrl\(url\)/);
  assert.match(appRoot, /expectedUserId: result\.userId/);
  assert.match(appRoot, /setPasswordRecoveryUserId\(result\.userId\)/);
  assert.match(appRoot, /result\.kind === 'recovery'/);
  assert.match(appRoot, /Email confirmed/);
  assert.ok(deepLinks.indexOf('establishSessionFromUrl(url)') < deepLinks.indexOf('invalidateCloudAuthorization()'));
  assert.match(appRoot, /ownerIdRef\.current !== session\.user\.id[\s\S]*invalidateCloudAuthorization\(\)/);
  assert.doesNotMatch(appRoot, /await establishSessionFromUrl\(url as string\);\s*setScreen\('resetPassword'\)/);
});

test('AppRoot exposes cloud-sync state and treats reconciliation exceptions as incomplete sign-in', () => {
  const signedIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  assert.ok(appRoot.includes('const [cloudSyncStatus, setCloudSyncStatus]'));
  assert.ok(appRoot.includes('syncStatus={cloudSyncStatus}'));
  assert.match(signedIn, /catch \(error\)/);
  assert.ok(signedIn.includes("kind: 'error'"));
  assert.ok(signedIn.includes('rollbackIncompleteSignIn'));
});

test('unrelated preference edits do not reschedule notification work', () => {
  assert.ok(appRoot.includes('notificationSettingsChanged'));
  assert.ok(appRoot.includes('if (!notificationSettingsChanged) return;'));
});

test('custom Plan Session durations persist in user preferences', () => {
  assert.ok(appRoot.includes('onAddCustomDuration={duration =>'));
  assert.ok(appRoot.includes('customDurations: [...customDurations, duration].sort'));
});

test('personal best keeps its extended dismiss time even when folded into a level-up', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  // The celebration payload tracks whether a PB was detected on this rep as its
  // own boolean, independent of whether `personalBest` itself got nulled out
  // for folding into the level-up receipt line.
  assert.ok(saveRating.includes('personalBestDetected: Boolean(detectedPersonalBest)'));
  assert.ok(saveRating.indexOf('const personalBest = levelUpPayload ? null : detectedPersonalBest;')
    < saveRating.indexOf('personalBestDetected: Boolean(detectedPersonalBest)'));
  // autoDismissMs must key off that boolean, not off celebration.personalBest --
  // otherwise a rep that shows MORE text (the folded-in PB line) gets LESS time.
  assert.ok(appRoot.includes("autoDismissMs={celebration?.stats?.personalBestDetected ? 4200 : undefined}"));
  assert.ok(!appRoot.includes('autoDismissMs={celebration?.personalBest ?'));
});

test('all newly-completed challenges are surfaced, not just the first', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  // Both the staminaLabel-folding path and the queued-celebration path join
  // every newly-completed challenge's name, not just newlyCompleted[0].
  assert.ok(saveRating.includes("newlyCompleted.map(challenge => challenge.name).join(', ')"));
  assert.ok(saveRating.includes("setPendingChallengeCelebration({ name: newlyCompleted.map(challenge => challenge.name).join(', ') });"));
  // Guard against regressing back to only ever reading the first completed challenge.
  assert.ok(!saveRating.includes('newlyCompleted[0]'));
});

test('level-up folding of personal best and challenge completions is expressed exactly once', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  // The "fold PB (+ challenges) into the level-up receipt line" rule, and the
  // setLevelUp(levelUpPayload) call, must both live inside one consolidated
  // `if (levelUpPayload)` block -- not two separate, non-adjacent checks.
  const levelUpBranchMatches = saveRating.match(/if \(levelUpPayload\) \{/g) || [];
  assert.strictEqual(levelUpBranchMatches.length, 1);
  assert.ok(!saveRating.includes('else if (levelUpPayload && detectedPersonalBest)'));
  assert.ok(saveRating.includes('else if (newlyCompleted.length > 0) {'));
  // Priority ordering preserved: level-up still outranks a standalone personal best
  // and a standalone challenge celebration (both fold into staminaLabel, no separate screen).
  assert.ok(saveRating.indexOf('const personalBest = levelUpPayload ? null : detectedPersonalBest;')
    < saveRating.indexOf('if (levelUpPayload) {'));
});

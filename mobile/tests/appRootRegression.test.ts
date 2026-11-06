import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const appScreens = fs.readFileSync(path.join(__dirname, '../src/screens/AppScreens.tsx'), 'utf8');
const onboardingScreen = fs.readFileSync(path.join(__dirname, '../src/screens/OnboardingScreen.tsx'), 'utf8');
const paywallView = fs.readFileSync(path.join(__dirname, '../src/shared/components/PaywallView.tsx'), 'utf8');
const upgradePaywallSheet = fs.readFileSync(path.join(__dirname, '../src/shared/components/UpgradePaywallSheet.tsx'), 'utf8');
const onboarding = onboardingScreen;
const analyticsScreen = fs.readFileSync(path.join(__dirname, '../src/screens/AnalyticsScreen.tsx'), 'utf8');
const dashboard = fs.readFileSync(path.join(__dirname, '../src/screens/DashboardScreen.tsx'), 'utf8');
const logScreen = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');
const planSession = fs.readFileSync(path.join(__dirname, '../src/screens/PlanSessionScreen.tsx'), 'utf8');
const settingsScreen = fs.readFileSync(path.join(__dirname, '../src/screens/SettingsScreen.tsx'), 'utf8');
const ritualScreen = fs.readFileSync(path.join(__dirname, '../src/screens/RitualScreen.tsx'), 'utf8');
const paywallSheet = upgradePaywallSheet;
const screenTypes = fs.readFileSync(path.join(__dirname, '../src/screens/types.ts'), 'utf8');
const sessionHelpers = fs.readFileSync(path.join(__dirname, '../src/shared/lib/sessionHelpers.ts'), 'utf8');
const cloudSync = fs.readFileSync(path.join(__dirname, '../src/supabase/useCloudSync.ts'), 'utf8');

test('AppRoot ends stale and account-boundary Live Activities through the row-deactivating helper', () => {
  assert.ok(appRoot.includes('void endRepLiveActivity(activityId);'), 'account-boundary clear');
  assert.ok(appRoot.includes('void endRepLiveActivity(persisted.liveActivityId);'), 'stale prompt');
  assert.ok(appRoot.includes('endActivity: endRepLiveActivity,'), 'stale recovery');
  assert.ok(!appRoot.includes('endLiveActivity('), 'no direct native end skips the server deactivation');
});

test('AppRoot retries a missing paywall price before refusing the purchase', () => {
  const upgrade = appRoot.slice(appRoot.indexOf('const handleUpgrade'), appRoot.indexOf('const handleRestorePurchases'));
  const priceFetch = upgrade.indexOf('const latestPlanDetails = await getRevenueCatPlanDetails(ownerId)');
  const missingDisplayedPrice = upgrade.indexOf('if (!displayedDetails)');
  const purchase = upgrade.indexOf('purchaseRevenueCatPlan(ownerId, plan)');

  assert.ok(priceFetch >= 0 && priceFetch < missingDisplayedPrice);
  assert.ok(missingDisplayedPrice < purchase);
  assert.ok(upgrade.indexOf('setRevenueCatPlanDetails(latestPlanDetails)') < purchase);
});

test('paywall offers a price retry after the initial offering lookup fails', () => {
  assert.ok(paywallView.includes('const canRetryPrice ='));
  assert.ok(paywallView.includes("canRetryPrice ? 'Retry price'"));
});

test('Onboarding completes a pending purchase when a later entitlement update confirms it', () => {
  assert.match(onboardingScreen, /billingStatus\?\.status !== 'pending'[\s\S]*?hasPremiumEntitlement[\s\S]*?pendingPurchasePlanRef\.current/);
  assert.ok(onboardingScreen.includes("pendingPurchasePlanRef.current = result.status === 'pending' ? selectedPlan : null"));
  assert.ok(onboardingScreen.includes('complete(approvedPlan)'));
  const onboardingRender = appRoot.slice(appRoot.indexOf('<Onboarding'), appRoot.indexOf('onComplete={(trainingFrequency'));
  assert.ok(onboardingRender.includes('hasPremiumEntitlement={hasPremiumEntitlement}'));
});

test('in-app paywalls dismiss after a pending purchase becomes entitled', () => {
  assert.match(upgradePaywallSheet, /if \(visible && billingStatus\?\.status === 'pending' && hasPremiumEntitlement\) \{\s*onClose\(\);/);

  const screenFiles = ['AnalyticsScreen.tsx', 'PlanSessionScreen.tsx', 'RitualScreen.tsx', 'LogScreen.tsx', 'SettingsScreen.tsx'];
  for (const file of screenFiles) {
    const source = fs.readFileSync(path.join(__dirname, '../src/screens', file), 'utf8');
    const paywallUses = [...source.matchAll(/<UpgradePaywallSheet\b[\s\S]*?\/>/g)].map(([use]) => use);
    assert.ok(paywallUses.length > 0, `${file} should use UpgradePaywallSheet`);
    for (const use of paywallUses) {
      assert.ok(use.includes('hasPremiumEntitlement={hasPremiumEntitlement}'), `${file} should pass active entitlement to each paywall`);
    }
  }
});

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
  assert.ok(saveRating.indexOf('const { state: synced, newlyCompleted }') < saveRating.indexOf('setUserStateAndRef(durableState)'));
  assert.ok(saveRating.indexOf('setUserStateAndRef(durableState)') < saveRating.indexOf('if (newlyCompleted.length > 0)'));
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

// TEM-276: analytics consent is restored once at launch. Sign-out, a rolled-back sign-in and
// account deletion reset the analytics identity only after the account change succeeded.
test('analytics consent and identity follow launch, sign-out, rollback and account deletion', () => {
  const signedOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  const rollback = appRoot.slice(appRoot.indexOf('const rollbackIncompleteSignIn'), appRoot.indexOf('// After a successful sign-in'));
  assert.strictEqual(appRoot.split('restoreAnalyticsConsent()').length - 1, 1, 'restored once at launch');
  assert.ok(signedOut.indexOf('if (!outcome.ok)') < signedOut.indexOf('resetAnalyticsIdentity();'), 'sign-out resets after success');
  assert.ok(deletion.indexOf('if (!outcome.ok)') < deletion.indexOf('resetAnalyticsIdentity();'), 'deletion resets after success');
  assert.ok(!rollback.includes('resetAnalyticsIdentity();'), 'rolled-back sign-out is reset by the auth listener');
});

// TEM-276: AppRoot loads and saves analytics consent once. Settings renders the state it is given.
test('AppRoot loads and saves analytics consent and passes the state to Settings', () => {
  const loadStart = appRoot.indexOf('const loadAnalyticsConsent');
  const updateStart = appRoot.indexOf('const updateAnalyticsConsent');
  assert.ok(loadStart >= 0 && updateStart >= 0, 'load and save handlers exist in AppRoot');
  const load = appRoot.slice(loadStart, appRoot.indexOf('useEffect(() => { void loadAnalyticsConsent(); }, []);', loadStart));
  const update = appRoot.slice(updateStart, appRoot.indexOf('}, [analyticsConsentSaving]);', updateStart));
  const persisted = update.indexOf('await setAnalyticsConsent(next)');
  assert.ok(load.includes('await restoreAnalyticsConsent()'), 'AppRoot loads consent');
  assert.ok(appRoot.includes('useEffect(() => { void loadAnalyticsConsent(); }, []);'), 'consent loads once at launch');
  assert.ok(persisted >= 0, 'AppRoot saves consent');
  assert.ok(update.indexOf("track('analytics_consent_changed'") > persisted, 'telemetry only after persistence');
  const settingsStart = appRoot.indexOf('<SettingsView');
  assert.ok(settingsStart >= 0, 'SettingsView is rendered by AppRoot');
  const settingsProps = appRoot.slice(settingsStart, appRoot.indexOf('/>', settingsStart));
  for (const prop of [
    'analyticsConsent={analyticsConsent}',
    'analyticsConsentReady={analyticsConsentReady}',
    'analyticsConsentSaving={analyticsConsentSaving}',
    'analyticsConsentError={analyticsConsentError}',
    'analyticsConsentRetryChoice={analyticsConsentRetryChoice}',
    'onLoadAnalyticsConsent={loadAnalyticsConsent}',
    'onUpdateAnalyticsConsent={updateAnalyticsConsent}',
  ]) {
    assert.ok(settingsProps.includes(prop), `Settings receives ${prop}`);
  }
  const memoStart = appRoot.indexOf('const content = useMemo');
  const memoEnd = appRoot.indexOf('\n  const isDashboardReady', memoStart);
  const memo = appRoot.slice(memoStart, memoEnd);
  const dependencies = memo.slice(memo.lastIndexOf('}, ['));
  for (const state of ['analyticsConsent', 'analyticsConsentReady', 'analyticsConsentSaving', 'analyticsConsentError', 'analyticsConsentRetryChoice', 'loadAnalyticsConsent', 'updateAnalyticsConsent']) {
    assert.ok(dependencies.includes(state), `Settings memo refreshes when ${state} changes`);
  }
});

test('AppRoot binds feedback submission to the owner of the Settings form', () => {
  const handlerStart = appRoot.indexOf('const handleSubmitFeedback');
  const settingsStart = appRoot.indexOf('<SettingsView');
  assert.ok(handlerStart >= 0, 'AppRoot owns the feedback handler');
  const handler = appRoot.slice(handlerStart, settingsStart);
  assert.ok(handler.includes('submitFeedbackForCurrentOwner('), 'AppRoot delegates to the owner-guarded feedback helper');
  assert.ok(handler.includes('expectedOwnerId'), 'the form owner is captured at submit time');
  assert.ok(handler.includes('getSyncUserId'), 'the current auth user is resolved by AppRoot');
  assert.ok(handler.includes('getCurrentOwnerId: () => authenticatedOwnerIdRef.current'), 'the current owner is rechecked after auth lookup');
  assert.ok(handler.includes('isAccountBoundaryInProgress'), 'feedback is blocked during account transitions');
  const settingsProps = appRoot.slice(settingsStart, appRoot.indexOf('/>', settingsStart));
  assert.ok(settingsProps.includes('isSignedIn={Boolean(authenticatedOwnerIdRef.current)}'));
  assert.ok(settingsProps.includes('feedbackOwnerId={authenticatedOwnerIdRef.current}'));
  assert.ok(settingsProps.includes('onSubmitFeedback={handleSubmitFeedback}'));
});

// TEM-276: AppRoot injects the supabase-layer identity writer at module load, before any consent or owner
// call. Without Supabase config the writer is null, so PostHog starts nothing.
test('AppRoot injects the supabase-layer identity writer into PostHog at module scope', () => {
  const injection = 'setPosthogIdentityMappingWriter(isSupabaseConfigured ? persistPosthogIdentityMapping : null);';
  assert.ok(appRoot.includes("import { persistPosthogIdentityMapping } from '../supabase/posthogIdentityMapping';"), 'the writer comes from the supabase layer');
  assert.strictEqual(appRoot.split(injection).length - 1, 1, 'injected exactly once');
  assert.ok(appRoot.indexOf(injection) < appRoot.indexOf('export default function App()'), 'injected at module scope, above the App component');
});

test('analytics maps only verified permanent account owners', () => {
  const ownershipVerified = appRoot.slice(
    appRoot.indexOf('const handleOwnershipVerified'),
    appRoot.indexOf('const cloudSyncAuthorizationRef'),
  );
  const signIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleStandardSignIn'));
  assert.ok(ownershipVerified.includes('!isPermanentAuthUser(data.user)'));
  const ownerGuardIndex = ownershipVerified.indexOf('isAuthOwnerLookupCurrent(');
  const refreshIndex = ownershipVerified.indexOf('refreshAnalyticsIdentity(userId)');
  assert.ok(ownerGuardIndex >= 0);
  assert.ok(refreshIndex > ownerGuardIndex);
  assert.ok(signIn.includes('!isPermanentAuthUser(data.user)'));
  assert.ok(signIn.includes('refreshAnalyticsIdentity(userId)'));
});

test('auth identity changes reset analytics for account switches and server-side sign-out', () => {
  const authListener = appRoot.slice(
    appRoot.indexOf('const { data: sub } = supabase.auth.onAuthStateChange'),
    appRoot.indexOf('return () => sub.subscription.unsubscribe()'),
  );
  const rollback = appRoot.slice(appRoot.indexOf('const rollbackIncompleteSignIn'), appRoot.indexOf('// After a successful sign-in'));
  assert.ok(authListener.includes('shouldResetAnalyticsIdentity(event, previousAuthOwnerId, authenticatedOwnerId)'));
  assert.match(authListener, /!isAccountBoundaryInProgress\(\)[\s\S]*?resetAnalyticsIdentity\(\)/);
  assert.ok(!rollback.includes('resetAnalyticsIdentity();'), 'the auth listener owns the rolled-back sign-out reset');
});

test('onboarding emits static start, step-view, step-complete and completion events from its real flow', () => {
  assert.ok(onboarding.includes("track('onboarding_started')"));
  assert.ok(onboarding.includes('ONBOARDING_STEP_IDS[step - 1]'));
  assert.ok(onboarding.includes("track('onboarding_step_viewed'"));
  assert.ok(onboarding.includes("track('onboarding_step_completed'"));
  const completion = onboarding.slice(onboarding.indexOf('const complete ='), onboarding.indexOf('const handleSelectPlan'));
  assert.ok(completion.includes("track('onboarding_completed')"));
  assert.ok(completion.includes("track('onboarding_step_completed'"));
  assert.ok(!completion.includes("track('onboarding_exited'"));
  assert.ok(completion.includes('onComplete('));
});

test('emergency urge-surf completion emits its dedicated event without route data', () => {
  const emergencySurf = appRoot.slice(appRoot.indexOf('const handleCompleteEmergencyUrge'), appRoot.indexOf('const shellScreens'));
  assert.ok(emergencySurf.includes("track('urge_surf_completed')"));
  assert.ok(emergencySurf.includes("track('urge_logged', { context: 'outside_rep' })"));
  assert.ok(!/track\('urge_surf_completed',/.test(emergencySurf));
  const dashboard = appRoot.slice(appRoot.indexOf('const dashboardTab'), appRoot.indexOf('const logTab'));
  assert.match(dashboard, /onEmergencyClick=\{\(\) => \{\s*track\('urge_surf_started'\);\s*setEmergencyOpen\(true\);\s*\}\}/);
});

test('recovery and analytics events occur only when their actual screens or saves complete', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const resetEvent = saveRating.indexOf("track('reset_completed')");
  assert.ok(resetEvent > saveRating.indexOf('if (!persisted) throw new Error'));
  assert.match(saveRating.slice(resetEvent - 80, resetEvent), /status === 'recovery'/);
  assert.match(analyticsScreen, /if \(isActive\) track\('analytics_viewed'\)/);
});

test('AppRoot retries screen telemetry after consent and verified identity changes', () => {
  assert.ok(
    /useEffect\(\(\) => \{\s*if \(analyticsConsentReady\) trackScreen\(screen\);\s*\}, \[screen, analyticsConsentReady, analyticsConsent, analyticsIdentityVersion\]\);/.test(appRoot),
    'screen tracking must wait for consent readiness and retry when consent or identity changes',
  );
  const refreshStart = appRoot.indexOf('const refreshAnalyticsIdentity =');
  const refreshEnd = appRoot.indexOf('// Read inside the deep-link handler', refreshStart);
  assert.ok(refreshStart >= 0);
  const refresh = appRoot.slice(refreshStart, refreshEnd);
  assert.ok(refresh.includes('await setAnalyticsIdentityOwner(userId)'));
  assert.ok(refresh.includes('setAnalyticsIdentityVersion(version => version + 1)'));
  assert.ok(appRoot.includes('void refreshAnalyticsIdentity(userId);'));
});

test('rep_started is emitted at actual start with the correct static source for dashboard entries', () => {
  const startSession = appRoot.slice(appRoot.indexOf('const handleStartSession'), appRoot.indexOf('const handleStartRecommended'));
  const recommendedStart = appRoot.slice(appRoot.indexOf('const handleStartRecommended'), appRoot.indexOf('const handleResumeTomorrowsTask'));
  const ritualStart = appRoot.slice(appRoot.indexOf('onStart={ritual =>'), appRoot.indexOf('onBack={() => {', appRoot.indexOf('onStart={ritual =>')));
  assert.ok(startSession.includes("track('rep_started', { source, mode, planned_duration_bucket }"));
  assert.ok(recommendedStart.includes("source: RepStartSource = 'quick_rep'"));
  assert.ok(ritualStart.includes("track('rep_started', { source: pendingRepStartSourceRef.current, mode: pendingSession.mode, planned_duration_bucket }"));
  assert.ok(dashboard.includes("onStartRep(recommended, 'quick_rep')"));
  assert.ok(dashboard.includes("onStartRep({ ...quickRep, durationMinutes: firstRunDuration }, 'quick_rep')"));
  assert.ok(dashboard.includes("scheduledRepId: dueRep.id"));
  assert.ok(dashboard.includes("}, 'scheduled')"));
});

test('the guided onboarding sample emits rep_started only when the user starts it', () => {
  const startIndex = onboarding.indexOf('const startRep =');
  assert.ok(startIndex >= 0);
  const startRep = onboarding.slice(startIndex, onboarding.indexOf('// Entrance fade', startIndex));
  assert.ok(startRep.includes('durationBucket(GUIDED_REP_TARGET)'));
  assert.ok(startRep.includes("track('rep_started', { source: 'onboarding_sample', planned_duration_bucket })"));
  assert.ok(startRep.includes("setPhase('running')"));
});

test('rep_saved is emitted only after durable save and excludes emergency surfs', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const eventIndex = saveRating.indexOf("track('rep_saved'");
  assert.ok(eventIndex > saveRating.indexOf('if (!persisted) throw new Error'));
  assert.ok(eventIndex > saveRating.indexOf('setUserStateAndRef(durableState)'));
  assert.ok(saveRating.includes('if (!savedSession.isEmergencyUrge)'));
  assert.ok(saveRating.includes('durationBucket(savedSession.durationSeconds)'));
  assert.ok(saveRating.includes("status === 'completed' ? 'clean' : status === 'failed' ? 'escaped' : status"));
  assert.ok(saveRating.includes("urge_count_bucket: urgeCount >= 2 ? '2+' : String(urgeCount)"));
});

test('log_entry_edited is emitted only after a valid edit reaches the update callback', () => {
  const saveEdit = logScreen.slice(logScreen.indexOf('const saveEdit ='), logScreen.indexOf('const activeCategoryNames'));
  const updateIndex = saveEdit.indexOf('onUpdateSession(updated)');
  const eventIndex = saveEdit.indexOf("track('log_entry_edited')");
  assert.ok(updateIndex >= 0);
  assert.ok(eventIndex > updateIndex);
});

test('log_entry_edited also covers real category changes without sending category values', () => {
  const start = logScreen.indexOf('const handleCategoryChange =');
  const categoryChange = logScreen.slice(start, logScreen.indexOf('return (', start));
  const updateIndex = categoryChange.indexOf('onUpdateSession(updated)');
  const eventIndex = categoryChange.indexOf("track('log_entry_edited')");
  assert.ok(categoryChange.includes('if ((selected.category ?? null) === name) return;'));
  assert.ok(updateIndex > 0);
  assert.ok(eventIndex > updateIndex);
  assert.ok(!/track\('log_entry_edited',/.test(categoryChange));
});

test('paywall interactions emit static telemetry at every paywall surface', () => {
  for (const [source, surface, count] of [
    [analyticsScreen, 'analytics', 3],
    [logScreen, 'log', 2],
    [planSession, 'plan_session', 1],
    [settingsScreen, 'settings', 1],
    [ritualScreen, 'ritual', 1],
  ] as const) {
    assert.strictEqual((source.match(/<UpgradePaywallSheet\b/g) ?? []).length, count);
    assert.strictEqual((source.match(new RegExp(`surface="${surface}"`, 'g')) ?? []).length, count);
  }

  assert.ok(paywallSheet.includes("track('paywall_viewed', { surface })"));
  assert.ok(paywallSheet.includes("track('paywall_plan_selected', { surface, plan })"));
  assert.ok(paywallSheet.includes("track('paywall_continue', { surface, plan: selectedPlan })"));
  assert.ok(paywallSheet.includes("track('paywall_dismissed', { surface, plan: selectedPlan })"));
  assert.ok(paywallSheet.includes('onRequestClose={handleClose}'));
  assert.ok(paywallSheet.includes('onClose={handleClose}'));

  assert.ok(onboarding.includes("track('paywall_viewed', { surface: 'onboarding' })"));
  assert.ok(onboarding.includes("track('paywall_plan_selected', { surface: 'onboarding', plan })"));
  assert.ok(onboarding.includes("track('paywall_continue', { surface: 'onboarding', plan: selectedPlan })"));
  assert.ok(onboarding.includes("track('paywall_dismissed', { surface: 'onboarding', plan: selectedPlan })"));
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
    appRoot.indexOf('calendarStore={repsCalendarStore}'),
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
  assert.match(appRoot, /setUserStateAndRef\(\{ \.\.\.base, repCategories \}\)/);
});

test('an earlier AppRoot passive effect cannot roll back a later queued user-state update', () => {
  type TestState = Readonly<{ value: string }>;
  type StateAction = TestState | ((previous: TestState) => TestState);
  const initialState = Object.freeze({ value: 'initial' });
  const committedState = Object.freeze({ value: 'committed A' });
  const queuedState = Object.freeze({ value: 'queued B' });
  const userStateRef: { current: TestState } = { current: initialState };
  let renderedState: TestState = initialState;
  const rawWrites: TestState[] = [];
  const setterStart = appRoot.indexOf('const setUserState = useCallback(');
  const helperStart = appRoot.indexOf('const setUserStateAndRef = useCallback(');
  const setterEnd = appRoot.indexOf('\n  // Which account', setterStart);
  assert.ok(setterStart >= 0 && setterEnd > setterStart, 'AppRoot setter source is available');
  const setterSource = appRoot.slice(helperStart >= 0 && helperStart < setterStart ? helperStart : setterStart, setterEnd);
  const compiledSetter = ts.transpileModule(`${setterSource}\nreturn setUserState;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const createSetter = new Function(
    'useCallback',
    'userStateRef',
    'setUserStateRaw',
    'prepareUserState',
    compiledSetter,
  ) as (
    useCallback: (callback: unknown, dependencies?: unknown[]) => unknown,
    ref: { current: TestState },
    setRaw: (state: TestState) => void,
    prepare: (previous: TestState, next: TestState) => TestState,
  ) => (action: StateAction) => void;
  const setUserState = createSetter(
    callback => callback,
    userStateRef,
    state => {
      renderedState = state;
      rawWrites.push(state);
    },
    (_previous, next) => next,
  );
  let updaterCalls = 0;
  setUserState(previous => {
    updaterCalls += 1;
    assert.strictEqual(previous, initialState);
    return committedState;
  });

  // Model React committing A and holding its passive effect until after B is queued.
  const passiveEffect = appRoot.match(/useEffect\(\(\) => \{\s*(userStateRef\.current = userState;)\s*\}, \[userState\]\);/);
  const pendingPassiveEffects: Array<() => void> = [];
  if (passiveEffect?.[1]) {
    const createPassiveEffect = new Function(
      'userStateRef',
      'userState',
      `return () => { ${passiveEffect[1]} };`,
    ) as (ref: { current: TestState }, state: TestState) => () => void;
    pendingPassiveEffects.push(createPassiveEffect(userStateRef, renderedState));
  }
  assert.strictEqual(renderedState, committedState, 'A has committed before its passive effect runs');

  setUserState(previous => {
    updaterCalls += 1;
    assert.strictEqual(previous, committedState);
    return queuedState;
  });
  pendingPassiveEffects.forEach(effect => effect());

  assert.strictEqual(userStateRef.current, queuedState, 'A passive effect must not roll the ref back from B to A');
  assert.strictEqual(updaterCalls, 2, 'each queued updater runs exactly once');
  assert.deepStrictEqual(rawWrites, [committedState, queuedState], 'each prepared state is written once');
  assert.deepStrictEqual(initialState, { value: 'initial' });
  assert.deepStrictEqual(committedState, { value: 'committed A' });
  assert.deepStrictEqual(queuedState, { value: 'queued B' });
  assert.ok(!appRoot.includes('userStateRef.current = userState;'), 'no passive effect can overwrite a pending ref update');
});

test('AppRoot raw state replacement synchronizes the ref before writing React state', () => {
  type TestState = Readonly<{ value: string }>;
  const initialState: TestState = Object.freeze({ value: 'initial' });
  const loadedState = Object.freeze({ value: 'loaded' });
  const userStateRef: { current: TestState } = { current: initialState };
  const helperStart = appRoot.indexOf('const setUserStateAndRef = useCallback(');
  const helperEnd = appRoot.indexOf('\n  const setUserState =', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'AppRoot raw replacement helper is available');
  const compiledHelper = ts.transpileModule(`${appRoot.slice(helperStart, helperEnd)}\nreturn setUserStateAndRef;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const createHelper = new Function('useCallback', 'userStateRef', 'setUserStateRaw', compiledHelper) as (
    useCallback: (callback: unknown, dependencies?: unknown[]) => unknown,
    ref: { current: TestState },
    setRaw: (state: TestState) => void,
  ) => (state: TestState) => void;
  let reactState = initialState;
  let rawWriteCount = 0;
  const setUserStateAndRef = createHelper(
    callback => callback,
    userStateRef,
    state => {
      assert.strictEqual(userStateRef.current, state, 'ref is current before React receives the replacement');
      reactState = state;
      rawWriteCount += 1;
    },
  );
  setUserStateAndRef(loadedState);

  assert.strictEqual(userStateRef.current, loadedState);
  assert.strictEqual(reactState, loadedState);
  assert.strictEqual(rawWriteCount, 1);
  assert.strictEqual((appRoot.match(/setUserStateRaw\(/g) ?? []).length, 1, 'raw React setter is contained by the ref-aware helper');
  const signIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  const adoptionStart = signIn.indexOf('const commitSignInAdoption');
  const adoptionEnd = signIn.indexOf('const rollBackAdoption', adoptionStart);
  const adoption = signIn.slice(adoptionStart, adoptionEnd);
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  assert.ok(adoption.includes('setUserState(next)'), 'owner adoption uses the ref-aware state wrapper');
  assert.ok(!adoption.includes('userStateRef.current = next;'), 'owner adoption cannot replace its prepared state ref with a stale raw value');
  assert.ok(signIn.includes('setUserStateAndRef(previousState)'), 'failed owner adoption restores state and ref together');
  assert.ok(signOut.includes('setUserStateAndRef(freshState)'), 'sign-out replaces state and ref together');
  assert.ok(deletion.includes('setUserStateAndRef(freshState)'), 'account deletion replaces state and ref together');
  const plannedRepSave = appRoot.slice(appRoot.indexOf('const persistPlannedReps'), appRoot.indexOf('const handleSavePlannedRep'));
  assert.ok(plannedRepSave.includes('userStateRef.current = committedState'), 'plan-save persistence keeps its exact committed snapshot');
});

test('unreadable startup state reaches the existing recovery boundary without opening persistence', () => {
  assert.ok(appRoot.includes('hydrateUserStateForApp(loadUserState, persistenceBarrierRef.current)'));
  assert.ok(appRoot.includes('setUserStateAndRef({ ...base, repCategories })'));
  assert.ok(appRoot.includes('setUserStateAndRef({ ...EMPTY_STATE, repCategories })'));
  assert.ok(appRoot.includes("if (result.status === 'unreadable')"));
  assert.ok(appRoot.includes('setUnreadableUserStateError(result.error)'));
  assert.ok(appRoot.includes('if (unreadableUserStateError) throw unreadableUserStateError;'));
});

test('account exit prepares a durable local reset before remote sign-out or deletion', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  assert.ok(signOut.indexOf('prepareLocalAccountReset(freshState)') < signOut.indexOf('authSignOut()'));
  assert.ok(signOut.includes('runAccountReset(() => completeLocalAccountReset'));
  assert.ok(signOut.includes('createFreshSignedOutState()'));
  assert.ok(signOut.includes('ownerIdRef.current = null'));
  assert.ok(deletion.indexOf('prepareLocalAccountReset(freshState, { deletesAccount: true })') < deletion.indexOf('deleteAccount(authorizationCode)'));
  // F-058: deletion uses the copy-aware reset, so the old-data copy is removed with the account.
  assert.ok(deletion.includes('runAccountReset(() => completeLocalAccountDeletion(freshState))'));
  assert.ok(deletion.includes('createFreshInstallState()'));
});

test('account deletion re-authenticates with Apple before any state change, Live Activity deactivation, or wipe', () => {
  const start = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const deletion = appRoot.slice(start, appRoot.indexOf('// Deep-link handler', start));
  const reauth = deletion.indexOf('await reauthenticateWithAppleForDeletion()');
  const appleCheck = deletion.indexOf('await isAppleAccount()');
  assert.ok(reauth >= 0, 'deletion must re-authenticate with Apple');
  assert.ok(appleCheck >= 0 && appleCheck < reauth, 'check for an Apple account before re-authenticating');
  assert.ok(deletion.indexOf('if (isAccountBoundaryInProgress()) return;') < appleCheck, 'keep the boundary guard first');
  assert.ok(deletion.indexOf('const initiatingUserId = ownerIdRef.current;') < reauth, 'capture the owner before the Apple sheet');
  for (const stateChange of [
    'signInTokenRef.current += 1;',
    'setActiveRepBoundaryInProgress(true);',
    'await deactivateLiveActivityPushBeforeSignOut(',
    'await prepareLocalAccountReset(',
    'await writeActiveRep(null);',
    'outcome = await deleteAccount(authorizationCode);',
  ]) {
    const index = deletion.indexOf(stateChange);
    assert.ok(index >= 0, `deletion is missing: ${stateChange}`);
    assert.ok(reauth < index, `re-auth must run before: ${stateChange}`);
  }
});

test('account deletion sends the Apple authorization code only after a successful re-auth', () => {
  const start = appRoot.indexOf('const handleDeleteAccount = useCallback(async () => {');
  const deletion = appRoot.slice(start, appRoot.indexOf('// Deep-link handler', start));
  const reauth = deletion.indexOf('await reauthenticateWithAppleForDeletion()');
  const stateChange = deletion.indexOf('signInTokenRef.current += 1;');
  assert.ok(reauth >= 0 && stateChange > reauth, 'expected the re-auth block before the first state change');
  const reauthBlock = deletion.slice(reauth, stateChange);
  // A cancel returns silently; any other failure shows the message. Neither touches local state.
  assert.match(reauthBlock, /if \(!reauth\.ok\) \{\s*if \(!reauth\.cancelled\) Alert\.alert\('Delete failed', reauth\.message\);\s*return;\s*\}/);
  assert.match(reauthBlock, /authorizationCode = reauth\.authorizationCode;/);
  assert.match(reauthBlock, /if \(isAccountBoundaryInProgress\(\)\) return;/, 'a boundary that starts during the Apple sheet must still block deletion');
  // Non-Apple accounts never set the code, so they reach deleteAccount(undefined).
  assert.match(deletion, /let authorizationCode: string \| undefined;/);
  assert.ok(deletion.includes('outcome = await deleteAccount(authorizationCode);'));
});

test('failed sign-out and deletion cancel reset markers before awaiting rep rollback', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));

  for (const block of [signOut, deletion]) {
    const prepare = block.indexOf('await prepareLocalAccountReset(');
    const prepareCatch = block.indexOf('catch (error) {', prepare);
    const clear = block.indexOf('await writeActiveRep(null);', prepare);
    const clearCatch = block.indexOf('catch (error) {', clear);
    const remoteAction = block.indexOf('let outcome:', clear);
    const prepareFailure = block.slice(prepareCatch, clear);
    const clearFailure = block.slice(clearCatch, remoteAction);

    assert.ok(prepareFailure.indexOf('await cancelLocalAccountReset()')
      < prepareFailure.indexOf('await restoreActiveRepAfterFailedAccountExit('));
    assert.ok(clearFailure.indexOf('await cancelLocalAccountReset()')
      < clearFailure.indexOf('await restoreActiveRepAfterFailedAccountExit('));
  }
});

test('a failed remote account deletion cancels the prepared wipe and restores the rep', () => {
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  const failureStart = deletion.indexOf('if (!outcome.ok)');
  const failureEnd = deletion.indexOf('return;', failureStart) + 'return;'.length;
  const failure = deletion.slice(failureStart, failureEnd);

  assert.ok(failure.includes('await cancelLocalAccountReset()'));
  assert.ok(failure.includes('await restoreActiveRepAfterFailedAccountExit('));
  assert.ok(failure.indexOf('await cancelLocalAccountReset()') < failure.indexOf('await restoreActiveRepAfterFailedAccountExit('));
  assert.ok(failure.includes("Alert.alert('Delete failed'"));
  assert.ok(!failure.includes('completeLocalAccountDeletion'));
});

test('sign-out and deletion revalidate the initiating account before remote cleanup and action', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));

  for (const [block, remoteAction] of [
    [signOut, 'outcome = await authSignOut();'],
    [deletion, 'outcome = await deleteAccount(authorizationCode);'],
  ]) {
    const capture = block.indexOf('const initiatingUserId = ownerIdRef.current;');
    const selectSnapshot = block.indexOf('selectActiveRepSnapshotForRollback(');
    const load = block.indexOf('await loadActiveRep()');
    const cleanup = block.indexOf('await deactivateLiveActivityPushBeforeSignOut(activityId, initiatingUserId)');
    const action = block.indexOf(remoteAction);
    const finalOwnerCheck = block.lastIndexOf('await isInitiatingAccountCurrent()', action);

    assert.ok(capture >= 0 && capture < selectSnapshot && selectSnapshot < load);
    assert.ok(block.includes('latestActiveRepWriteRef.current'));
    assert.ok(block.indexOf('const isInitiatingAccountCurrent = () => isCurrentAccountExitOwner(initiatingUserId);', capture) < load);
    assert.ok(cleanup > load, 'preflight cleanup must use the captured account id');
    assert.ok(finalOwnerCheck > cleanup && finalOwnerCheck < action);
  }

  const signedIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleStandardSignIn'));
  assert.ok(signedIn.includes('if (isAccountBoundaryInProgress()) return false;'));
  assert.ok(appRoot.includes('if ((boundaryAlreadyInProgress || activeRepBoundaryPreflightRef.current) && !force)'));
});

test('auth deep links are deferred until account-boundary cleanup is safe', () => {
  const callback = appRoot.slice(
    appRoot.indexOf('// Deep-link handler for password recovery'),
    appRoot.indexOf('// Dev/web hook so Playwright can exercise the routing'),
  );
  const boundaryCheck = callback.indexOf('isAccountBoundaryInProgress()');
  const establishSession = callback.indexOf('establishSessionFromUrl(url)');
  assert.ok(boundaryCheck >= 0 && boundaryCheck < establishSession,
    'do not establish a linked session while account cleanup is locked');
  assert.ok(callback.includes('pendingAuthCallbacksRef.current.push'),
    'retain callbacks received during the lock for processing after it ends');
  assert.ok(appRoot.includes('activeRepBoundaryInProgressRef.current || activeRepBoundaryPreflightRef.current'));
  assert.ok(appRoot.includes('processPendingAuthCallbacksRef.current()'),
    'drain deferred callbacks when the account-boundary lock is released');
});

test('active-rep owner preflight blocks starts before storage awaits and reads the screen afterward', () => {
  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  const startGuard = boundary.indexOf('activeRepBoundaryPreflightRef.current = true');
  const load = boundary.indexOf('await loadActiveRep()');
  assert.ok(startGuard >= 0 && startGuard < load,
    'block rep starts before awaiting the persisted owner snapshot');
  assert.ok(boundary.indexOf('const currentScreen = screenRef.current;') > load,
    'use the screen current after the asynchronous snapshot load');
  assert.ok(boundary.includes('persisted === null &&'));
  assert.ok(boundary.includes('shouldPreserveInMemoryActiveRepForAccountBoundary(memoryOwner, targetOwner, staleRecovery?.ownerId)'));
  assert.ok(boundary.includes('accountChangeRollback = await deactivateLiveActivityPushForAccountChange(activityId)'));
  assert.ok(boundary.includes('restoreLiveActivityPushAfterFailedAccountChange(activityId, accountChangeRollback)'));

  const startSession = appRoot.slice(
    appRoot.indexOf('const handleStartSession'),
    appRoot.indexOf('const handleStartRecommended'),
  );
  const guard = startSession.indexOf("const block = loading || isAccountBoundaryInProgress()");
  assert.ok(guard >= 0 && guard < startSession.indexOf('const now = Date.now();'));
  assert.ok(startSession.includes('authIdentityResolvedRef.current'));
  assert.ok(startSession.includes('ownerIdRef.current'));
  assert.ok(startSession.includes('authenticatedOwnerIdRef.current'));
  const authObserver = appRoot.slice(
    appRoot.indexOf('const observeAuthenticatedOwner'),
    appRoot.indexOf('const setActiveRepBoundaryInProgress'),
  );
  const identityResolved = authObserver.indexOf('authIdentityResolvedRef.current = true');
  const sameOwnerCheck = authObserver.indexOf('if (authenticatedOwnerIdRef.current === userId) {');
  assert.ok(identityResolved >= 0 && identityResolved < sameOwnerCheck);
  assert.ok(authObserver.includes('if (!wasResolved) void refreshRevenueCatEntitlement(userId, revenueCatAccountGenerationRef.current);'));
  assert.ok(sameOwnerCheck >= 0,
    'an observed signed-out/null session must also unblock local-only starts');

  for (const [start, end] of [
    ['const handleSignOut = useCallback(async () => {', 'const handleDeleteAccount'],
    ['const handleDeleteAccount = useCallback(async () => {', '// Deep-link handler'],
  ]) {
    const exitHandler = appRoot.slice(appRoot.indexOf(start), appRoot.indexOf(end, appRoot.indexOf(start)));
    assert.ok(exitHandler.includes('if (isAccountBoundaryInProgress()) return;'),
      'do not let a second account exit release an owner preflight lock');
  }
  const timerCancelStart = appRoot.lastIndexOf('onCancel={() => {');
  const timerCancel = appRoot.slice(timerCancelStart, appRoot.indexOf('const cancel = () => {', timerCancelStart));
  assert.ok(timerCancel.includes('if (isAccountBoundaryInProgress() || timerGeneration !== activeRepGenerationRef.current) return;'));
});

test('failed startup getUser results never resolve auth identity as signed out', () => {
  const lookup = appRoot.slice(
    appRoot.indexOf('supabase.auth.getUser().then('),
    appRoot.indexOf('const { data: sub }', appRoot.indexOf('supabase.auth.getUser().then(')),
  );
  assert.ok(lookup.includes('getOwnerIdFromAuthLookup(data.user, error)'));
  assert.ok(lookup.includes('const lookupStillCurrent = authSessionVersionRef.current === authSessionVersion;'));
  assert.ok(lookup.includes('if (lookupStillCurrent && initialOwnerId !== undefined) observeAuthenticatedOwner(initialOwnerId);'));
  assert.ok(lookup.includes('authenticatedOwnerIdRef.current === user.id'));
  assert.ok(lookup.includes('if (authSessionVersionRef.current !== authSessionVersion) return;'));
});

test('account verification rejects stale getUser results after an auth event or boundary', () => {
  const verification = appRoot.slice(
    appRoot.indexOf('const handleOwnershipVerified'),
    appRoot.indexOf('const cloudSyncAuthorizationRef'),
  );
  const capturedVersion = verification.indexOf('const authSessionVersion = authSessionVersionRef.current;');
  const lookup = verification.indexOf('await supabase.auth.getUser()');
  const currentCheck = verification.indexOf('isAuthOwnerLookupCurrent(');
  const stateUpdate = verification.indexOf('setAccountEmail(email)');

  assert.ok(capturedVersion >= 0 && capturedVersion < lookup);
  assert.ok(lookup < currentCheck && currentCheck < stateUpdate);
  assert.ok(verification.includes('ownerIdRef.current !== userId'));
  assert.ok(verification.includes('isAccountBoundaryInProgress()'));
  assert.ok(verification.includes('if (error ||'));
});

test('account-exit snapshot writer uses the tested cache/live-owner rollback guard', () => {
  const writer = appRoot.slice(
    appRoot.indexOf('const writeActiveRepForCurrentOwner'),
    appRoot.indexOf('const writeActiveRepWithNotice', appRoot.indexOf('const writeActiveRepForCurrentOwner')),
  );
  assert.ok(writer.includes('isActiveRepOwnerCurrentForStorageWrite(data.ownerId, ownerIdRef.current, liveOwnerId)'));
});

test('Tomorrow-task intent is armed only after a successful start and cleared with dropped boundary setup', () => {
  const startSession = appRoot.slice(
    appRoot.indexOf('const handleStartSession'),
    appRoot.indexOf('const handleStartRecommended'),
  );
  assert.ok(startSession.includes('return false;'));
  assert.ok(startSession.includes('return true;'));

  const resumeTask = appRoot.slice(
    appRoot.indexOf('const handleResumeTomorrowsTask'),
    appRoot.indexOf('const ratingOperationGuard'),
  );
  const resumeStart = resumeTask.indexOf('const started = handleStartSession(');
  const resumeIntent = resumeTask.indexOf('pendingSessionFromTomorrowsTaskRef.current = true;');
  assert.ok(resumeStart >= 0 && resumeIntent > resumeStart);
  assert.ok(resumeTask.includes('if (!started) return;'));

  const customize = appRoot.slice(
    appRoot.indexOf("if (screen === 'customize')"),
    appRoot.indexOf("if (screen === 'ritual')"),
  );
  const customizeStart = customize.indexOf('const started = handleStartSession(');
  const customizeIntent = customize.indexOf('pendingSessionFromTomorrowsTaskRef.current = true;');
  assert.ok(customizeStart >= 0 && customizeIntent > customizeStart);
  assert.ok(customize.includes('if (!started) return;'));

  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  assert.ok(boundary.includes('pendingSessionFromTomorrowsTaskRef.current = false;'));
  assert.ok(boundary.includes('setPlanDraft(null);'));
});

test('account-boundary cleanup revalidates identity around destructive snapshot writes and compensates', () => {
  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  const load = boundary.indexOf('await loadActiveRep()');
  const remoteDeactivate = boundary.indexOf('await deactivateLiveActivityPushForAccountChange(activityId)');
  const ownerScopedClear = boundary.indexOf('await clearActiveRepSnapshotForCurrentOwner(');
  const snapshotClear = boundary.indexOf('clear: () => writeActiveRep(null)');
  const snapshotRestore = boundary.indexOf('writeActiveRepForCurrentOwner(snapshotToRestore)');

  assert.ok(boundary.includes('getSyncUserId()'));
  assert.ok(load < boundary.indexOf('await requireCurrentBoundaryOwner()'));
  assert.ok(remoteDeactivate < boundary.indexOf('await requireCurrentBoundaryOwner()', remoteDeactivate));
  assert.ok(boundary.indexOf('await requireCurrentBoundaryOwner()', remoteDeactivate) < ownerScopedClear);
  assert.ok(ownerScopedClear < snapshotClear);
  assert.ok(snapshotRestore > snapshotClear);
  assert.ok(boundary.includes('restoreActiveRepSnapshotForCurrentOwner'));
  assert.ok(boundary.includes('getCacheOwnerId: () => ownerIdRef.current'));
});

test('account cleanup keeps owner unresolved when the live session lookup fails', () => {
  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  const liveOwnerLookup = boundary.slice(
    boundary.indexOf('const getLiveOwner'),
    boundary.indexOf('const isBoundaryOwnerCurrent'),
  );

  assert.match(liveOwnerLookup, /await getSyncUserId\(\)[\s\S]*observeAuthenticatedOwner\(liveOwnerId\)[\s\S]*catch \{\s*return undefined;/);
});

test('failed account-exit rollback verifies cache and live owner before restoring the rep snapshot', () => {
  const restore = appRoot.slice(
    appRoot.indexOf('const restoreActiveRepAfterFailedAccountExit'),
    appRoot.indexOf('const handleSignOut'),
  );
  assert.ok(restore.includes('restoreActiveRepSnapshotForCurrentOwner'));
  assert.ok(restore.includes('getCacheOwnerId: () => ownerIdRef.current'));
  assert.ok(restore.includes('getObservedOwnerId: () => authenticatedOwnerIdRef.current'));
  assert.ok(restore.includes('const liveOwnerId = await getSyncUserId()'));
  assert.ok(restore.includes('if (!restored) restoreFailed = true'));
  assert.ok(restore.indexOf('restoreActiveRepSnapshotForCurrentOwner') < restore.indexOf('restore: () => writeActiveRepForCurrentOwner(persisted)'));
});

test('startup rep recovery rechecks the live owner after storage and auth reads settle', () => {
  const recovery = appRoot.slice(
    appRoot.indexOf('Promise.all([loadActiveRep(), authOwnerPromise])'),
    appRoot.indexOf('const handleTimerProgressChange'),
  );
  const liveOwnerCheck = recovery.indexOf('await getSyncUserId()');
  const restoreOwner = recovery.indexOf('activeRepOwnerRef.current = persisted.ownerId');
  assert.ok(liveOwnerCheck >= 0 && liveOwnerCheck < restoreOwner);
  assert.ok(recovery.indexOf('isAccountBoundarySessionCurrent') < restoreOwner);
  assert.ok(recovery.includes('resumeAttemptedRef.current = false'));
  assert.ok(recovery.includes('setResumeRetryVersion(version => version + 1)'));
});

test('a failed startup active-rep read resets the guard so a later effect can retry', () => {
  const recovery = appRoot.slice(
    appRoot.indexOf('Promise.all([loadActiveRep(), authOwnerPromise])'),
    appRoot.indexOf('const handleTimerProgressChange'),
  );
  const firstCatch = recovery.slice(
    recovery.indexOf("console.error('[AppRoot] active rep recovery failed"),
    recovery.indexOf('}).catch(error =>'),
  );

  assert.ok(firstCatch.includes('resumeAttemptedRef.current = false'));
  assert.ok(firstCatch.includes('resumeDeferredForOwnershipRef.current = true'));
  assert.ok(!firstCatch.includes('endOrphanedLiveActivities(null)'));
  assert.ok(recovery.includes('resumeRetryVersion'));
  assert.ok(recovery.includes('}, [accountVerified, clearActiveRepForAccountBoundary, loading, observeAuthenticatedOwner, resumeRetryVersion, writeActiveRepWithNotice]'));
});

// TEM-318: Rate's save applies the Clean guard before the saved status is read. A wiring check,
// since AppRoot cannot render in this suite.
test('Rate save guards Clean with a non-Clean fallback before it reads the saved status', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const guard = saveRating.indexOf('savedSession.outcome = guardCleanOutcome(savedSession.outcome, savedSession, refusedCleanFallback(activeSession.outcome, savedSession));');
  assert.ok(guard >= 0, 'handleSaveRating must guard the Clean outcome');
  assert.ok(guard < saveRating.indexOf('const status = getRepStatus(savedSession);'));
});

test('completed reps become durable before their rate recovery snapshot is cleared', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const resume = appRoot.slice(appRoot.indexOf('Promise.all([loadActiveRep(), authOwnerPromise])'), appRoot.indexOf('const handleTimerProgressChange'));
  const alreadySavedIdCheck = resume.indexOf('const persistedId = persisted.sessionConfig.id');
  assert.match(saveRating, /const handleSaveRating = async/);
  assert.ok(saveRating.indexOf('const durableOwnerId = ownerIdRef.current') < saveRating.indexOf('runExact('));
  assert.ok(saveRating.indexOf('runExact(') < saveRating.indexOf('await writeActiveRepWithNotice(null)'));
  assert.ok(alreadySavedIdCheck >= 0 && alreadySavedIdCheck < resume.indexOf("if (persisted.screen === 'rate')"));
  assert.ok(alreadySavedIdCheck < resume.indexOf("if (persisted.screen !== 'timer')"));
  assert.ok(resume.indexOf('userStateRef.current.sessions.some(session => session.id === persistedId)') > alreadySavedIdCheck);
  assert.ok(resume.indexOf('await writeActiveRepWithNotice(null)', alreadySavedIdCheck) > alreadySavedIdCheck);
});

test('ordinary local persistence reports failures and retries pending state on foreground', () => {
  assert.match(appRoot, /persistUserState\(userState, ownerIdRef\.current\)\.catch/);
  assert.match(appRoot, /persistenceBarrierRef\.current\.retry\(\)/);
});

test('font timeout unlocks both the intro memo and the dashboard pager', () => {
  const contentStart = appRoot.indexOf('const content = useMemo(');
  const dependenciesStart = appRoot.indexOf('activeRepGenerationVersion', contentStart);
  const dependenciesEnd = appRoot.indexOf(']);', dependenciesStart);
  const dependencies = appRoot.slice(dependenciesStart, dependenciesEnd);
  assert.ok(contentStart >= 0 && dependenciesStart > contentStart && dependenciesEnd > dependenciesStart);
  for (const dependency of ['activeSession', 'loading', 'fontsLoaded', 'fontsTimedOut']) {
    assert.ok(dependencies.includes(dependency), `content memo should depend on ${dependency}`);
  }
  assert.match(appRoot, /const isDashboardReady = !loading && \(fontsLoaded \|\| fontsTimedOut\)/);
});

test('auth deep links reconcile the verified callback identity before navigation', () => {
  const deepLinkStart = appRoot.indexOf('// Deep-link handler');
  const deepLinks = appRoot.slice(deepLinkStart, appRoot.indexOf('useEffect(() => {', deepLinkStart + 500));
  const handleUrlStart = deepLinks.indexOf('const handleUrl = async');
  const processQueueStart = deepLinks.indexOf('const processPendingAuthCallbacks');
  const handleUrl = deepLinks.slice(handleUrlStart, processQueueStart);
  const establishedSession = deepLinks.slice(0, handleUrlStart);
  assert.match(appRoot, /const result = await establishSessionFromUrl\(url\)/);
  assert.match(appRoot, /expectedUserId: result\.userId/);
  assert.match(appRoot, /setPasswordRecoveryUserId\(result\.userId\)/);
  assert.match(appRoot, /result\.kind === 'recovery'/);
  assert.match(appRoot, /Email confirmed/);
  assert.ok(handleUrl.indexOf('establishSessionFromUrl(url)') < handleUrl.indexOf('await handleEstablishedSession(result, authFlowToken)'));
  assert.ok(handleUrl.includes('const authFlowToken = ++authFlowGenerationRef.current'));
  assert.ok(establishedSession.includes('retryCount < 1'));
  assert.ok(establishedSession.includes('currentSessionUserId === result.userId'));
  assert.ok(establishedSession.includes('handleEstablishedSession(result, authFlowToken, retryCount + 1)'));
  assert.ok(deepLinks.includes("Linking.addEventListener('url'"));
  assert.ok(deepLinks.includes('Linking.getInitialURL()'));
  assert.ok(deepLinks.includes("win.addEventListener('tempo:simulate-deeplink'"));
  assert.ok(establishedSession.indexOf('invalidateCloudAuthorization()') < establishedSession.indexOf('await handleSignedIn('));
  assert.match(appRoot, /const authUser = session\?\.user;\s*const authenticatedOwnerId = isPermanentAuthUser\(authUser\) \? authUser\?\.id \?\? null : null;[\s\S]*observeAuthenticatedOwner\(authenticatedOwnerId\)[\s\S]*ownerIdRef\.current !== authenticatedOwnerId[\s\S]*invalidateCloudAuthorization\(\)/);
  assert.doesNotMatch(appRoot, /await establishSessionFromUrl\(url as string\);\s*setScreen\('resetPassword'\)/);
});

test('unverified auth callbacks defer and roll back only their own established session', () => {
  const callback = appRoot.slice(
    appRoot.indexOf('// Deep-link handler for password recovery'),
    appRoot.indexOf('// Dev/web hook so Playwright can exercise the routing'),
  );
  const failure = callback.slice(
    callback.indexOf('const handleAuthCallbackFailure'),
    callback.indexOf('const handleUrl = async'),
  );

  assert.ok(failure.includes('enqueueAuthCallback'));
  assert.ok(failure.includes('result.sessionUserId'));
  assert.ok(failure.includes('rollbackIncompleteSignIn(rollbackToken, result.sessionUserId)'));
  assert.ok(failure.indexOf('await supabase.auth.getSession()') < failure.indexOf('rollbackIncompleteSignIn'));

  const rollback = appRoot.slice(
    appRoot.indexOf('const rollbackIncompleteSignIn'),
    appRoot.indexOf('// After a successful sign-in'),
  );
  assert.ok(rollback.indexOf('signInTokenRef.current !== token') < rollback.indexOf('const rollback = await authSignOut()'));
  assert.ok(rollback.indexOf('await supabase.auth.getSession()') < rollback.indexOf('const rollback = await authSignOut()'));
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
  const updateStart = appRoot.indexOf('const handleUpdatePreferences');
  const updateEnd = appRoot.indexOf('const handleExportData', updateStart);
  const update = appRoot.slice(updateStart, updateEnd);
  assert.match(update, /const notificationSettingsChanged = enabledChanged \|\| scheduledRepsChanged \|\| trainingDaysChanged \|\| trainingTimeChanged;/);
  assert.match(update, /if \(!notificationSettingsChanged \|\| !enabled \|\| !enabledChanged\) return;/);

  const reconcileStart = appRoot.indexOf('const reconcileNotificationState = useCallback(() => {');
  const effectStart = appRoot.indexOf('useEffect(() => {', reconcileStart);
  const effectEnd = appRoot.indexOf('  });', effectStart);
  const effect = appRoot.slice(effectStart, effectEnd);
  assert.ok(effectStart > reconcileStart && effectEnd > effectStart, 'expected the owner-aware reminder state effect');
  assert.ok(effect.includes('userState.preferences?.notificationsEnabled'));
  assert.ok(effect.includes('userState.preferences?.trainingDays'));
  assert.ok(!effect.includes('userState.preferences,'), 'unrelated preference edits are not an effect dependency');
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

test('AppRoot routes active-rep storage writes through the recoverable writer', () => {
  const executable = appRoot.replace(/^\s*\/\/.*$/gm, '');
  const progress = appRoot.slice(appRoot.indexOf('const handleTimerProgressChange'), appRoot.indexOf('useEffect(() => {', appRoot.indexOf('const handleTimerProgressChange')));
  const timer = appRoot.slice(appRoot.indexOf("if (screen === 'timer' && activeSession)"), appRoot.indexOf("if (screen === 'rate' && activeSession)"));

  assert.doesNotMatch(executable, /\bsaveActiveRep\s*\(/);
  assert.match(progress, /writeActiveRepWithNotice/);
  assert.match(timer, /writeActiveRepWithNotice/);
});

test('new active reps record their owner before timer persistence can start', () => {
  const directStart = appRoot.slice(
    appRoot.indexOf('const handleStartSession'),
    appRoot.indexOf('const handleStartRecommended'),
  );
  const directRepStart = directStart.slice(directStart.indexOf('if (isManual || skipRitual)'));
  const ritualStart = appRoot.slice(
    appRoot.indexOf('onStart={ritual =>'),
    appRoot.indexOf('onBack={() =>', appRoot.indexOf('onStart={ritual =>')),
  );

  assert.ok(directRepStart.indexOf('activeRepOwnerRef.current = getActiveRepOwnerForNewSession(')
    < directRepStart.indexOf('setActiveSession(sessionBase)'));
  assert.ok(ritualStart.indexOf('activeRepOwnerRef.current = getActiveRepOwnerForNewSession(')
    < ritualStart.indexOf('setActiveSession({ ...pendingSession'));
  assert.ok(appRoot.includes('isActiveRepOwnerKnownAndMatches(memoryOwner, targetOwner)'));
});

test('Ritual start rechecks the account-boundary preflight lock', () => {
  const ritualStart = appRoot.slice(
    appRoot.indexOf('onStart={ritual =>'),
    appRoot.indexOf('onBack={() =>', appRoot.indexOf('onStart={ritual =>')),
  );

  assert.ok(ritualStart.indexOf('if (loading || isAccountBoundaryInProgress() || !canStartActiveRepForCurrentOwner(')
    < ritualStart.indexOf('if (!pendingSession)'));
});

test('cloud reconciliation commits account adoption inside owner cleanup after a final preflight check', () => {
  const initialPull = cloudSync.slice(cloudSync.indexOf('// Pull + merge once'), cloudSync.indexOf('// Debounced push'));
  const foreground = cloudSync.slice(cloudSync.indexOf('// On returning to the foreground'), cloudSync.indexOf('return () => sub.remove();'));
  for (const reconciliation of [initialPull, foreground]) {
    assert.ok(reconciliation.includes('commitOwnerChangeAfterCleanup('));
    assert.match(reconciliation, /commit => onAccountOwnerChanging\([^,]+, commit\)/);
    assert.match(reconciliation, /const commitAdoption = \(\) => \{[\s\S]*onDifferentAccountAdopted\?\.\(\);[\s\S]*setUserState\(/);
    assert.doesNotMatch(reconciliation, /await onAccountOwnerChanging\?\(/);
  }
});

test('sign-in account adoption commits from active-rep cleanup after its owner guards pass', () => {
  const signIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  const commit = signIn.indexOf('const commitSignInAdoption = () => {');
  const cleanup = signIn.indexOf('await clearActiveRepForAccountBoundary(userId, false, undefined, commitSignInAdoption)');
  const adoption = signIn.indexOf('cloudSyncAuthorizationRef.current.verify(userId)', commit);
  const handlerEnd = signIn.indexOf('const handleStandardSignIn', cleanup);

  assert.ok(commit >= 0 && cleanup > commit && adoption > cleanup);
  assert.doesNotMatch(signIn.slice(cleanup, handlerEnd), /await getSyncUserId\(\)/);
});

test('active-rep cleanup invokes its commit only after cleanup succeeds and before releasing the boundary', () => {
  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  const successCommit = boundary.indexOf('commit?.();', boundary.indexOf('if (clearError) throw clearError;'));
  const finallyBlock = boundary.indexOf('} finally {', successCommit);

  assert.ok(successCommit > 0);
  assert.ok(finallyBlock > successCommit);
});

test('timer and rate discard clear the recovery snapshot before leaving and can retry', () => {
  const timer = appRoot.slice(appRoot.indexOf("if (screen === 'timer' && activeSession)"), appRoot.indexOf("if (screen === 'rate' && activeSession)"));
  const rate = appRoot.slice(appRoot.indexOf("if (screen === 'rate' && activeSession)"), appRoot.indexOf('return null;', appRoot.indexOf("if (screen === 'rate' && activeSession)")));

  assert.ok(timer.indexOf('writeActiveRep(null).then') < timer.indexOf('setActiveSession(null)'));
  assert.ok(timer.includes('activeRepWriteRetryActionRef.current = cancel'));
  assert.ok(rate.indexOf('writeActiveRep(null).then') < rate.indexOf('setActiveSession(null)'));
  assert.ok(rate.includes('activeRepWriteRetryActionRef.current = discard'));
});

test('recovery and rate actions stop after an account-boundary generation changes', () => {
  const recovery = appRoot.slice(
    appRoot.indexOf("if (screen === 'unfinishedRep' && staleRecovery)"),
    appRoot.indexOf("if (screen === 'onboarding')"),
  );
  const review = recovery.slice(recovery.indexOf('const review = async'), recovery.indexOf('const discard ='));
  const recoveryDiscard = recovery.slice(recovery.indexOf('const discard ='), recovery.indexOf('return ('));
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const rate = appRoot.slice(appRoot.indexOf("if (screen === 'rate' && activeSession)"), appRoot.indexOf('return null;', appRoot.indexOf("if (screen === 'rate' && activeSession)")));
  const content = appRoot.slice(appRoot.indexOf('const content = useMemo'), appRoot.indexOf('const isDashboardReady'));

  assert.ok(content.includes('const isCurrentOperation = captureActiveRepOperationGuard();'));
  assert.ok(saveRating.includes('const isCurrentOperation = ratingOperationGuard;'));
  assert.ok(appRoot.includes('authenticatedOwnerId: authenticatedOwnerIdRef.current'));
  assert.ok(appRoot.includes('observeAuthenticatedOwner(authenticatedOwnerId)'));
  for (const action of [review, recoveryDiscard, saveRating, rate]) {
    assert.ok(action.includes('if (!isCurrentOperation()) return;'));
  }
  assert.ok(review.indexOf('await writeActiveRep(reviewSnapshot)') < review.lastIndexOf('if (!isCurrentOperation()) return;'));
  assert.ok(recoveryDiscard.indexOf('if (!isCurrentOperation()) return;', recoveryDiscard.indexOf('writeActiveRep(null).then'))
    > recoveryDiscard.indexOf('writeActiveRep(null).then'));
  assert.ok(saveRating.indexOf('if (!isCurrentOperation()) return;', saveRating.indexOf('persistenceBarrierRef.current.runExact'))
    > saveRating.indexOf('persistenceBarrierRef.current.runExact'));
  assert.ok(rate.indexOf('if (!isCurrentOperation()) return;', rate.indexOf('writeActiveRep(null).then'))
    > rate.indexOf('writeActiveRep(null).then'));
});

test('TEM-306: a device-local sign-out runs the same signed-out transition as a server sign-out', () => {
  const start = appRoot.indexOf('const handleSignOut = useCallback(async () => {');
  const block = appRoot.slice(start, appRoot.indexOf('const handleDeleteAccount', start));
  const failureEnd = block.indexOf('return;', block.indexOf('if (!outcome.ok)')) + 'return;'.length;
  const success = block.slice(failureEnd);

  // signOut is ok both for a server-confirmed and a device-only sign-out, so cleanup must not branch on serverRevoked.
  assert.doesNotMatch(success, /serverRevoked/);
  for (const step of [
    'clearActiveRepForAccountBoundary(null, true, persisted)',
    'ownerIdRef.current = null;',
    'completeLocalAccountReset(freshState)',
    'setUserStateAndRef(freshState);',
    'invalidateCloudAuthorization();',
    'setAccountEmail(null);',
    'setAccountVerified(false);',
  ]) {
    assert.ok(success.includes(step), `signed-out transition is missing: ${step}`);
  }
});

test('AppRoot re-renders the Onboarding paywall when RevenueCat plan details arrive', () => {
  const start = appRoot.indexOf('const content = useMemo(');
  const depsStart = appRoot.indexOf('activeRepGenerationVersion', start);
  const depsEnd = appRoot.indexOf(']);', depsStart);
  const deps = appRoot.slice(depsStart, depsEnd);
  assert.ok(start >= 0 && depsStart > start && depsEnd > depsStart);
  assert.ok(deps.includes('revenueCatPlanDetails'));
  assert.ok(deps.includes('hasPremiumEntitlement'));
});

test('rating prompt wiring waits for the durable rep save and records its app version', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const durableAt = saveRating.indexOf('await saveUserState(durableState, durableOwnerId)');
  const saveAt = saveRating.indexOf('setUserStateAndRef(durableState)');
  const queueAt = saveRating.indexOf('shouldQueueAppStoreRating(');
  const fire = appRoot.slice(appRoot.indexOf('const fireRatingPromptIfPending'), appRoot.indexOf('const dashboardTab'));

  assert.ok(saveAt >= 0);
  assert.ok(durableAt >= 0 && durableAt < saveAt, 'local state updates follow durable persistence');
  assert.ok(queueAt > saveAt, 'rating decision follows the durable save');
  assert.match(fire, /ratingPromptedVersion: APP_VERSION/);
  assert.match(fire, /}, 2000\);/, 'preserve the post-celebration delay');
});

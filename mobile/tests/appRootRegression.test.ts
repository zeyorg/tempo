import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { isActiveRepOwnedByCurrentUser } from '../src/shared/lib/activeRepPersistence';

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

function appRootCallback(name: string, dependencies: Record<string, unknown>): any {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && ts.isCallExpression(node.initializer)) {
      callback = node.initializer.arguments[0];
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback, `missing callback ${name}`);
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(dependencies), code)(...Object.values(dependencies));
}

test('rep save limits consecutive writes to five and throws on exhaustion', () => {
  const save = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  assert.match(save, /for \(let attempt = 0; attempt < 5; attempt\+\+\) \{[\s\S]*?await saveUserState\(durableState, durableOwnerId\);[\s\S]*?\}\s*throw new Error\('Rep save retry limit reached'\);/);
});

test('full reconciliation waits for its marker write without changing cancellation outcome on storage failure', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const warnings: unknown[][] = [];
  const record = appRootCallback('recordReminderCancellationOutcome', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    setPendingReminderCancellation: async () => { await gate; throw new Error('private'); },
  });
  const full = appRootCallback('applyReminderReconciliation', {
    reconcileReminders: async () => false,
    recordReminderCancellationOutcome: record,
    hasPremiumEntitlement: false,
  });
  let finished = false;
  const result = full(undefined, []).then((value: boolean) => { finished = true; return value; });
  await new Promise(resolve => setTimeout(resolve, 0));
  try {
    assert.strictEqual(finished, false);
  } finally {
    release();
  }
  assert.strictEqual(await result, false);
  assert.deepStrictEqual(warnings, [['[tempo] failed to persist reminder-cancellation retry marker']]);
});

test('full cancellation failure followed by daily success retains the retry marker', async () => {
  let pending = false;
  const record = appRootCallback('recordReminderCancellationOutcome', {
    console,
    setPendingReminderCancellation: async (value: boolean) => { pending = value; },
  });
  const full = appRootCallback('applyReminderReconciliation', {
    reconcileReminders: async () => false,
    recordReminderCancellationOutcome: record,
    hasPremiumEntitlement: false,
  });
  const daily = appRootCallback('applyDailyReminderReconciliation', {
    reconcileDailyReminders: async () => true,
    recordReminderCancellationOutcome: record,
  });
  assert.strictEqual(await full(undefined, []), false);
  assert.strictEqual(pending, true);
  assert.strictEqual(await daily(45), true);
  assert.strictEqual(pending, true);
});

test('a successful daily refresh does not clear a failed full-cancellation marker', async () => {
  let pending = true;
  const daily = appRootCallback('applyDailyReminderReconciliation', {
    reconcileDailyReminders: async () => true,
    recordReminderCancellationOutcome: (cancelled: boolean) => { pending = !cancelled; },
  });
  assert.strictEqual(await daily(45), true);
  assert.strictEqual(pending, true);
});

test('notification primer reconciliation warning omits rejected details', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'NotificationPrimer') {
      const attribute = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText(source) === 'onEnable');
      if (attribute && ts.isJsxAttribute(attribute) && attribute.initializer && ts.isJsxExpression(attribute.initializer)) callback = attribute.initializer.expression;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback, 'missing NotificationPrimer onEnable callback');
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  for (const failure of [new Error('synthetic-private-error'), { message: 'synthetic-private-object' }, 'synthetic-private-string']) {
    const warnings: unknown[][] = [];
    const calls: unknown[][] = [];
    const visibility: boolean[] = [];
    const state = { preferences: { notificationsEnabled: false, trainingTime: '09:00' }, sessions: [{ id: 'synthetic' }] };
    let updated = state;
    let ratings = 0;
    const scope = {
      // Fixture stub: generation fencing is outside this warning test.
      bumpReminderGeneration: () => {},
      console: { warn: (...args: unknown[]) => warnings.push(args) },
      setShowNotificationPrimer: (value: boolean) => visibility.push(value),
      requestNotificationPermission: async () => true,
      setUserState: (fn: (previous: typeof state) => typeof state) => { updated = fn(state); },
      applyReminderReconciliation: (...args: unknown[]) => { calls.push(args); return Promise.reject(failure); },
      userState: state,
      userStateRef: { current: state }, notificationPreferenceGenerationRef: { current: 0 }, revenueCatAccountGenerationRef: { current: 0 },
      ownerIdRef: { current: 'a' }, authenticatedOwnerIdRef: { current: 'a' }, isAccountBoundaryInProgress: () => false,
      withNotificationsEnabled: (s: any) => ({ ...s, preferences: { ...(s.preferences || {}), notificationsEnabled: true } }),
      requestQueuedAppStoreRating: () => { ratings++; },
    };
    const enable = Function(...Object.keys(scope), code)(...Object.values(scope));
    enable();
    await Promise.resolve();
    await Promise.resolve();
    assert.deepStrictEqual(visibility, [false]);
    assert.deepStrictEqual(updated.preferences, { notificationsEnabled: true, notificationsDeferred: false, trainingTime: '09:00' });
    assert.deepStrictEqual(calls.map(args => args.slice(0, 2)), [[{ notificationsEnabled: true, trainingTime: '09:00' }, state.sessions]]);
    assert.strictEqual(typeof calls[0][2], 'function');
    assert.strictEqual(ratings, 1);
    assert.deepStrictEqual(warnings, [['[tempo] reminder scheduling after primer enable failed']]);
  }
});

test('account exit rollback warnings omit sensitive errors while preserving recovery outcomes', async () => {
  const warnings: unknown[][] = [];
  const boundary: boolean[] = [];
  const pushes: unknown[][] = [];
  let snapshotFailure = false;
  let pushFailure = false;
  const restore = appRootCallback('restoreActiveRepAfterFailedAccountExit', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    restoreActiveRepSnapshotForCurrentOwner: async () => { if (snapshotFailure) throw new Error('private-snapshot-token'); return true; },
    ownerIdRef: { current: 'owner' }, authenticatedOwnerIdRef: { current: 'owner' },
    getSyncUserId: async () => 'owner', observeAuthenticatedOwner: () => {},
    writeActiveRepForCurrentOwner: async () => true,
    setActiveRepBoundaryInProgress: (value: boolean) => boundary.push(value),
  });
  const push = async (...args: unknown[]) => { pushes.push(args); if (pushFailure) throw { message: 'private-push-token' }; };
  assert.strictEqual(await restore({ ownerId: 'owner' }, 'activity', 'time', push), false);
  assert.deepStrictEqual(warnings, []);
  snapshotFailure = true;
  pushFailure = true;
  assert.strictEqual(await restore({ ownerId: 'owner' }, 'activity', 'time', push), true);
  assert.deepStrictEqual(pushes, [['activity', 'time'], ['activity', 'time']]);
  assert.deepStrictEqual(boundary, [false, false]);
  assert.deepStrictEqual(warnings, [
    ['[tempo] active rep snapshot restore failed'],
    ['[tempo] Live Activity row restore failed'],
  ]);
});

test('reminder cancellation marker warning omits sensitive errors and retains marker values', async () => {
  const warnings: unknown[][] = [];
  const values: boolean[] = [];
  let fail = false;
  const record = appRootCallback('recordReminderCancellationOutcome', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    setPendingReminderCancellation: async (value: boolean) => {
      values.push(value);
      if (fail) throw new Error('private-reminder-token');
    },
  });
  record(true);
  await Promise.resolve();
  assert.deepStrictEqual(warnings, []);
  fail = true;
  record(false);
  await Promise.resolve();
  await Promise.resolve();
  assert.deepStrictEqual(values, [false, true]);
  assert.deepStrictEqual(warnings, [['[tempo] failed to persist reminder-cancellation retry marker']]);
});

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
  assert.ok(signedIn.includes('setUserStateFromRemote(next)'));
  assert.ok(signedIn.indexOf('saveUserState(next, userId)') >= 0 && signedIn.indexOf('saveUserState(next, userId)') < signedIn.indexOf('setUserStateFromRemote(next)'));
  const sync = saveRating.indexOf('syncChallengeProgress(merge.state)');
  const publish = saveRating.indexOf('setUserStateRaw(durableState)');
  assert.ok(sync >= 0 && publish > sync);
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

// TEM-276: analytics consent is restored once at launch. Sign-out, a rolled-back sign-in and
// account deletion reset the analytics identity only after the account change succeeded.
test('analytics consent restore warning hides errors and preserves failure and retry state', async () => {
  const warnings: unknown[][] = [];
  const ready: boolean[] = [];
  const errors: (string | null)[] = [];
  const choices: boolean[] = [];
  let failure: unknown = new Error('synthetic-private-error');
  const load = appRootCallback('loadAnalyticsConsent', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    setAnalyticsConsentReady: (value: boolean) => ready.push(value),
    setAnalyticsConsentError: (value: string | null) => errors.push(value),
    setAnalyticsConsentState: (value: boolean) => choices.push(value),
    restoreAnalyticsConsent: async () => { if (failure) throw failure; return true; },
  });
  for (const thrown of [failure, { message: 'synthetic-private-object' }, 'synthetic-private-string']) {
    failure = thrown;
    await load();
  }
  assert.deepStrictEqual(warnings, Array(3).fill(['[tempo] analytics consent restore failed']));
  assert.deepStrictEqual(ready, [false, false, false]);
  assert.deepStrictEqual(choices, []);
  assert.deepStrictEqual(errors, Array(3).fill([null, 'Could not load your saved analytics choice. Analytics stays off until we can check it.']).flat());
  failure = null;
  await load();
  assert.deepStrictEqual(ready, [false, false, false, false, true]);
  assert.deepStrictEqual(choices, [true]);
  assert.strictEqual(errors[errors.length - 1], null);
  assert.strictEqual(warnings.length, 3);
});

test('analytics consent and identity follow launch, sign-out, rollback and account deletion', () => {
  const signedOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  const rollback = appRoot.slice(appRoot.indexOf('const rollbackIncompleteSignIn'), appRoot.indexOf('// After a successful sign-in'));
  assert.strictEqual(appRoot.split('restoreAnalyticsConsent()').length - 1, 1, 'restored once at launch');
  assert.ok(signedOut.indexOf('if (!outcome.ok)') < signedOut.indexOf('resetAnalyticsIdentity();'), 'sign-out resets after success');
  const deletedBranch = deletion.indexOf("if (outcome.status !== 'deleted')");
  assert.ok(deletedBranch >= 0 && deletedBranch < deletion.indexOf('resetAnalyticsIdentity();'), 'only a confirmed deletion resets analytics');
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
  assert.ok(eventIndex > saveRating.indexOf('setUserStateRaw(durableState)'));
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
  // setUserStateAndRef is the raw setter (it never stamps profile clocks), so
  // startup hydration may use either raw write.
  assert.match(appRoot, /setUserState(Raw|AndRef)\(\{ \.\.\.base, repCategories \}\)/);
});

test('unreadable startup state reaches the existing recovery boundary without opening persistence', () => {
  assert.ok(appRoot.includes('hydrateUserStateForApp(loadUserState, persistenceBarrierRef.current)'));
  assert.ok(appRoot.includes("if (result.status === 'unreadable')"));
  assert.ok(appRoot.includes('setUnreadableUserStateError(result.error)'));
  assert.ok(appRoot.includes('if (unreadableUserStateError) throw unreadableUserStateError;'));
});

test('account exit prepares a durable local reset before remote sign-out or deletion', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  assert.ok(signOut.indexOf('prepareLocalAccountReset(freshState)') < signOut.indexOf('authSignOut()'));
  assert.ok(signOut.includes('runExact(() => completeLocalAccountReset'));
  assert.ok(signOut.includes('createFreshSignedOutState()'));
  assert.ok(signOut.includes('ownerIdRef.current = null'));
  const prepareIndex = deletion.indexOf('prepareLocalAccountReset(freshState, {');
  assert.ok(prepareIndex >= 0 && prepareIndex < deletion.indexOf('deleteAccount(deletionOperationId, authorizationCode)'));
  assert.ok(deletion.includes('operationId: deletionOperationId'));
  assert.ok(deletion.includes('deletedOwnerId: initiatingUserId'));
  // F-058: deletion uses the copy-aware reset, so the old-data copy is removed with the account.
  assert.ok(deletion.includes('runExact(() => completeLocalAccountDeletion(freshState, deletionOperationId))'));
  assert.ok(deletion.includes('createFreshInstallState()'));
  // TEM-331: no destructive rep clear before the authoritative response.
  const requestAt = deletion.indexOf('deleteAccount(deletionOperationId, authorizationCode)');
  assert.ok(requestAt > 0);
  assert.ok(deletion.slice(0, requestAt).indexOf('writeActiveRep(null)') === -1);
  assert.ok(deletion.indexOf('clearActiveRepForAccountBoundary(null, true, persisted, undefined, undefined, { skipDiskClear: true })') > requestAt);
});

test('confirmed deletion clears only in-memory rep state, preserving a foreign disk rep', () => {
  const boundaryStart = appRoot.indexOf('const clearActiveRepForAccountBoundary = useCallback');
  const boundaryEnd = appRoot.indexOf('  }, [observeAuthenticatedOwner, setActiveRepBoundaryInProgress, showActiveRepWriteFailure', boundaryStart);
  assert.ok(boundaryStart >= 0 && boundaryEnd > boundaryStart);
  assert.ok(appRoot.slice(boundaryStart, boundaryEnd).includes('options.skipDiskClear ? async () => {} : () => writeActiveRep(null)'));

  const deletionStart = appRoot.indexOf('const handleDeleteAccount');
  const deletionEnd = appRoot.indexOf('// Deep-link handler', deletionStart);
  const deletion = appRoot.slice(deletionStart, deletionEnd);
  assert.ok(deletion.includes('clearActiveRepForAccountBoundary(null, true, persisted, undefined, undefined, { skipDiskClear: true })'));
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
    'outcome = await deleteAccount(deletionOperationId, authorizationCode);',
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
  // Non-Apple accounts never set the code, so they reach deleteAccount with only the operation id.
  assert.match(deletion, /let authorizationCode: string \| undefined;/);
  assert.ok(deletion.includes('outcome = await deleteAccount(deletionOperationId, authorizationCode);'));
});

test('failed sign-out cancels its reset before rep rollback; deletion cancels only its own operation marker', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));

  const prepare = signOut.indexOf('await prepareLocalAccountReset(');
  const prepareCatch = signOut.indexOf('catch (error) {', prepare);
  const clear = signOut.indexOf('await writeActiveRep(null);', prepare);
  const prepareFailure = signOut.slice(prepareCatch, clear);
  assert.ok(prepareFailure.indexOf('await cancelLocalAccountReset()')
    < prepareFailure.indexOf('await restoreActiveRepAfterFailedAccountExit('));

  assert.ok(deletion.includes('await cancelLocalAccountReset(deletionOperationId)'));
  assert.ok(deletion.includes('await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush)'));
  assert.ok(deletion.indexOf('await cancelLocalAccountReset(deletionOperationId)')
    < deletion.indexOf('await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush)'));
});

type SeamOutcome =
  | { status: 'deleted'; operationId: string }
  | { status: 'not-deleted'; operationId: string; code: string; message: string }
  | { status: 'unknown'; operationId: string; message: string };

async function runDeletionSeam({
  outcome,
  failing,
  localOwner = 'synthetic-owner',
}: {
  outcome: SeamOutcome;
  failing?: string;
  localOwner?: string;
}) {
  const start = appRoot.indexOf('    let outcome: Awaited<ReturnType<typeof deleteAccount>>;', appRoot.indexOf('const handleDeleteAccount'));
  const end = appRoot.indexOf('  }, [clearActiveRepForAccountBoundary', start);
  assert.ok(start >= 0 && end > start);
  const source = ts.transpileModule(`async function run() { ${appRoot.slice(start, end)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const events: string[] = [];
  const warnings: unknown[][] = [];
  const marker = 'synthetic-private-marker';
  const { UnconfirmedAccountDeletionError } = require('../src/storage/userStateStore');
  const { UNKNOWN_DELETION_MESSAGE } = require('../src/supabase/auth');
  const render = (value: unknown): string => value === null
    ? 'null'
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
  const operation = (name: string) => async (...args: unknown[]) => {
    events.push(args.length ? `${name}:${args.map(render).join(',')}` : name);
    if (name === failing) throw new Error(marker);
  };
  const scope = {
    deleteAccount: async (operationId: string, code?: string) => {
      events.push(`request:${operationId}:${String(code)}`);
      if (failing === 'request') throw new Error(marker);
      return outcome;
    },
    deletionOperationId: 'del-synthetic-operation',
    initiatingUserId: 'synthetic-owner',
    authorizationCode: undefined,
    cancelLocalAccountReset: operation('cancel'),
    discardLocalAccountDeletionMarker: operation('discard'),
    restoreActiveRepAfterFailedAccountExit: async (...args: unknown[]) => {
      events.push(`restore:${args.map(value => value === null ? 'null' : String(value)).join(',')}`);
      return false;
    },
    persisted: null, activityId: null, deactivatedAt: null, restorePush: null,
    Alert: { alert: (...args: string[]) => events.push(args.join(': ')) },
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    clearActiveRepForAccountBoundary: operation('memory'),
    ownerIdRef: { current: localOwner },
    invalidateCloudAuthorization: () => events.push('invalidate'),
    resetAchievementUnlockTracking: () => {},
    resetAnalyticsIdentity: () => events.push('analytics-reset'),
    persistenceBarrierRef: { current: { runExact: async (fn: () => Promise<void>) => fn() } },
    completeLocalAccountDeletion: operation('wipe'),
    freshState: { preferences: {}, sessions: [] },
    UnconfirmedAccountDeletionError,
    UNKNOWN_DELETION_MESSAGE,
    setUnreadableUserStateError: (error: unknown) => { assert.ok(error instanceof UnconfirmedAccountDeletionError); events.push('support'); },
    setUserStateRaw: () => events.push('state'), userStateRef: { current: null },
    // The real wrapper catches its own failure and logs a fixed message.
    reconcileNotificationsAfterAccountReplace: () => { events.push('reminders'); },
    supabase: { auth: { signOut: operation('signout') } },
    setAccountEmail: () => {}, setAccountVerified: () => {}, navigate: () => {},
    setActiveRepBoundaryInProgress: () => events.push('boundary:false'),
  };
  const run = new Function(...Object.keys(scope), `${source}; return run();`) as (...args: unknown[]) => Promise<void>;
  await run(...Object.values(scope));
  await Promise.resolve();
  return { events, warnings, marker };
}

const DELETED: SeamOutcome = { status: 'deleted', operationId: 'del-synthetic-operation' };
const NOT_DELETED: SeamOutcome = {
  status: 'not-deleted',
  operationId: 'del-synthetic-operation',
  code: 'analytics_delete_failed',
  message: 'Could not delete your account data. Nothing was deleted. Please try again.',
};
const UNKNOWN: SeamOutcome = {
  status: 'unknown',
  operationId: 'del-synthetic-operation',
  message: 'Tempo could not confirm whether your account was deleted. Your local data has been kept. Contact support@focustempo.app before trying again.',
};

test('confirmed deletion runs owner-bound cleanup only after the operation-bound response', async () => {
  const { events, warnings } = await runDeletionSeam({ outcome: DELETED });
  assert.deepStrictEqual(warnings, []);
  assert.deepStrictEqual(events, [
    'request:del-synthetic-operation:undefined',
    'wipe:{"preferences":{},"sessions":[]},del-synthetic-operation',
    'memory:null,true,null,undefined,undefined,{"skipDiskClear":true}',
    'invalidate',
    'analytics-reset',
    'state',
    'signout',
    'boundary:false',
    'reminders',
  ]);
});

test('confirmed not-deleted cancels only its operation marker and restores the push, never the rep', async () => {
  const { events } = await runDeletionSeam({ outcome: NOT_DELETED });
  assert.deepStrictEqual(events, [
    'request:del-synthetic-operation:undefined',
    'cancel:del-synthetic-operation',
    'restore:null,null,null,null',
    `Delete failed: ${NOT_DELETED.message}`,
  ]);
  assert.ok(!events.includes('wipe'));
  assert.ok(!events.includes('state'));
});

test('unknown outcome preserves local data, stops cloud writes and routes to support without retry', async () => {
  const { events, warnings } = await runDeletionSeam({ outcome: UNKNOWN });
  assert.deepStrictEqual(events, [
    'request:del-synthetic-operation:undefined',
    'invalidate',
    'support',
  ]);
  assert.deepStrictEqual(warnings, [['[tempo] account deletion outcome unknown; local data preserved']]);
  for (const step of ['cancel', 'discard', 'restore', 'wipe', 'memory', 'state', 'signout', 'reminders']) {
    assert.ok(!events.some(event => event === step || event.startsWith(`${step}:`)), step);
  }
});

test('a thrown deletion request is unknown, not a local rollback', async () => {
  const { events, warnings, marker } = await runDeletionSeam({ outcome: DELETED, failing: 'request' });
  assert.deepStrictEqual(warnings, [['[tempo] account deletion request failed'], ['[tempo] account deletion outcome unknown; local data preserved']]);
  assert.ok(!JSON.stringify(warnings).includes(marker));
  assert.ok(events.includes('support'));
  for (const step of ['cancel', 'wipe', 'state', 'signout']) assert.ok(!events.includes(step), step);
});

test('a delayed confirmed deletion never touches a replacement owner', async () => {
  const { events, warnings } = await runDeletionSeam({ outcome: DELETED, localOwner: 'new-owner' });
  assert.deepStrictEqual(events, [
    'request:del-synthetic-operation:undefined',
    'discard:del-synthetic-operation',
    'boundary:false',
  ]);
  assert.deepStrictEqual(warnings, [['[tempo] account deletion outcome arrived after the account changed; cleanup skipped']]);
  for (const step of ['wipe', 'memory', 'state', 'signout', 'support']) assert.ok(!events.includes(step), step);
});

test('a delayed not-deleted outcome also leaves a replacement owner alone', async () => {
  const { events } = await runDeletionSeam({ outcome: NOT_DELETED, localOwner: 'new-owner' });
  assert.ok(events.includes('discard:del-synthetic-operation'));
  for (const step of ['cancel', 'wipe', 'memory', 'state', 'signout']) assert.ok(!events.includes(step), step);
});

test('unknown outcome stays in support even after the account changed', async () => {
  const { events } = await runDeletionSeam({ outcome: UNKNOWN, localOwner: 'new-owner' });
  assert.ok(events.includes('support'));
  assert.ok(!events.some(event => event.startsWith('discard')));
});

test('a failed confirmed cleanup leaves the confirmed marker for support and installs nothing', async () => {
  const { events, warnings, marker } = await runDeletionSeam({ outcome: DELETED, failing: 'wipe' });
  assert.ok(events.some(event => event.startsWith('wipe:')));
  assert.ok(events.includes('support'));
  for (const step of ['memory', 'state', 'reminders', 'signout']) assert.ok(!events.includes(step), step);
  assert.deepStrictEqual(warnings, [['[tempo] deleted-account local cleanup needs support']]);
  assert.ok(!JSON.stringify(warnings).includes(marker));
});

test('a failed marker cancel after a confirmed negative routes to support without clearing data', async () => {
  const { events } = await runDeletionSeam({ outcome: NOT_DELETED, failing: 'cancel' });
  assert.ok(events.includes('support'));
  for (const step of ['wipe', 'memory', 'state', 'signout']) assert.ok(!events.includes(step), step);
});

test('deletion cleanup failures log only fixed messages and continue cleanup', async () => {
  for (const [failure, message] of [
    ['memory', '[tempo] deleted-account in-memory active rep cleanup failed'],
  ]) {
    const { events, warnings, marker } = await runDeletionSeam({ outcome: DELETED, failing: failure });
    assert.deepStrictEqual(warnings, [[message]], failure);
    assert.ok(!JSON.stringify(warnings).includes(marker));
    for (const step of ['wipe', 'memory', 'state', 'reminders', 'signout']) {
      assert.ok(events.some(event => event === step || event.startsWith(`${step}:`)), `${failure}: ${step}`);
    }
  }
});

test('an unrecognized outcome status fails closed instead of wiping local data', async () => {
  const future = { status: 'future-outcome', operationId: 'del-synthetic-operation', message: 'synthetic' } as unknown as SeamOutcome;
  const { events, warnings } = await runDeletionSeam({ outcome: future });
  assert.deepStrictEqual(events, [
    'request:del-synthetic-operation:undefined',
    'invalidate',
    'support',
  ]);
  assert.deepStrictEqual(warnings, [['[tempo] account deletion returned an unrecognized outcome; local data preserved']]);
  for (const step of ['wipe', 'memory', 'state', 'signout']) assert.ok(!events.includes(step), step);
});

test('a failed marker discard after a replacement owner logs and still releases the boundary', async () => {
  const { events, warnings } = await runDeletionSeam({ outcome: DELETED, localOwner: 'new-owner', failing: 'discard' });
  assert.ok(events.includes('boundary:false'));
  assert.deepStrictEqual(warnings, [
    ['[tempo] deleted-account marker discard needs support'],
    ['[tempo] account deletion outcome arrived after the account changed; cleanup skipped'],
  ]);
});

test('confirmed not-deleted keeps the pre-request rep untouched', () => {
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));
  const failureStart = deletion.indexOf("if (outcome.status === 'not-deleted')");
  const failureEnd = deletion.indexOf('// Account + all cloud data', failureStart);
  const failure = deletion.slice(failureStart, failureEnd);

  assert.ok(failure.includes('await cancelLocalAccountReset(deletionOperationId)'));
  assert.ok(failure.includes('await restoreActiveRepAfterFailedAccountExit(null, activityId, deactivatedAt, restorePush)'));
  assert.ok(failure.indexOf('await cancelLocalAccountReset(deletionOperationId)') < failure.indexOf('await restoreActiveRepAfterFailedAccountExit('));
  assert.ok(failure.includes("Alert.alert('Delete failed'"));
  assert.ok(!failure.includes('completeLocalAccountDeletion'));
});

test('sign-out and deletion revalidate the initiating account before remote cleanup and action', () => {
  const signOut = appRoot.slice(appRoot.indexOf('const handleSignOut'), appRoot.indexOf('const handleDeleteAccount'));
  const deletion = appRoot.slice(appRoot.indexOf('const handleDeleteAccount'), appRoot.indexOf('// Deep-link handler'));

  for (const [block, remoteAction] of [
    [signOut, 'outcome = await authSignOut();'],
    [deletion, 'outcome = await deleteAccount(deletionOperationId, authorizationCode);'],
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

  // TEM-316: offline sign-out queues the release before any state change, discards it on
  // every rollback (all rollbacks go through restorePush), and flushes only after sign-out succeeds.
  const queue = signOut.indexOf('await queueLiveActivityRelease(activityId);');
  assert.ok(queue > signOut.indexOf('await deactivateLiveActivityPushBeforeSignOut(activityId, initiatingUserId)'));
  assert.ok(queue < signOut.indexOf('await prepareLocalAccountReset(freshState);'), 'queued before local cleanup');
  assert.ok(signOut.includes('error instanceof LiveActivityPushOfflineError'), 'only an unreachable server takes the offline path');
  assert.ok(signOut.includes('await hasLiveActivityReleaseKey(activityId)'), 'a row with no key still refuses');
  assert.ok(signOut.includes('await discardLiveActivityRelease(id);'), 'rollback discards the release');
  const confirm = signOut.indexOf('void confirmLiveActivityRelease(activityId)');
  assert.ok(confirm > signOut.indexOf('if (!outcome.ok) {'), 'the release is confirmed only after a successful sign-out');
  assert.ok(!deletion.includes('queueLiveActivityRelease'), 'account deletion keeps refusing offline');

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
  // TEM-274 replaced the boolean guard with a typed block so the UI can explain
  // why a start was refused; it still runs before any timestamp is captured.
  const guard = startSession.indexOf("const block = loading || isAccountBoundaryInProgress() ? 'syncing' : getStartRepBlock(");
  assert.ok(guard >= 0 && guard < startSession.indexOf('const now = Date.now();'), 'the start guard must run before the timestamp');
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
  const snapshotClear = boundary.indexOf('clear: options.skipDiskClear ? async () => {} : () => writeActiveRep(null)');
  const snapshotRestore = boundary.indexOf('writeActiveRepForCurrentOwner(snapshotToRestore)');

  assert.ok(boundary.includes('getSyncUserId()'));
  assert.ok(load >= 0 && boundary.indexOf('await requireCurrentBoundaryOwner()', load) > load);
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

test('startup handles unreadable and missing rep statuses differently', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback, 'expected the startup recovery callback');
  let sweeps = 0;
  const alerts: string[] = [];
  const bindings = {
    getSyncUserId: async () => null,
    observeAuthenticatedOwner: () => {},
    authenticatedOwnerIdRef: { current: null },
    activeRepGenerationRef: { current: 1 }, resumeAttemptGeneration: 1, ownerIdRef: { current: null }, resumeAttemptOwner: null,
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    isAccountBoundarySessionCurrent: () => true,
    resumeDeferredForOwnershipRef: { current: false },
    resumeFailureRetryCountRef: { current: 0 },
    readActiveRepStatus: async () => ({ kind: 'unreadable' }),
    Alert: { alert: (title: string) => { alerts.push(title); } },
    endOrphanedLiveActivities: () => { sweeps++; },
    sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true,
    activeRepRecoveryStateRef: { current: 'checking' as string },
    unreadableRepNoticeShownRef: { current: false },
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  await fn([{ kind: 'unreadable' }, null]);
  assert.strictEqual(sweeps, 0);
  assert.deepStrictEqual(alerts, ['Unfinished rep could not be read']);
  await fn([{ kind: 'missing' }, null]);
  assert.strictEqual(sweeps, 1);
});

for (const change of ['generation', 'owner'] as const) test(`a stale unreadable startup result does not alert after ${change} changes`, async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  let release!: () => void;
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const generation = { current: 1 };
  const owner: { current: string | null } = { current: null };
  const alerts: string[] = [];
  const bindings = {
    getSyncUserId: async () => { entered(); await held; return null; },
    observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: null },
    isAccountBoundarySessionCurrent: () => true, ownerIdRef: owner,
    activeRepGenerationRef: generation, resumeAttemptGeneration: 1, resumeAttemptOwner: null,
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeDeferredForOwnershipRef: { current: false }, resumeFailureRetryCountRef: { current: 0 },
    Alert: { alert: (title: string) => { alerts.push(title); } },
    endOrphanedLiveActivities: () => {}, deferResumeForAuthChange: () => {},
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  const running = fn([{ kind: 'unreadable' }, null]);
  await started;
  if (change === 'generation') generation.current++;
  else owner.current = 'account-b';
  release();
  await running;
  assert.deepStrictEqual(alerts, [], 'a stale recovery attempt must not alert about a replaced rep');
});

test('startup schedules another recovery attempt when initial auth resolution invalidates an unreadable read', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const generation = { current: 1 };
  let retries = 0;
  // Mirrors AppRoot's observeAuthenticatedOwner: a null-to-account change bumps the generation, a same-owner observation does not.
  const authOwner = { current: null as string | null };
  const bindings = {
    getSyncUserId: async () => 'account-a',
    observeAuthenticatedOwner: (userId: string | null) => { if (authOwner.current !== userId) { authOwner.current = userId; generation.current++; } },
    authenticatedOwnerIdRef: authOwner, isAccountBoundarySessionCurrent: () => true,
    ownerIdRef: { current: 'account-a' }, activeRepGenerationRef: generation, resumeAttemptGeneration: 1,
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeAttemptOwner: 'account-a', resumeDeferredForOwnershipRef: { current: false },
    resumeFailureRetryCountRef: { current: 0 }, deferResumeForAuthChange: () => { retries++; },
    readActiveRepStatus: async () => ({ kind: 'unreadable' }), Alert: { alert: () => {} },
    endOrphanedLiveActivities: () => {},
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  await fn([{ kind: 'unreadable' }, 'account-a']);
  assert.strictEqual(retries, 1);
});

test('an exhausted unfinished-rep auth retry exposes the manual retry state without allowing a start', () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'deferResumeForAuthChange'
      && node.initializer && ts.isArrowFunction(node.initializer)) callback = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback, 'expected the recovery deferral callback');
  const recovery = { current: 'checking' };
  const attempted = { current: true };
  const deferred = { current: false };
  let retries = 0;
  const bindings = {
    activeRepRecoveryStateRef: recovery,
    resumeAttemptedRef: attempted,
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeDeferredForOwnershipRef: deferred,
    resumeFailureRetryCountRef: { current: 1 },
    setResumeRetryVersion: () => { retries++; },
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  fn();
  assert.strictEqual(recovery.current, 'failed', 'the start gate must offer Retry after its automatic retry is exhausted');
  assert.strictEqual(attempted.current, false);
  assert.strictEqual(deferred.current, true);
  assert.strictEqual(retries, 0, 'deferral must not create an unbounded automatic retry');
});

test('startup does not report unreadable data if a later serialized read is missing', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const alerts: string[] = [];
  let retries = 0;
  const bindings = {
    getSyncUserId: async () => null, observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: null },
    isAccountBoundarySessionCurrent: () => true, ownerIdRef: { current: null }, activeRepGenerationRef: { current: 1 },
    resumeAttemptGeneration: 1, resumeAttemptOwner: null, resumeDeferredForOwnershipRef: { current: false },
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeFailureRetryCountRef: { current: 0 }, readActiveRepStatus: async () => ({ kind: 'missing' }),
    deferResumeForAuthChange: () => { retries++; },
    Alert: { alert: (title: string) => { alerts.push(title); } }, endOrphanedLiveActivities: () => {},
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  await fn([{ kind: 'unreadable' }, null]);
  assert.deepStrictEqual(alerts, []);
  assert.strictEqual(retries, 1);
});

test('a superseded readable or missing startup result never applies its screen or sweep', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const rep = {
    version: 1, ownerId: 'account-a', screen: 'rate', sessionConfig: { id: 'old-rep' }, repState: 'running',
    accumulatedMs: 0, runStartMs: 1000, pauses: [], pauseStart: null, parkedThoughts: [], targetMinutes: 25,
    liveActivityId: null, idleNudgeId: null, leaveMirrorShown: false, leaveStart: null, selectedCategory: null, savedAt: 1000,
  };
  // Runs the checked-in AppRoot callback; `bumpDuringLookup` simulates a rep/boundary change while the live owner lookup is pending.
  const run = async (status: unknown, bumpDuringLookup: boolean): Promise<string[]> => {
    let releaseLookup!: () => void;
    const lookup = new Promise<void>(resolve => { releaseLookup = resolve; });
    const generation = { current: 1 };
    const events: string[] = [];
    const bindings = {
      getSyncUserId: async () => { await lookup; return 'account-a'; },
      observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: 'account-a' },
      isAccountBoundarySessionCurrent: () => true, ownerIdRef: { current: 'account-a' }, activeRepGenerationRef: generation,
      resumeAttemptGeneration: 1, resumeAttemptOwner: 'account-a', resumeDeferredForOwnershipRef: { current: false },
      resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
      resumeFailureRetryCountRef: { current: 0 }, deferResumeForAuthChange: () => { events.push('retry'); },
      Alert: { alert: () => {} }, endOrphanedLiveActivities: () => { events.push('sweep'); },
      isActiveRepOwnedByCurrentUser, activeRepOwnerRef: { current: undefined as unknown }, userStateRef: { current: { sessions: [] } },
      setActiveSession: () => { events.push('session'); }, setScreen: (screen: string) => { events.push(`screen:${screen}`); },
      activeRepRecoveryStateRef: { current: 'checking' as string },
      sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true,
    };
    // Evaluate only the checked-in AppRoot callback, never user-provided source.
    const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
    const running = fn([status, 'account-a']);
    if (bumpDuringLookup) generation.current++;
    releaseLookup();
    await running;
    return events;
  };
  assert.deepStrictEqual(await run({ kind: 'readable', rep }, true), ['retry'], 'a superseded readable result must not navigate');
  assert.deepStrictEqual(await run({ kind: 'readable', rep }, false), ['session', 'screen:rate'], 'control: an unchanged readable result still resumes');
  assert.deepStrictEqual(await run({ kind: 'missing' }, true), ['retry'], 'a superseded missing result must not sweep activities');
  assert.deepStrictEqual(await run({ kind: 'missing' }, false), ['sweep'], 'control: an unchanged missing result still sweeps');
});

test('startup defers a readable rep when authenticated and cached owners differ without resetting its retry budget', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const budget = { current: 1 };
  const events: string[] = [];
  const bindings = {
    getSyncUserId: async () => 'account-a', observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: 'account-a' },
    isAccountBoundarySessionCurrent: (expected: string, observed: string, live: string) => expected === observed && expected === live,
    ownerIdRef: { current: 'account-b' }, activeRepGenerationRef: { current: 1 }, resumeAttemptGeneration: 1,
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeAttemptOwner: 'account-b', resumeDeferredForOwnershipRef: { current: false }, resumeFailureRetryCountRef: budget,
    resumeAttemptedRef: { current: true },
    deferResumeForAuthChange: () => { events.push(`deferred:${budget.current}`); },
    sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true,
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  await fn([{ kind: 'readable', rep: { ownerId: 'account-a' } }, 'account-a']);
  assert.deepStrictEqual(events, ['deferred:1']);
});

test('a delayed failed recovery attempt cannot close the gate after a newer attempt succeeds', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
      && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(source).includes('Promise.all([readActiveRepStatus(), authOwnerPromise])')) effect = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(effect);
  let rejectOld!: (error: Error) => void;
  const oldRead = new Promise<never>((_, reject) => { rejectOld = reject; });
  let reads = 0;
  const gate = { current: 'checking' };
  const attempted = { current: false };
  const bindings = {
    loading: false, resumeAttemptedRef: attempted, activeRepRecoveryStateRef: gate,
    resumeAttemptSequenceRef: { current: 0 },
    resumeDeferredForOwnershipRef: { current: true }, resumeFailureRetryCountRef: { current: 0 },
    setResumeRetryVersion: () => {}, isSupabaseConfigured: false,
    activeRepGenerationRef: { current: 1 }, ownerIdRef: { current: null }, authenticatedOwnerIdRef: { current: null },
    readActiveRepStatus: () => ++reads === 1 ? oldRead : Promise.resolve({ kind: 'missing' }),
    getSyncUserId: async () => null, observeAuthenticatedOwner: () => {}, isAccountBoundarySessionCurrent: () => true,
    endOrphanedLiveActivities: () => {}, sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true, console: { error: () => {}, warn: () => {} },
  };
  // Evaluate only the checked-in effect, never user-provided source.
  const run = new Function(...Object.keys(bindings), ts.transpile(`return (${effect!.getText(source)});`))(...Object.values(bindings));
  run();
  attempted.current = false; // Models a verified-owner callback reopening a deferred check while the old read is pending.
  run();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(gate.current, 'settled', 'the newer check must complete first');
  rejectOld(new Error('old read failed'));
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(gate.current, 'settled', 'the older failure must not undo the newer result');
  assert.strictEqual(attempted.current, true, 'the older failure must not reset the newer attempt latch');
});

test('a delayed successful recovery attempt cannot repeat cleanup after a newer attempt succeeds', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
      && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(source).includes('Promise.all([readActiveRepStatus(), authOwnerPromise])')) effect = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(effect);
  let releaseOld!: (status: { kind: string }) => void;
  const oldRead = new Promise<{ kind: string }>(resolve => { releaseOld = resolve; });
  let reads = 0;
  let sweeps = 0;
  const attempted = { current: false };
  const bindings = {
    loading: false, resumeAttemptedRef: attempted, activeRepRecoveryStateRef: { current: 'checking' },
    resumeAttemptSequenceRef: { current: 0 }, resumeDeferredForOwnershipRef: { current: true },
    resumeFailureRetryCountRef: { current: 0 }, setResumeRetryVersion: () => {}, isSupabaseConfigured: false,
    activeRepGenerationRef: { current: 1 }, ownerIdRef: { current: null }, authenticatedOwnerIdRef: { current: null },
    readActiveRepStatus: () => ++reads === 1 ? oldRead : Promise.resolve({ kind: 'missing' }),
    getSyncUserId: async () => null, observeAuthenticatedOwner: () => {}, isAccountBoundarySessionCurrent: () => true,
    endOrphanedLiveActivities: () => { sweeps++; }, sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true, console: { error: () => {}, warn: () => {} },
  };
  // Evaluate only the checked-in effect, never user-provided source.
  const run = new Function(...Object.keys(bindings), ts.transpile(`return (${effect!.getText(source)});`))(...Object.values(bindings));
  run();
  attempted.current = false; // Models a verified-owner callback reopening the deferred check.
  run();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(sweeps, 1, 'the newer missing-result check must complete');
  releaseOld({ kind: 'missing' });
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(sweeps, 1, 'the older result must not repeat cleanup');

  let releaseLookup!: () => void;
  let enteredLookup!: () => void;
  const lookupEntered = new Promise<void>(resolve => { enteredLookup = resolve; });
  const heldLookup = new Promise<void>(resolve => { releaseLookup = resolve; });
  let lookups = 0;
  let lookupSweeps = 0;
  const secondAttempted = { current: false };
  const secondBindings = {
    ...bindings,
    resumeAttemptedRef: secondAttempted,
    resumeAttemptSequenceRef: { current: 0 },
    readActiveRepStatus: async () => ({ kind: 'missing' }),
    getSyncUserId: async () => { if (++lookups === 1) { enteredLookup(); await heldLookup; } return null; },
    endOrphanedLiveActivities: () => { lookupSweeps++; },
  };
  // Evaluate only the checked-in effect, with a held owner lookup for the old attempt.
  const runWithLookup = new Function(...Object.keys(secondBindings), ts.transpile(`return (${effect!.getText(source)});`))(...Object.values(secondBindings));
  runWithLookup();
  await lookupEntered;
  secondAttempted.current = false;
  runWithLookup();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(lookupSweeps, 1, 'the newer attempt must finish while the old lookup is held');
  releaseLookup();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(lookupSweeps, 1, 'the older lookup must not repeat cleanup');
});

test('persistent already-saved snapshot clear failure schedules only one automatic recovery retry', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect'
      && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(source).includes('Promise.all([readActiveRepStatus(), authOwnerPromise])')) effect = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(effect);
  let retries = 0;
  let writes = 0;
  const gate = { current: 'checking' };
  const attempted = { current: false };
  const retryCount = { current: 0 };
  const rep = { ownerId: null, sessionConfig: { id: 'saved-rep' } };
  const bindings = {
    loading: false, resumeAttemptedRef: attempted, activeRepRecoveryStateRef: gate,
    resumeAttemptSequenceRef: { current: 0 }, resumeDeferredForOwnershipRef: { current: false },
    resumeFailureRetryCountRef: retryCount, setResumeRetryVersion: () => { retries++; }, isSupabaseConfigured: false,
    activeRepGenerationRef: { current: 1 }, ownerIdRef: { current: null }, authenticatedOwnerIdRef: { current: null },
    readActiveRepStatus: async () => ({ kind: 'readable', rep }), getSyncUserId: async () => null,
    observeAuthenticatedOwner: () => {}, isAccountBoundarySessionCurrent: () => true, isActiveRepOwnedByCurrentUser,
    activeRepOwnerRef: { current: undefined }, userStateRef: { current: { sessions: [{ id: 'saved-rep' }] } },
    writeActiveRep: async () => { writes++; throw new Error('storage unavailable'); },
    sweepPendingIdleNudgeCancels: async () => {},
    cancelIdleWrapUpNudge: async () => true,
    console: { error: () => {}, warn: () => {} },
  };
  // Evaluate only the checked-in recovery effect, never user-provided source.
  const run = new Function(...Object.keys(bindings), ts.transpile(`return (${effect!.getText(source)});`))(...Object.values(bindings));
  for (let i = 0; i < 3; i++) {
    run();
    for (let j = 0; j < 12; j++) await Promise.resolve();
  }
  assert.strictEqual(writes, 3, 'each explicitly invoked attempt reaches the fake clear');
  assert.strictEqual(retries, 1, 'repeated storage failures must not schedule an unbounded automatic retry');
  assert.strictEqual(gate.current, 'failed');
  assert.strictEqual(retryCount.current, 1);
});

test('startup keeps starts blocked until an already-saved rep snapshot is cleared', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  let release!: () => void;
  let started!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const recovery = { current: 'checking' };
  const bindings = {
    getSyncUserId: async () => 'account-a', observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: 'account-a' },
    isAccountBoundarySessionCurrent: () => true, ownerIdRef: { current: 'account-a' }, activeRepGenerationRef: { current: 1 },
    resumeAttemptGeneration: 1, resumeAttemptOwner: 'account-a', resumeDeferredForOwnershipRef: { current: false },
    resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
    resumeFailureRetryCountRef: { current: 0 }, activeRepRecoveryStateRef: recovery, activeRepOwnerRef: { current: undefined },
    isActiveRepOwnedByCurrentUser, userStateRef: { current: { sessions: [{ id: 'saved-rep' }] } },
    writeActiveRep: async () => { started(); await held; },
    writeActiveRepWithNotice: async () => { started(); await held; },
    sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true,
  };
  // Evaluate only the checked-in AppRoot callback, never user-provided source.
  const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  const running = fn([{ kind: 'readable', rep: { ownerId: 'account-a', sessionConfig: { id: 'saved-rep' } } }, 'account-a']);
  await entered;
  assert.strictEqual(recovery.current, 'checking', 'a pending snapshot clear must not unlock starting another rep');
  release();
  await running;
  assert.strictEqual(recovery.current, 'settled');
  recovery.current = 'checking';
  bindings.writeActiveRep = async () => { throw new Error('snapshot clear failed'); };
  // Evaluate the same checked-in callback again with a rejecting fake write.
  const failing = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
  await assert.rejects(failing([{ kind: 'readable', rep: { ownerId: 'account-a', sessionConfig: { id: 'saved-rep' } } }, 'account-a']), /snapshot clear failed/);
  assert.strictEqual(recovery.current, 'checking', 'a failed clear must not settle the gate before the recovery catch handles it');
});

test('start paths wait for the unfinished-rep check before doing anything', () => {
  const startSession = appRoot.slice(appRoot.indexOf('const handleStartSession'), appRoot.indexOf('const handleStartRecommended'));
  const gate = startSession.indexOf("activeRepRecoveryStateRef.current !== 'settled'");
  const guard = startSession.indexOf("const block = loading || isAccountBoundaryInProgress() ? 'syncing' : getStartRepBlock(");
  assert.ok(gate >= 0 && guard >= 0 && gate < guard, 'handleStartSession must check the recovery gate before its other guards');
  const ritualStart = appRoot.slice(appRoot.indexOf('onStart={ritual =>'), appRoot.indexOf('onBack={() => {', appRoot.indexOf('onStart={ritual =>')));
  assert.ok(ritualStart.indexOf("activeRepRecoveryStateRef.current !== 'settled'") >= 0, 'Ritual start must check the recovery gate');
});

test('the unfinished-rep check marks itself checking, settles on terminal outcomes, and reports failures', () => {
  const recovery = appRoot.slice(appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'), appRoot.indexOf('const handleTimerProgressChange'));
  assert.match(recovery, /activeRepRecoveryStateRef\.current = 'checking';/);
  assert.match(recovery, /activeRepRecoveryStateRef\.current = 'failed';/);
  assert.match(recovery, /activeRepRecoveryStateRef\.current = 'settled';/);
});

test('a deferred unfinished-rep check keeps starts blocked, while terminal outcomes settle them', async () => {
  const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'then'
      && node.expression.expression.getText(source) === 'Promise.all([readActiveRepStatus(), authOwnerPromise])'
      && ts.isArrowFunction(node.arguments[0])) callback = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const rep = {
    version: 1, ownerId: 'account-a', screen: 'rate', sessionConfig: { id: 'old-rep' }, repState: 'running',
    accumulatedMs: 0, runStartMs: 1000, pauses: [], pauseStart: null, parkedThoughts: [], targetMinutes: 25,
    liveActivityId: null, idleNudgeId: null, leaveMirrorShown: false, leaveStart: null, selectedCategory: null, savedAt: 1000,
  };
  const run = async (status: unknown, boundaryCurrent: boolean): Promise<string> => {
    const recovery = { current: 'checking' as string };
    const bindings = {
      getSyncUserId: async () => 'account-a', observeAuthenticatedOwner: () => {}, authenticatedOwnerIdRef: { current: 'account-a' },
      isAccountBoundarySessionCurrent: () => boundaryCurrent, ownerIdRef: { current: 'account-a' }, activeRepGenerationRef: { current: 1 },
      resumeAttemptGeneration: 1, resumeAttemptOwner: 'account-a', resumeDeferredForOwnershipRef: { current: false },
      resumeAttemptSequenceRef: { current: 1 }, resumeAttemptSequence: 1,
      resumeFailureRetryCountRef: { current: 0 }, deferResumeForAuthChange: () => {}, Alert: { alert: () => {} },
      endOrphanedLiveActivities: () => {}, isActiveRepOwnedByCurrentUser, activeRepOwnerRef: { current: undefined as unknown },
      userStateRef: { current: { sessions: [] } }, setActiveSession: () => {}, setScreen: () => {},
      writeActiveRepWithNotice: async () => {}, clearActiveRepForAccountBoundary: async () => {},
      sweepPendingIdleNudgeCancels: async () => {}, cancelIdleWrapUpNudge: async () => true,
      activeRepRecoveryStateRef: recovery,
    };
    // Evaluate only the checked-in AppRoot callback, never user-provided source.
    const fn = new Function(...Object.keys(bindings), ts.transpile(`return (${callback!.getText(source)});`))(...Object.values(bindings));
    await fn([status, 'account-a']);
    return recovery.current;
  };
  assert.strictEqual(await run({ kind: 'missing' }, true), 'settled');
  assert.strictEqual(await run({ kind: 'readable', rep }, true), 'settled');
  assert.strictEqual(await run({ kind: 'missing' }, false), 'checking', 'a deferred check must keep starts blocked');
});

test('startup distinguishes unreadable active-rep data before sweeping orphaned activities', () => {
  const recovery = appRoot.slice(appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'), appRoot.indexOf('const handleTimerProgressChange'));
  assert.match(recovery, /Promise\.all\(\[readActiveRepStatus\(\), authOwnerPromise\]\)/);
  const unreadable = recovery.indexOf("if (repStatus.kind === 'unreadable')");
  const sweep = recovery.indexOf('endOrphanedLiveActivities(null)');
  assert.ok(unreadable >= 0 && unreadable < sweep);
  assert.match(recovery.slice(unreadable, sweep), /return;/);
});

test('startup rep recovery rechecks the live owner after storage and auth reads settle', () => {
  const recovery = appRoot.slice(
    appRoot.indexOf('Promise.all([readActiveRepStatus(), authOwnerPromise])'),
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
    appRoot.indexOf('Promise.all([readActiveRepStatus(), authOwnerPromise])'),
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
  assert.ok(recovery.includes('}, [accountVerified, clearActiveRepForAccountBoundary, loading, observeAuthenticatedOwner, resumeRetryVersion, writeActiveRep, writeActiveRepWithNotice]'));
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
  const resume = appRoot.slice(appRoot.indexOf('Promise.all([readActiveRepStatus(), authOwnerPromise])'), appRoot.indexOf('const handleTimerProgressChange'));
  const alreadySavedIdCheck = resume.indexOf('const persistedId = persisted.sessionConfig.id');
  assert.match(saveRating, /const handleSaveRating = async/);
  assert.ok(saveRating.indexOf('const durableOwnerId = ownerIdRef.current') < saveRating.indexOf('runExact('));
  assert.ok(saveRating.indexOf('runExact(') < saveRating.indexOf('await writeActiveRepWithNotice(null)'));
  assert.ok(alreadySavedIdCheck >= 0 && alreadySavedIdCheck < resume.indexOf("if (persisted.screen === 'rate')"));
  assert.ok(alreadySavedIdCheck < resume.indexOf("if (persisted.screen !== 'timer')"));
  assert.ok(resume.indexOf('userStateRef.current.sessions.some(session => session.id === persistedId)') > alreadySavedIdCheck);
  assert.ok(resume.indexOf('await writeActiveRep(null)', alreadySavedIdCheck) > alreadySavedIdCheck);
});

test('ordinary local persistence reports failures and retries pending state on foreground', () => {
  assert.match(appRoot, /persistUserState\(ownerIdRef\.current\)\.catch/);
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
  assert.ok(saveRating.includes('setPendingChallengeCelebration({'));
  assert.ok(saveRating.includes("name: newlyCompleted.map(challenge => challenge.name).join(', '),"));
  // The follow-up carries the receipt of the rep that earned it (TEM-330).
  const queueStart = saveRating.indexOf('setPendingChallengeCelebration({');
  const queue = saveRating.slice(queueStart, saveRating.indexOf('});', queueStart));
  assert.ok(queue.includes('receipt: celebrationReceipt'), 'the follow-up shares the rep receipt');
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
    assert.match(reconciliation, /commit => onAccountOwnerChanging\([^,]+, commit, [^)]+\)/);
    assert.match(reconciliation, /const commitAdoption = \(\) => \{[\s\S]*setUserState\([\s\S]*onDifferentAccountAdopted\?\.\((?:remote|result\.remote)\)/);
    assert.doesNotMatch(reconciliation, /await onAccountOwnerChanging\?\(/);
  }
});

test('sign-in account adoption commits from active-rep cleanup after its owner guards pass', () => {
  const signIn = appRoot.slice(appRoot.indexOf('const handleSignedIn'), appRoot.indexOf('const handleSignOut'));
  const commit = signIn.indexOf('const commitSignInAdoption = () => {');
  const cleanup = signIn.indexOf('await clearActiveRepForAccountBoundary(userId, false, undefined, commitSignInAdoption, prepareSignInCommit)');
  const adoption = signIn.indexOf('cloudSyncAuthorizationRef.current.verify(userId)', commit);
  const handlerEnd = signIn.indexOf('const handleStandardSignIn', cleanup);
  const cleanupCatch = signIn.indexOf('} catch (error) {', cleanup);

  assert.ok(commit >= 0 && adoption > commit && cleanup > adoption);
  assert.ok(cleanupCatch > cleanup && handlerEnd > cleanupCatch);
  assert.doesNotMatch(signIn.slice(cleanup, cleanupCatch), /await getSyncUserId\(\)/);
  assert.match(signIn.slice(cleanupCatch, handlerEnd), /const liveOwner = await getSyncUserId\(\)/);
});

test('active-rep cleanup commits after durable cleanup, before changing the screen, with rollback still available', () => {
  const boundary = appRoot.slice(
    appRoot.indexOf('const clearActiveRepForAccountBoundary'),
    appRoot.indexOf('// Resumes a rep/reset that survived a cold relaunch'),
  );
  const durableCleanup = boundary.indexOf('await clearActiveRepSnapshotForCurrentOwner(');
  const stablePreparation = boundary.indexOf('await prepareForStableCommit(preparedSource)', durableCleanup);
  const guardedCommit = boundary.indexOf('if (commit?.() === false)', stablePreparation);
  const rollbackCatch = boundary.indexOf('} catch (error) {', guardedCommit);
  const screenCleanup = boundary.indexOf('setActiveSession(null);', rollbackCatch);
  const finallyBlock = boundary.indexOf('} finally {', screenCleanup);

  assert.ok(durableCleanup >= 0 && stablePreparation > durableCleanup);
  assert.ok(guardedCommit > stablePreparation && rollbackCatch > guardedCommit);
  assert.ok(screenCleanup > rollbackCatch && finallyBlock > screenCleanup);
  assert.match(boundary, /if \(commit\?\.\(\) === false\) throw new Error\('Account adoption was superseded\.'\);/);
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
    'setUserStateRaw(freshState);',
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

test('owner-bound rating intent commits with the qualifying rep and survives restart', () => {
  const saveRating = appRoot.slice(appRoot.indexOf('const handleSaveRating'), appRoot.indexOf('const handleCompleteShutdown'));
  const durableAt = saveRating.indexOf('await saveUserState(durableState, durableOwnerId)');
  const intentAt = saveRating.indexOf('selectPendingRatingIntentForSave({');
  const writeAt = saveRating.indexOf('preferencesWithPendingRatingIntent(synced.preferences)');
  const saveAt = saveRating.indexOf('setUserStateRaw(durableState)');
  const fire = appRoot.slice(appRoot.indexOf('const requestQueuedAppStoreRating'), appRoot.indexOf('const startRepBlock'));

  assert.ok(saveAt >= 0);
  assert.ok(durableAt >= 0 && durableAt < saveAt, 'local state updates follow durable persistence');
  assert.ok(intentAt >= 0, 'the intent is selected inside the rep save');
  assert.ok(intentAt < durableAt, 'the intent is committed in the same durable write as the rep');
  assert.ok(writeAt >= 0 && writeAt < durableAt, 'the intent is part of the saved preferences');
  assert.ok(!saveRating.includes('ratingAuthenticatedOwnerId'));
  assert.ok(!saveRating.includes('setRatingPromptPending'), 'the intent is no longer memory-only');
  assert.match(fire, /pendingRatingRequest\?\.sessionId === intent\.sessionId/);
  assert.match(fire, /ratingPromptedVersion: APP_VERSION/);
  assert.match(fire, /pendingRatingRequest: undefined/);
  assert.match(fire, /}, 2000\);/, 'preserve the post-celebration delay');
  assert.match(appRoot, /shouldRetryPendingRatingOnLaunch\(\{/);
  assert.ok(fire.includes('readRatingIntentOwnerState()'), 'the fire path reads one owner-state shape');
});

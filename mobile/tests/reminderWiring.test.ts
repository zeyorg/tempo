import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function section(start: string, end: string): string {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, `missing section ${start}`);
  return source.slice(a, b);
}

function assertInOrder(text: string, first: string, second: string): void {
  const a = text.indexOf(first);
  const b = text.indexOf(second);
  assert.ok(a >= 0, `missing ${first}`);
  assert.ok(b > a, `${second} must follow ${first}`);
}

test('preference changes bump the reminder generation before reconciliation', () => {
  const body = section('const handleUpdatePreferences', 'const handleExportData');
  assert.ok(body.includes('enabled !== (previous?.notificationsEnabled === true)'));
  assertInOrder(body, 'if (!notificationSettingsChanged) return;', 'bumpReminderGeneration();');
  assertInOrder(body, 'bumpReminderGeneration();', 'if (!enabled)');
  assertInOrder(body, 'bumpReminderGeneration();', 'if (enabledChanged) applyReminderReconciliation(');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(userStateRef.current.preferences');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(nextWithHistory, userState.sessions, () =>');
});

test('first rep bumps before permission check', () => {
  const body = section('// Post-first-rep notification primer', 'const handleCompleteShutdown');
  assertInOrder(body, 'bumpReminderGeneration();', 'checkNotificationPermissionGranted().then(');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(');
});

test('primer enable bumps before permission request', () => {
  const body = section('<NotificationPrimer', 'onDismiss={() =>');
  assertInOrder(body, 'bumpReminderGeneration();', 'requestNotificationPermission().then(');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(');
});

test('account replacement bumps before reconciliation', () => {
  const body = section('const reconcileNotificationsAfterAccountReplace', '// After a successful sign-in');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(');
});

test('deletion routes through the owner-guarded reconciliation after the boundary clears', () => {
  const body = section('const handleDeleteAccount', '// Deep-link handler');
  const boundaryClear = body.lastIndexOf('setActiveRepBoundaryInProgress(false);');
  const reconcile = body.indexOf('reconcileNotificationsAfterAccountReplace(freshState);');
  assert.ok(boundaryClear >= 0 && reconcile > boundaryClear, 'deletion must queue after the account boundary clears');
  assert.doesNotMatch(body, /applyReminderReconciliation\(/);
});

test('launch and foreground await pending cancellation sweep before reminder reconciliation', () => {
  const body = section('const reconcileNotifications =', 'const subscription = AppState.addEventListener');
  const sweep = "await sweepPendingRecurringReminderCancels().catch(() => console.warn('[tempo] recurring reminder cancellation sweep failed'));";
  assertInOrder(body, sweep, 'applyReminderReconciliation(');
  assertInOrder(body, sweep, 'retryPendingReminderCancellation(');
  const effect = section('const reconcileNotifications =', '}, [applyReminderReconciliation, isAccountBoundaryInProgress');
  assert.ok(effect.includes('void reconcileNotifications().catch('));
  assert.ok(effect.includes("if (state === 'active') void reconcileNotifications().catch("));
});

test('foreground reconciliation waits for the cancellation sweep and fences a changed owner', async () => {
  const ts = require('typescript');
  const parsed = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: any;
  const visit = (node: any) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'reconcileNotifications') callback = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(callback, 'foreground callback exists');
  const code = ts.transpileModule(`return (${callback.getText(parsed)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  let release!: () => void;
  const sweep = new Promise<void>(resolve => { release = resolve; });
  const ownerIdRef = { current: 'a' };
  const userStateRef = { current: { preferences: { notificationsEnabled: true }, sessions: ['saved'] } };
  const calls: any[] = [];
  const scope = {
    Platform: { OS: 'ios' }, userStateRef, ownerIdRef,
    reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
    authenticatedOwnerIdRef: { current: 'a' }, authSessionVersionRef: { current: 1 },
    revenueCatAccountGenerationRef: { current: 1 }, authIdentityResolvedRef: { current: true },
    canScheduleRemindersForCurrentOwner: (owner: string | null, auth: string | null, resolved: boolean) => resolved && owner === auth,
    isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    checkNotificationPermissionGranted: async () => true, setNotificationsPermissionBlocked: () => {},
    isNotificationDeliveryBlocked: () => false, sweepPendingRecurringReminderCancels: () => sweep,
    hasPremiumEntitlement: true,
    applyReminderReconciliation: (...args: any[]) => { calls.push(args); return Promise.resolve(); },
    retryPendingTrialReminderCancellation: async () => {}, getPendingTrialReminderCancellation: () => {},
    cancelTrialReminder: () => {}, setPendingTrialReminderCancellation: () => {},
    refreshRevenueCatEntitlement: async () => {}, console,
  };
  const run = Function(...Object.keys(scope), code)(...Object.values(scope));
  const pending = run();
  assert.strictEqual(calls.length, 0, 'reconciliation must wait for the sweep');
  release();
  await pending;
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0][2](), userStateRef.current);
  ownerIdRef.current = 'b';
  assert.strictEqual(calls[0][2](), null, 'queued reconciliation must reject a changed owner');
});

test('a disabled retry cannot schedule after live preferences enable under a mismatched owner', async () => {
  const ts = require('typescript');
  const parsed = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression: any;
  const visit = (node: any) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'reconcileNotifications') expression = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(expression);
  const code = ts.transpileModule(`return (${expression.getText(parsed)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const userStateRef = { current: { preferences: { notificationsEnabled: false }, sessions: [] } };
  let captured: (() => unknown) | undefined;
  const scope = {
    Platform: { OS: 'ios' }, userStateRef, ownerIdRef: { current: 'account-a' },
    reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
    authenticatedOwnerIdRef: { current: 'account-b' }, authSessionVersionRef: { current: 1 },
    revenueCatAccountGenerationRef: { current: 1 }, authIdentityResolvedRef: { current: true },
    canScheduleRemindersForCurrentOwner: require('../src/shared/lib/activeRepPersistence').canScheduleRemindersForCurrentOwner,
    isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    setNotificationsPermissionBlocked: () => {}, sweepPendingRecurringReminderCancels: async () => {}, loading: false,
    retryPendingReminderCancellation: async (options: any) => { captured = options.getCurrent; },
    getPendingReminderCancellation: async () => true, hasPendingReminderCancellationInMemory: () => false,
    applyReminderReconciliation: async () => {}, retryPendingTrialReminderCancellation: async () => {},
    getPendingTrialReminderCancellation: () => {}, cancelTrialReminder: () => {},
    setPendingTrialReminderCancellation: () => {}, refreshRevenueCatEntitlement: async () => {}, console,
  };
  await Function(...Object.keys(scope), code)(...Object.values(scope))();
  assert.ok(captured);
  assert.strictEqual(captured!(), userStateRef.current, 'disabled cleanup can still run');
  userStateRef.current = { preferences: { notificationsEnabled: true }, sessions: [] };
  assert.strictEqual(captured!(), null, 'newly enabled reminders must not schedule for a mismatched owner');
});

function foregroundCallback(scope: Record<string, unknown>) {
  const ts = require('typescript');
  const parsed = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression: any;
  const visit = (node: any) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'reconcileNotifications') expression = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(expression);
  const code = ts.transpileModule(`return (${expression.getText(parsed)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope)) as () => Promise<void>;
}

function foregroundScope() {
  const userStateRef = { current: { preferences: { notificationsEnabled: true }, sessions: [] } };
  return {
    Platform: { OS: 'ios' }, userStateRef,
    ownerIdRef: { current: 'a' }, authenticatedOwnerIdRef: { current: 'a' },
    authSessionVersionRef: { current: 1 }, revenueCatAccountGenerationRef: { current: 1 },
    authIdentityResolvedRef: { current: true }, reminderForegroundGenerationRef: { current: 0 },
    notificationPreferenceGenerationRef: { current: 0 },
    canScheduleRemindersForCurrentOwner: (owner: string, auth: string, resolved: boolean) => resolved && owner === auth,
    isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    checkNotificationPermissionGranted: async () => true, isNotificationDeliveryBlocked: (_enabled: boolean, granted: boolean) => !granted,
    setNotificationsPermissionBlocked: (_blocked: boolean) => {}, sweepPendingRecurringReminderCancels: async () => {},
    loading: false, getPendingReminderCancellation: async () => true, hasPendingReminderCancellationInMemory: () => false,
    applyReminderReconciliation: async (..._args: any[]) => {}, retryPendingReminderCancellation: async (_options: any) => {},
    retryPendingTrialReminderCancellation: async () => {}, getPendingTrialReminderCancellation: () => {},
    cancelTrialReminder: () => {}, setPendingTrialReminderCancellation: () => {}, refreshRevenueCatEntitlement: async () => {}, console,
  };
}

test('a delayed denied foreground cannot cancel a newer granted rebuild', async () => {
  const scope = foregroundScope();
  let permissionCalls = 0;
  scope.checkNotificationPermissionGranted = async () => ++permissionCalls > 1;
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  let sweeps = 0;
  scope.sweepPendingRecurringReminderCancels = async () => { if (++sweeps === 1) { entered(); await held; } };
  let scheduled = false;
  let cancellations = 0;
  scope.applyReminderReconciliation = async (_prefs: any, _sessions: any, getCurrent: () => any) => {
    const state = getCurrent();
    if (!state) return;
    if (state.preferences.notificationsEnabled) scheduled = true;
    else { cancellations++; scheduled = false; }
  };
  scope.retryPendingReminderCancellation = async options => {
    const current = options.getCurrent();
    if (current) await options.reconcile(current.preferences, current.sessions, options.getCurrent);
  };
  const run = foregroundCallback(scope);
  const denied = run();
  await started;
  await run();
  assert.strictEqual(scheduled, true, 'newer granted pass rebuilds reminders');
  release();
  await denied;
  assert.strictEqual(scheduled, true, 'stale denied pass cannot remove the newer reminder');
  assert.strictEqual(cancellations, 0);
});

test('an older denied permission result cannot overwrite a newer granted status', async () => {
  const scope = foregroundScope();
  let release!: (value: boolean) => void;
  const held = new Promise<boolean>(resolve => { release = resolve; });
  let calls = 0;
  scope.checkNotificationPermissionGranted = () => ++calls === 1 ? held : Promise.resolve(true);
  const statuses: boolean[] = [];
  scope.setNotificationsPermissionBlocked = blocked => { statuses.push(blocked); };
  const run = foregroundCallback(scope);
  const old = run();
  await run();
  release(false);
  await old;
  assert.deepStrictEqual(statuses, [false], 'late denied result must not display a stale blocked state');
});

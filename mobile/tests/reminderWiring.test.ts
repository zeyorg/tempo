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
    authenticatedOwnerIdRef: { current: 'a' }, authSessionVersionRef: { current: 1 },
    revenueCatAccountGenerationRef: { current: 1 }, authIdentityResolvedRef: { current: true },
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

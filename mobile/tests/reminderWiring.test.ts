import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8').replace(/\r\n/g, '\n');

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
  assertInOrder(body, 'bumpReminderGeneration();', 'if (!enabled || !enabledChanged) {');
  assertInOrder(body, 'bumpReminderGeneration();', 'applyReminderReconciliation(ownerAtChange)');
  assertInOrder(body, 'requestNotificationPermission().then(granted => {', 'notificationEnabledRequestGenerationRef.current !== permissionRequestGeneration');
  const grantedPermissionCallback = body.slice(body.indexOf('requestNotificationPermission().then(granted => {'));
  assertInOrder(grantedPermissionCallback, 'notificationEnabledRequestGenerationRef.current !== permissionRequestGeneration', 'applyReminderReconciliation(ownerAtChange)');
});

test('first rep bumps before permission check', () => {
  const body = section('// Post-first-rep notification primer', 'const handleCompleteShutdown');
  assertInOrder(body, 'bumpReminderGeneration();', 'checkNotificationPermissionGranted().then(');
  assertInOrder(body, 'checkNotificationPermissionGranted().then(', 'ownerIdRef.current !== expectedOwnerId');
  assertInOrder(body, 'ownerIdRef.current !== expectedOwnerId', 'notificationEnabledRequestGenerationRef.current !== requestGeneration');
  assertInOrder(body, 'notificationEnabledRequestGenerationRef.current !== requestGeneration', 'setUserState(prev => ({');
  const effect = section('useEffect(() => {\n    if (loading || Platform.OS', 'useEffect(() => {\n    if (!loading) retryTrialReminderOnForeground();');
  assert.ok(effect.includes('reconcileNotificationState();'), 'state change triggers queued reconciliation');
  assert.ok(effect.includes('userState.preferences?.notificationsEnabled'), 'new permission-enabled preference triggers the effect');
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

test('deletion bumps before reconciliation', () => {
  const body = section('const handleDeleteAccount', '// Deep-link handler');
  assertInOrder(body, 'setUserStateAndRef(freshState);', 'reconcileNotificationsAfterAccountReplace(freshState);');
  const helper = section('const reconcileNotificationsAfterAccountReplace', '// After a successful sign-in');
  assertInOrder(helper, 'bumpReminderGeneration();', 'applyReminderReconciliation(ownerIdRef.current)');
});

test('launch and foreground retry durable pending cancellation before regular reconciliation', () => {
  const body = section('const reconcileNotificationState', 'const retryTrialReminderOnForeground');
  assertInOrder(body, 'const expectedOwnerId = ownerIdRef.current;', 'retryPendingReminderCancellation<CacheOwner>({');
  assertInOrder(body, 'getCurrentOwnerId: () => ownerIdRef.current', 'readPending: getPendingReminderCancellation');
  assertInOrder(body, 'readPending: getPendingReminderCancellation', 'reconcile: applyReminderReconciliation');
  assertInOrder(body, '}).then(retried => {', 'if (!retried) return applyReminderReconciliation(expectedOwnerId)');
  const launch = section('useEffect(() => {\n    if (loading || Platform.OS', 'useEffect(() => {\n    if (!loading) retryTrialReminderOnForeground()');
  assert.ok(launch.includes('reconcileNotificationState();'));
  const foreground = section('// A single app-state listener owns the foreground rebuild', 'useEffect(() => {\n    persistenceRetryMountedRef.current');
  assert.ok(foreground.includes("if (state !== 'active') return;"));
  assert.ok(foreground.includes('reconcileNotificationState();'));
});

test('foreground pending-cancellation retry retains the captured owner after an account switch', async () => {
  const ts = require('typescript');
  const parsed = ts.createSourceFile('AppRoot.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: any;
  const visit = (node: any) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'reconcileNotificationState') {
      assert.ok(node.initializer && ts.isCallExpression(node.initializer));
      callback = node.initializer.arguments[0];
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(callback, 'foreground callback exists');
  const code = ts.transpileModule(`return (${callback.getText(parsed)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  let release!: () => void;
  const pendingMarker = new Promise<boolean>(resolve => { release = () => resolve(true); });
  const ownerIdRef = { current: 'a' };
  const userStateRef = { current: { preferences: { notificationsEnabled: true }, sessions: ['saved'] } };
  const calls: any[] = [];
  const { retryPendingReminderCancellation } = require('../src/shared/lib/reminderRetry');
  const scope = {
    Platform: { OS: 'ios' }, userStateRef, ownerIdRef,
    isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    checkNotificationPermissionGranted: async () => true, setNotificationsPermissionBlocked: () => {},
    isNotificationDeliveryBlocked: () => false, getPendingReminderCancellation: () => pendingMarker,
    retryPendingReminderCancellation,
    applyReminderReconciliation: (...args: any[]) => { calls.push(args); return Promise.resolve(); },
    console,
  };
  const run = Function(...Object.keys(scope), code)(...Object.values(scope));
  run();
  assert.strictEqual(calls.length, 0, 'reconciliation must wait for the marker read');
  ownerIdRef.current = 'b';
  release();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0][0], 'a', 'fallback remains scoped to original owner; queue rejects changed owner');
});

// Regression tests for notification-permission bootstrap findings (F-012,
// F-013, F-014, F-071). Most fixes live inside AppRoot.tsx's async
// first-rep/foreground handlers, which this repo's test runner cannot render,
// so those are asserted structurally against the source text. F-014's actual
// decision logic is a pure exported function and is tested for real below.
import fs from 'fs';
import path from 'path';
import { isNotificationDeliveryBlocked } from '../src/shared/lib/notifications';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function slice(marker: string, length = 900): string {
  const index = appRoot.indexOf(marker);
  assert.ok(index >= 0, `expected to find "${marker}" in AppRoot.tsx`);
  return appRoot.slice(index, index + length);
}

const ts = require('typescript');
const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let firstRepCallback: any;
function findFirstRepCallback(node: any) {
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'checkNotificationPermissionGranted().then') firstRepCallback = node.arguments[0];
  ts.forEachChild(node, findFirstRepCallback);
}
findFirstRepCallback(source);
assert.ok(firstRepCallback, 'first-rep permission callback exists');
const callbackCode = ts.transpileModule(`return (${firstRepCallback.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;

// Runs an AppRoot.tsx module-level helper extracted from the AST, so the harness cannot drift from the source.
function appRootHelper(name: string, deps: Record<string, unknown> = {}): any {
  let found: any;
  const visit = (node: any) => {
    if (!found && ts.isVariableDeclaration(node) && node.name.getText(source) === name) found = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(found, `${name} exists in AppRoot.tsx`);
  const code = ts.transpileModule(`return (${found.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(deps), code)(...Object.values(deps));
}

async function firstRepScenario(change: 'none' | 'disabled' | 'pre-disabled' | 'owner' | 'unrelated') {
  let state: any = { preferences: change === 'pre-disabled' ? { notificationsEnabled: false } : {}, sessions: ['saved'] };
  const userState = structuredClone(state);
  const userStateRef = { current: state };
  const notificationPreferenceGenerationRef = { current: 0 };
  const notificationEnabledRequestGenerationRef = { current: 0 };
  const ownerIdRef = { current: 'a' };
  const generation = 0;
  const expectedOwnerId = 'a';
  const requestGeneration = 0;
  let resolve!: (granted: boolean) => void;
  const permission = new Promise<boolean>(done => { resolve = done; });
  const calls: any[] = [];
  const withNotificationsEnabled = appRootHelper('withNotificationsEnabled');
  const grantUnlessOptedOut = appRootHelper('grantUnlessOptedOut', { withNotificationsEnabled });
  const scope = {
    userState, userStateRef, updatedSessions: userState.sessions, generation, notificationPreferenceGenerationRef,
    notificationEnabledRequestGenerationRef, ownerIdRef, expectedOwnerId, requestGeneration,
    isCurrentOperation: () => ownerIdRef.current === 'a', isAccountBoundaryInProgress: () => false,
    applyReminderReconciliation: (preferences: any, sessions: any, getCurrent: any) => {
      calls.push({ preferences, sessions, getCurrent });
      return Promise.resolve(true);
    },
    setUserState: (update: any) => { state = update(state); userStateRef.current = state; },
    Platform: { OS: 'ios' }, celebrationOverlayActiveRef: { current: true },
    withNotificationsEnabled, grantUnlessOptedOut,
    setNotifPrimerPending: () => {}, setShowNotificationPrimer: () => {}, console,
  };
  const callback = Function(...Object.keys(scope), callbackCode)(...Object.values(scope));
  permission.then(callback);
  if (change === 'disabled') {
    state = { ...state, preferences: { notificationsEnabled: false } };
    userStateRef.current = state;
    notificationPreferenceGenerationRef.current++;
  }
  if (change === 'owner') { ownerIdRef.current = 'b'; state = { preferences: { soundEnabled: false }, sessions: ['replacement'] }; userStateRef.current = state; }
  if (change === 'unrelated') { state = { preferences: { soundEnabled: false }, sessions: ['saved', 'new'] }; userStateRef.current = state; }
  resolve(true);
  await permission;
  await Promise.resolve();
  return { state, calls, userStateRef, notificationPreferenceGenerationRef, changeOwner: () => { ownerIdRef.current = 'b'; } };
}

test('first-rep deferred permission respects a newer disable', async () => {
  const result = await firstRepScenario('disabled');
  assert.strictEqual(result.state.preferences.notificationsEnabled, false);
  assert.strictEqual(result.calls.length, 0);
});

test('first-rep permission keeps serial and unrelated-edit controls', async () => {
  const normal = await firstRepScenario('none');
  assert.strictEqual(normal.state.preferences.notificationsEnabled, true);
  assert.strictEqual(normal.calls.length, 0, 'the state effect owns queued reminder reconciliation');
  const disabled = await firstRepScenario('pre-disabled');
  assert.strictEqual(disabled.calls.length, 0);
  const unrelated = await firstRepScenario('unrelated');
  assert.strictEqual(unrelated.state.preferences.soundEnabled, false);
  assert.deepStrictEqual(unrelated.state.sessions, ['saved', 'new']);
  assert.strictEqual(unrelated.state.preferences.notificationsEnabled, true);
});

test('first-rep deferred permission ignores a changed owner', async () => {
  const result = await firstRepScenario('owner');
  assert.deepStrictEqual(result.state, { preferences: { soundEnabled: false }, sessions: ['replacement'] });
  assert.strictEqual(result.calls.length, 0);
});

test('first-rep permission defers reminder work to the owner-aware state effect', async () => {
  const result = await firstRepScenario('none');
  assert.strictEqual(result.calls.length, 0);
  assert.strictEqual(result.state.preferences.notificationsEnabled, true);
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1600);
  assert.ok(block.includes('ownerIdRef.current !== expectedOwnerId'));
  assert.ok(appRoot.includes('void applyReminderReconciliation(ownerAtChange)'));
});

test('first-rep permission ignores a newer enable-request generation', async () => {
  const result = await firstRepScenario('disabled');
  assert.strictEqual(result.state.preferences.notificationsEnabled, false);
  assert.strictEqual(result.calls.length, 0);
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1600);
  assert.ok(block.includes('notificationEnabledRequestGenerationRef.current !== requestGeneration'));
});

// Remote opt-outs must bump the preference generation, so an in-flight first-rep grant
// cannot re-enable over them. Remote opt-ins are left alone.
// The AppRoot setter is extracted from the AST and run against a stub React setter.
function remoteWriterCode(): string {
  let found: any;
  const visit = (node: any) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'setUserStateFromRemote') found = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(found, 'setUserStateFromRemote exists in AppRoot.tsx');
  return ts.transpileModule(`return (${found.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
}

function remoteWriterScenario(initialNotificationsEnabled: boolean | undefined) {
  let state: any = { preferences: initialNotificationsEnabled === undefined ? {} : { notificationsEnabled: initialNotificationsEnabled }, sessions: [] };
  const notificationPreferenceGenerationRef = { current: 0 };
  const userStateRef = { current: state };
  const scope = {
    userStateRef,
    setUserStateRaw: (update: any) => { state = update; },
    notificationPreferenceGenerationRef,
  };
  const write = Function(...Object.keys(scope), remoteWriterCode())(...Object.values(scope));
  return { write, notificationPreferenceGenerationRef, state: () => state };
}

test('remote opt-outs bump the generation and remote opt-ins do not', () => {
  const turnedOff = remoteWriterScenario(true);
  turnedOff.write({ preferences: { notificationsEnabled: false }, sessions: [] });
  assert.strictEqual(turnedOff.notificationPreferenceGenerationRef.current, 1);
  assert.strictEqual(turnedOff.state().preferences.notificationsEnabled, false);

  const unsetToOff = remoteWriterScenario(undefined);
  unsetToOff.write({ preferences: { notificationsEnabled: false }, sessions: [] });
  assert.strictEqual(unsetToOff.notificationPreferenceGenerationRef.current, 1);

  const sessionsOnly = remoteWriterScenario(true);
  sessionsOnly.write((prev: any) => ({ ...prev, sessions: ['synced'] }));
  assert.strictEqual(sessionsOnly.notificationPreferenceGenerationRef.current, 0);
  assert.deepStrictEqual(sessionsOnly.state().sessions, ['synced']);

  const turnedOn = remoteWriterScenario(undefined);
  turnedOn.write((prev: any) => ({ ...prev, preferences: { ...prev.preferences, notificationsEnabled: true } }));
  assert.strictEqual(turnedOn.notificationPreferenceGenerationRef.current, 0);
  assert.strictEqual(turnedOn.state().preferences.notificationsEnabled, true);
});

test('AppRoot routes cloud sync writes through the remote setter', () => {
  assert.match(appRoot, /useCloudSync\(\s*userState,\s*setUserStateFromRemote,/);
});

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
  const block = slice('<NotificationPrimer', 2900);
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
  assert.match(block, /if \(celebrationOverlayActiveRef\.current\) \{\s*const queuedOwnerId = ownerIdRef\.current;\s*const queuedAuthOwnerId = authenticatedOwnerIdRef\.current;\s*notifPrimerPendingOwnerRef\.current = \(\) => [^;]*;\s*setNotifPrimerPending\(true\);\s*\} else \{\s*setShowNotificationPrimer\(true\);\s*\}/);
  assert.match(appRoot, /celebrationOverlayActiveRef\.current = celebration !== null \|\| levelUpPhase !== 'none' \|\| pendingChallengeCelebration !== null;/);
});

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
  const generation = 0;
  let owner = 'a';
  let resolve!: (granted: boolean) => void;
  const permission = new Promise<boolean>(done => { resolve = done; });
  const calls: any[] = [];
  const withNotificationsEnabled = appRootHelper('withNotificationsEnabled');
  const grantUnlessOptedOut = appRootHelper('grantUnlessOptedOut', { withNotificationsEnabled });
  const scope = {
    userState, userStateRef, updatedSessions: userState.sessions, generation, notificationPreferenceGenerationRef,
    isCurrentOperation: () => owner === 'a',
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
  if (change === 'owner') { owner = 'b'; state = { preferences: { soundEnabled: false }, sessions: ['replacement'] }; userStateRef.current = state; }
  if (change === 'unrelated') { state = { preferences: { soundEnabled: false }, sessions: ['saved', 'new'] }; userStateRef.current = state; }
  resolve(true);
  await permission;
  await Promise.resolve();
  return { state, calls, userStateRef, notificationPreferenceGenerationRef, changeOwner: () => { owner = 'b'; } };
}

test('first-rep deferred permission respects a newer disable', async () => {
  const result = await firstRepScenario('disabled');
  assert.strictEqual(result.state.preferences.notificationsEnabled, false);
  assert.strictEqual(result.calls.length, 0);
});

test('first-rep permission keeps serial and unrelated-edit controls', async () => {
  const normal = await firstRepScenario('none');
  assert.strictEqual(normal.state.preferences.notificationsEnabled, true);
  assert.strictEqual(normal.calls.length, 1);
  const disabled = await firstRepScenario('pre-disabled');
  assert.strictEqual(disabled.calls.length, 0);
  const unrelated = await firstRepScenario('unrelated');
  assert.strictEqual(unrelated.state.preferences.soundEnabled, false);
  assert.deepStrictEqual(unrelated.calls[0].sessions, ['saved', 'new']);
});

test('first-rep deferred permission ignores a changed owner', async () => {
  const result = await firstRepScenario('owner');
  assert.deepStrictEqual(result.state, { preferences: { soundEnabled: false }, sessions: ['replacement'] });
  assert.strictEqual(result.calls.length, 0);
});

test('first-rep queued reconciliation reads current state and rejects a changed owner', async () => {
  const result = await firstRepScenario('none');
  assert.strictEqual(result.calls.length, 1);
  assert.strictEqual(typeof result.calls[0].getCurrent, 'function');
  result.userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: ['later'] };
  assert.deepStrictEqual(result.calls[0].getCurrent(), result.userStateRef.current);
  result.changeOwner();
  assert.strictEqual(result.calls[0].getCurrent(), null);
});

test('first-rep queued reconciliation rejects a later preference generation change', async () => {
  const result = await firstRepScenario('none');
  assert.strictEqual(result.calls.length, 1);
  assert.notStrictEqual(result.calls[0].getCurrent(), null);
  result.notificationPreferenceGenerationRef.current++;
  assert.strictEqual(result.calls[0].getCurrent(), null);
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
  const reconciliations: any[] = [];
  const scope = {
    userStateRef,
    setUserStateRaw: (update: any) => { state = update; },
    notificationPreferenceGenerationRef,
    applyOwnerFencedReminderCancellation: (preferences: any, sessions: any) => {
      reconciliations.push({ preferences, sessions });
      return Promise.resolve(true);
    },
  };
  const write = Function(...Object.keys(scope), remoteWriterCode())(...Object.values(scope));
  return { write, notificationPreferenceGenerationRef, reconciliations, state: () => state };
}

test('remote opt-outs bump the generation, cancel scheduled reminders, and leave opt-ins and benign edits alone', async () => {
  const turnedOff = remoteWriterScenario(true);
  turnedOff.write({ preferences: { notificationsEnabled: false }, sessions: [] });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(turnedOff.notificationPreferenceGenerationRef.current, 1);
  assert.strictEqual(turnedOff.state().preferences.notificationsEnabled, false);
  assert.strictEqual(turnedOff.reconciliations.length, 1, 'a remote opt-out must cancel already-scheduled reminders');
  assert.strictEqual(turnedOff.reconciliations[0].preferences.notificationsEnabled, false);

  const unsetToOff = remoteWriterScenario(undefined);
  unsetToOff.write({ preferences: { notificationsEnabled: false }, sessions: [] });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(unsetToOff.notificationPreferenceGenerationRef.current, 1);
  assert.strictEqual(unsetToOff.reconciliations.length, 1);

  const sessionsOnly = remoteWriterScenario(true);
  sessionsOnly.write((prev: any) => ({ ...prev, sessions: ['synced'] }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(sessionsOnly.notificationPreferenceGenerationRef.current, 0);
  assert.deepStrictEqual(sessionsOnly.state().sessions, ['synced']);
  assert.strictEqual(sessionsOnly.reconciliations.length, 0, 'a benign edit must not touch scheduled reminders');

  const stillOff = remoteWriterScenario(false);
  stillOff.write({ preferences: { notificationsEnabled: false }, sessions: ['later'] });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(stillOff.reconciliations.length, 0, 'a repeat opt-out is not a preference change');

  const turnedOn = remoteWriterScenario(undefined);
  turnedOn.write((prev: any) => ({ ...prev, preferences: { ...prev.preferences, notificationsEnabled: true } }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(turnedOn.notificationPreferenceGenerationRef.current, 0);
  assert.strictEqual(turnedOn.state().preferences.notificationsEnabled, true);
  assert.strictEqual(turnedOn.reconciliations.length, 0, 'a remote opt-in must not cancel reminders the user just enabled');
});

test('AppRoot routes cloud sync writes through the remote setter', () => {
  assert.match(appRoot, /useCloudSync\(\s*userState,\s*setUserStateFromRemote,/);
});

// F-012: OS permission being available must not silently re-enable Tempo
// notifications after the user explicitly turned them off.
test('F-012: the already-granted first-rep path respects an explicit opt-out', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>');
  assert.match(block, /const explicitlyOptedOut = current\.preferences\?\.notificationsEnabled === false;/);
  assert.match(block, /if \(alreadyGranted && !explicitlyOptedOut\) \{/);
});

// F-013: both first-rep enablement paths must reconcile existing scheduled
// reps' OS reminders, not just the daily family -- and (F-011/F-145) must do
// so through the confirmed-cancellation gate, not a bare scheduleRepReminders.
test('F-013: the already-granted first-rep path reconciles scheduled-rep reminders through the confirmed-cancellation gate', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 1700);
  assert.match(block, /applyReminderReconciliation\(\s*enabled\.preferences,\s*enabled\.sessions,\s*\(\) => stillCurrent\(\)\s*\?\s*grantUnlessOptedOut\(userStateRef\.current\)\s*:\s*null,/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
});

test('F-013: the notification-primer enable path reconciles scheduled-rep reminders through the confirmed-cancellation gate', () => {
  const block = slice('<NotificationPrimer', 2400);
  assert.match(block, /applyReminderReconciliation\(\s*enabled\.preferences,\s*enabled\.sessions,\s*\(\) => isCurrent\(\) \? withNotificationsEnabled\(userStateRef\.current\) : null,/);
  assert.doesNotMatch(block, /scheduleRepReminders\(/);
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

test('F-014: the foreground/mount reconciliation effect never writes notificationsEnabled and instead sets the separate blocked signal', () => {
  const start = appRoot.indexOf('const reconcileNotifications = async () => {');
  const end = appRoot.indexOf('void reconcileNotifications().catch(', start);
  assert.ok(start >= 0 && end > start, 'foreground reconciliation callback boundaries exist');
  const block = appRoot.slice(start, end);
  assert.match(block, /if \(Platform\.OS === 'web'\) return;/);
  assert.match(block, /await checkNotificationPermissionGranted\(\)\.catch\(\(\) => false\)/);
  assert.match(block, /setNotificationsPermissionBlocked\(isNotificationDeliveryBlocked\(true, permissionGranted\)\)/);
  // The user's saved preference must never be assigned inside this effect.
  // The only literal is the detached cancellation snapshot, which never reaches state.
  const withoutSnapshot = block.replace(/const getCancellationCurrent = \(\) => \{[\s\S]*?\n\s*\};/, '');
  assert.notStrictEqual(withoutSnapshot, block, 'cancellation snapshot exists');
  assert.doesNotMatch(withoutSnapshot, /notificationsEnabled: (true|false)/);
  assert.doesNotMatch(block, /setUserState|userStateRef\.current = /);
  assert.match(appRoot, /AppState\.addEventListener\('change', state => \{\s*if \(state === 'active'\) void reconcileNotifications\(\)\.catch\(/);
});

// F-071: if the async permission check resolves after the celebration has
// already dismissed, the primer must surface immediately instead of waiting
// for an unrelated later celebration to pick up a stale pending flag.
test('F-071: a late permission-check resolution shows the primer immediately when no celebration is active', () => {
  const block = slice('checkNotificationPermissionGranted().then(alreadyGranted =>', 2200);
  assert.match(block, /if \(celebrationOverlayActiveRef\.current\) \{\s*const queuedOwnerId = ownerIdRef\.current;\s*const queuedAuthOwnerId = authenticatedOwnerIdRef\.current;\s*notifPrimerPendingOwnerRef\.current = \(\) => [^;]*;\s*setNotifPrimerPending\(true\);\s*\} else \{\s*setShowNotificationPrimer\(true\);\s*\}/);
  assert.match(appRoot, /celebrationOverlayActiveRef\.current = celebrationVisible\s*\|\| \(levelUpVisible && levelUpPhase !== 'none'\)\s*\|\| pendingChallengeVisible;/);
});

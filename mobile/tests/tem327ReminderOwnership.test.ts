// TEM-327: owner- and preference-fenced reminder work that outlives its
// React callback — remote opt-outs and verified cloud account adoption.
// These tests run the AppRoot callbacks extracted from source (the same
// technique as the existing reminder tests) against the real notification
// module with a fake native scheduler, so the assertions observe behavior
// rather than source ordering.
import fs from 'fs';
import path from 'path';
import { isReminderOwnerCurrent, ReminderOwnerSnapshot } from '../src/shared/lib/reminderOwnership';

declare const test: (name: string, fn: () => Promise<void> | void) => void;
declare const assert: typeof import('assert');

const ts = require('typescript');
const Module = require('module');
const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const cloudSync = fs.readFileSync(path.join(__dirname, '../src/supabase/useCloudSync.ts'), 'utf8');

function parse(fileName: string, source: string) {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

const appRootSource = parse('AppRoot.tsx', appRoot);
const cloudSyncSource = parse('useCloudSync.ts', cloudSync);

function appRootCallback(name: string, scope: Record<string, unknown>): any {
  let expression: any;
  function visit(node: any) {
    if (ts.isVariableDeclaration(node) && node.name.getText(appRootSource) === name) {
      expression = ts.isCallExpression(node.initializer) ? node.initializer.arguments[0] : node.initializer;
    }
    ts.forEachChild(node, visit);
  }
  visit(appRootSource);
  assert.ok(expression, `${name} exists in AppRoot.tsx`);
  const code = ts.transpileModule(`return (${expression.getText(appRootSource)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

function ownerRefs(owner = 'a') {
  const state: any = { preferences: { notificationsEnabled: true }, sessions: [] as any[] };
  return {
    state,
    refs: {
      userStateRef: { current: state },
      ownerIdRef: { current: owner },
      authenticatedOwnerIdRef: { current: owner },
      authSessionVersionRef: { current: 1 },
      revenueCatAccountGenerationRef: { current: 1 },
      authIdentityResolvedRef: { current: true },
      persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
      isAccountBoundaryInProgress: () => false,
    },
  };
}

test('TEM-327: owner fencing rejects every identity boundary change and accepts a serial control', () => {
  const captured: ReminderOwnerSnapshot = {
    ownerId: 'a', identityResolved: true, accountBoundaryInProgress: false,
  };
  assert.strictEqual(isReminderOwnerCurrent(captured, { ...captured }), true, 'serial control');
  assert.strictEqual(isReminderOwnerCurrent(captured, { ...captured, ownerId: 'b' }), false, 'cache owner changed');
  const b = { ...captured, ownerId: 'b' };
  const c = { ...captured, ownerId: 'c' };
  assert.strictEqual(isReminderOwnerCurrent(b, c), false, 'a second consecutive account change is rejected');
  assert.strictEqual(isReminderOwnerCurrent(c, c), true, 'the newest owner is accepted');
  assert.strictEqual(isReminderOwnerCurrent(captured, { ...captured, identityResolved: false }), false, 'identity unresolved');
  assert.strictEqual(isReminderOwnerCurrent(captured, { ...captured, accountBoundaryInProgress: true }), false, 'boundary in progress');
});

test('TEM-327: the extracted owner guard reads live state until an owner switch, then returns null', () => {
  const { state, refs } = ownerRefs();
  const createGuard = appRootCallback('createCurrentReminderStateGetter', {
    ...refs,
    isReminderOwnerCurrent,
  });
  const getCurrent = createGuard();
  assert.strictEqual(getCurrent(), state, 'serial control sees the current state');
  refs.userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
  assert.deepStrictEqual(getCurrent(), refs.userStateRef.current, 'same-owner state edits stay visible');
  refs.ownerIdRef.current = 'b';
  assert.strictEqual(getCurrent(), null, 'a different cache owner is rejected');
});

function withNotifications(run: (api: any, fake: any) => Promise<void>): Promise<void> {
  const load = Module._load;
  const modulePath = require.resolve('../src/shared/lib/notifications');
  const saved = require.cache[modulePath];
  const scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'unrelated']);
  const cancelled: string[] = [];
  const data = new Map<string, string>();
  const store = {
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); },
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
  let pauseEnumeration = false;
  let releaseEnumeration!: () => void;
  let enteredEnumeration!: () => void;
  const enumerationEntered = new Promise<void>(resolve => { enteredEnumeration = resolve; });
  const enumerationGate = new Promise<void>(resolve => { releaseEnumeration = resolve; });
  const fake = {
    scheduled,
    cancelled,
    data,
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
    setNotificationHandler: () => {},
    pauseNextEnumeration: () => { pauseEnumeration = true; },
    enteredEnumeration: enumerationEntered,
    releaseEnumeration: () => releaseEnumeration(),
    getAllScheduledNotificationsAsync: async () => {
      if (pauseEnumeration) {
        pauseEnumeration = false;
        enteredEnumeration();
        await enumerationGate;
      }
      return [...scheduled].map(identifier => ({ identifier }));
    },
    cancelScheduledNotificationAsync: async (identifier: string) => {
      cancelled.push(identifier);
      scheduled.delete(identifier);
    },
    scheduleNotificationAsync: async (request: any) => {
      scheduled.add(request.identifier);
      return request.identifier;
    },
  };
  Module._load = function (request: string, parent: unknown, isMain: boolean) {
    if (request === 'expo-notifications') return fake;
    if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: store };
    return load.call(this, request, parent, isMain);
  };
  delete require.cache[modulePath];
  return Promise.resolve()
    .then(() => run(require(modulePath), fake))
    .finally(() => {
      Module._load = load;
      delete require.cache[modulePath];
      if (saved) require.cache[modulePath] = saved;
    });
}

function reminderChain(api: any, refs: Record<string, any>) {
  const applyReminderReconciliation = appRootCallback('applyReminderReconciliation', {
    reconcileReminders: api.reconcileReminders,
    recordReminderCancellationOutcome: async () => {},
    hasPremiumEntitlement: true,
    getStaminaTracking: () => ({}),
    capStaminaForPlan: () => ({ currentDurationTarget: 45 }),
    isPremiumUser: () => true,
  });
  const createCurrentReminderStateGetter = appRootCallback('createCurrentReminderStateGetter', {
    ...refs,
    isReminderOwnerCurrent,
  });
  const applyReminderReconciliationWithGetter = appRootCallback('applyReminderReconciliationWithGetter', {
    applyReminderReconciliation,
  });
  const applyCurrentOwnerReminderReconciliation = appRootCallback('applyCurrentOwnerReminderReconciliation', {
    applyReminderReconciliationWithGetter,
    createCurrentReminderStateGetter,
  });
  const applyOwnerFencedReminderCancellation = appRootCallback('applyOwnerFencedReminderCancellation', {
    applyReminderReconciliationWithGetter,
    ownerIdRef: refs.ownerIdRef,
    userStateRef: refs.userStateRef,
  });
  return { applyReminderReconciliation, applyCurrentOwnerReminderReconciliation, applyOwnerFencedReminderCancellation };
}

function remoteSetter(api: any, refs: Record<string, any>, notificationPreferenceGenerationRef = { current: 0 }) {
  const { applyOwnerFencedReminderCancellation } = reminderChain(api, refs);
  const setUserStateFromRemote = appRootCallback('setUserStateFromRemote', {
    ...refs,
    notificationPreferenceGenerationRef,
    setUserStateRaw: (next: any) => { refs.userStateRef.current = next; },
    applyOwnerFencedReminderCancellation,
  });
  return { setUserStateFromRemote, notificationPreferenceGenerationRef };
}

test('TEM-327: a remote opt-out cancels already-scheduled reminders through the real reconciliation', async () => {
  await withNotifications(async (api, fake) => {
    const { refs } = ownerRefs();
    refs.userStateRef.current = { preferences: { notificationsEnabled: true }, sessions: [] };
    // An account boundary in flight must not block a cancellation-only
    // opt-out; the cache owner is the only fence that matters here.
    refs.isAccountBoundaryInProgress = () => true;
    const { setUserStateFromRemote, notificationPreferenceGenerationRef } = remoteSetter(api, refs);

    setUserStateFromRemote({ preferences: { notificationsEnabled: false }, sessions: [] });
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.strictEqual(notificationPreferenceGenerationRef.current, 1);
    assert.deepStrictEqual([...fake.scheduled], ['unrelated'], 'the remote opt-out must cancel the recurring families');
    assert.ok(fake.cancelled.includes('tempo-daily-old'));
    assert.ok(fake.cancelled.includes('tempo-rep-old'));
  });
});

test('TEM-327: a remote opt-in or benign edit never cancels scheduled reminders', async () => {
  await withNotifications(async (api, fake) => {
    const { refs } = ownerRefs();
    refs.userStateRef.current = { preferences: {}, sessions: [] };
    const { setUserStateFromRemote } = remoteSetter(api, refs);

    setUserStateFromRemote((prev: any) => ({ ...prev, preferences: { ...prev.preferences, notificationsEnabled: true } }));
    setUserStateFromRemote((prev: any) => ({ ...prev, sessions: ['synced'] }));
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.deepStrictEqual([...fake.scheduled].sort(), ['tempo-daily-old', 'tempo-rep-old', 'unrelated']);
    assert.deepStrictEqual(fake.cancelled, []);
  });
});

test('TEM-327: a re-enable before a queued remote opt-out runs is never rebuilt by the opt-out path', async () => {
  await withNotifications(async (api, fake) => {
    const { refs } = ownerRefs();
    refs.userStateRef.current = { preferences: { notificationsEnabled: true }, sessions: [] };
    const { setUserStateFromRemote } = remoteSetter(api, refs);

    fake.pauseNextEnumeration();
    setUserStateFromRemote({ preferences: { notificationsEnabled: false }, sessions: [] });
    await fake.enteredEnumeration;
    // The user turns notifications back on before the queued cancellation
    // reaches the native scheduler.
    refs.userStateRef.current = { preferences: { notificationsEnabled: true }, sessions: [] };
    fake.releaseEnumeration();
    await new Promise(resolve => setTimeout(resolve, 10));

    assert.deepStrictEqual([...fake.scheduled], ['unrelated'], 'the stale opt-out must not schedule a replacement set');
  });
});

test('TEM-327: consecutive owners reject queued work and only the newest owner schedules', async () => {
  await withNotifications(async (api, fake) => {
    const { refs } = ownerRefs('b');
    const bState = { preferences: { notificationsEnabled: true, scheduledReps: [{ id: 'b-rep', enabled: true, daysOfWeek: [1], hour: 9, minute: 0, label: 'B', category: 'Work', durationMinutes: 25, mode: 'Focus' }] }, sessions: [] };
    const cState = { preferences: { notificationsEnabled: true, scheduledReps: [{ id: 'c-rep', enabled: true, daysOfWeek: [2], hour: 10, minute: 0, label: 'C', category: 'Work', durationMinutes: 25, mode: 'Focus' }] }, sessions: [] };
    refs.userStateRef.current = bState;
    const { applyCurrentOwnerReminderReconciliation } = reminderChain(api, refs);

    fake.pauseNextEnumeration();
    const bReconcile = applyCurrentOwnerReminderReconciliation(bState.preferences, bState.sessions);
    await fake.enteredEnumeration;
    // A second account change lands while B's cancellation is in flight.
    refs.ownerIdRef.current = 'c';
    refs.userStateRef.current = cState;
    fake.releaseEnumeration();
    await bReconcile;

    assert.ok(!fake.scheduled.has('tempo-rep-b-rep-1'), 'B must not schedule after C takes over');
    assert.strictEqual(await applyCurrentOwnerReminderReconciliation(cState.preferences, cState.sessions), true);
    assert.ok(fake.scheduled.has('tempo-rep-c-rep-2'), 'C schedules after the queue drains');
    assert.ok(!fake.scheduled.has('tempo-rep-b-rep-1'));
  });
});

function adoptionCommits() {
  const found: any[] = [];
  function visit(node: any) {
    if (ts.isVariableDeclaration(node) && node.name.getText(cloudSyncSource) === 'commitAdoption') found.push(node.initializer);
    ts.forEachChild(node, visit);
  }
  visit(cloudSyncSource);
  assert.strictEqual(found.length, 2, 'both cloud adoption effects must commit through an adoption callback');
  return found.map(expression => ts.transpileModule(`return (${expression.getText(cloudSyncSource)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText);
}

function runAdoptionCommit(code: string, foreground: boolean, sameOwner: boolean) {
  const events: string[] = [];
  let state: any = { preferences: { notificationsEnabled: false }, sessions: ['old'] };
  let adoptedState: any = null;
  let ownerAtAdoption: string | null = null;
  const remote = { preferences: { notificationsEnabled: true }, sessions: ['new'] };
  const scope: Record<string, any> = {
    sameOwner,
    remote,
    userId: 'b',
    statusOperation: 1,
    mergeState: (local: any, next: any) => ({ ...local, ...next }),
    ownerIdRef: { current: 'a' },
    setUserState: (update: any) => {
      state = typeof update === 'function' ? update(state) : update;
      events.push('state');
    },
    finishStatusOperation: () => { events.push('status'); },
    onDifferentAccountAdopted: (next: any) => {
      events.push('adopted');
      adoptedState = next;
      ownerAtAdoption = scope.ownerIdRef.current;
    },
  };
  if (foreground) {
    scope.result = { sameOwner, remote, userId: 'b' };
    scope.resolveForegroundState = (prev: any, result: any) => result.sameOwner ? prev : result.remote;
  }
  const commit = Function(...Object.keys(scope), code)(...Object.values(scope));
  commit();
  return { events, state, adoptedState, ownerAtAdoption };
}

test('TEM-327: both cloud adoption paths invoke the reminder-aware callback after the new state and owner commit', () => {
  for (const foreground of [false, true]) {
    const outcome = runAdoptionCommit(adoptionCommits()[foreground ? 1 : 0], foreground, false);
    assert.strictEqual(outcome.ownerAtAdoption, 'b', 'the callback must observe the committed owner');
    assert.deepStrictEqual(outcome.adoptedState, {
      preferences: { notificationsEnabled: true }, sessions: ['new'],
    });
    assert.deepStrictEqual(outcome.state, outcome.adoptedState, 'the callback must observe the committed state');
    const adoptedIndex = outcome.events.indexOf('adopted');
    assert.ok(adoptedIndex > outcome.events.indexOf('state'));
    assert.ok(adoptedIndex > outcome.events.indexOf('status'));
  }
});

test('TEM-327: a same-owner cloud merge does not trigger the adoption reminder reconciliation', () => {
  for (const foreground of [false, true]) {
    const outcome = runAdoptionCommit(adoptionCommits()[foreground ? 1 : 0], foreground, true);
    assert.strictEqual(outcome.adoptedState, null);
    assert.ok(!outcome.events.includes('adopted'));
  }
});

test('TEM-327: AppRoot adoption wires achievement adoption and owner-fenced reminder reconciliation together', () => {
  const calls: string[] = [];
  let reconciledState: any = null;
  const handler = appRootCallback('handleDifferentAccountAdopted', {
    adoptAchievementUnlockTrackingForNewOwner: () => calls.push('achievements'),
    reconcileNotificationsAfterAccountReplace: (next: any) => {
      calls.push('reminders');
      reconciledState = next;
    },
  });
  const next = { preferences: { notificationsEnabled: true }, sessions: ['b'] };
  handler(next);
  assert.deepStrictEqual(calls, ['achievements', 'reminders']);
  assert.deepStrictEqual(reconciledState, next);
});

test('TEM-327: account-replace reconciliation failure logs only a fixed message', async () => {
  const warnings: unknown[][] = [];
  const wrapper = appRootCallback('reconcileNotificationsAfterAccountReplace', {
    bumpReminderGeneration: () => {},
    applyCurrentOwnerReminderReconciliation: () => Promise.reject(new Error('synthetic-private-marker')),
    console: { warn: (...args: unknown[]) => warnings.push(args) },
  });
  wrapper({ preferences: { notificationsEnabled: false }, sessions: [] });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepStrictEqual(warnings, [['[tempo] notification reconciliation after account change failed']]);
  assert.ok(!JSON.stringify(warnings).includes('synthetic-private-marker'));
});

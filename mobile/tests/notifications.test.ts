import { PlannedRep, ScheduledRep } from '../src/shared/types';
import { canScheduleRemindersForCurrentOwner } from '../src/shared/lib/activeRepPersistence';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const Module = require('module');
const load = Module._load;
const scheduledRequests: any[] = [];
let scheduled = new Set<string>();
let nextId = 0;
// Lets tests simulate a cancellation failure (F-011/F-145) without touching
// the "happy path" mock every other test in this file relies on.
let cancelShouldFail = false;
// The Node runner has no native AsyncStorage. Model the durable retry ledger
// for cancellation-failure tests so a later reconciliation can drain it.
const pendingCancelStore = new Map<string, string>();
const pendingCancelStorage = {
  getItem: async (key: string) => pendingCancelStore.get(key) ?? null,
  setItem: async (key: string, value: string) => { pendingCancelStore.set(key, value); },
  removeItem: async (key: string) => { pendingCancelStore.delete(key); },
  getAllKeys: async () => [...pendingCancelStore.keys()],
};
const cancellationControl: { gate: Promise<void> | null; onStarted: (() => void) | null; failAfterGate: boolean } = {
  gate: null,
  onStarted: null,
  failAfterGate: false,
};
// TEM-274 defect tests pause the OS permission and schedule calls to model an account switch that lands
// mid-operation. Unset gates leave every call immediate, so the other tests in this file are unaffected.
const permissionControl: { gate: Promise<void> | null; onStarted: (() => void) | null } = { gate: null, onStarted: null };
const scheduleControl: { gate: Promise<void> | null; onStarted: (() => void) | null } = { gate: null, onStarted: null };
const Notifications = {
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    TIME_INTERVAL: 'timeInterval',
    DATE: 'date',
  },
  setNotificationHandler: () => {},
  getPermissionsAsync: async () => {
    if (permissionControl.gate) {
      permissionControl.onStarted?.();
      await permissionControl.gate;
    }
    return { status: 'granted' };
  },
  getAllScheduledNotificationsAsync: async () => [...scheduled].map(identifier => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => {
    if (cancelShouldFail) throw new Error('simulated OS cancellation failure');
    if (cancellationControl.gate) {
      cancellationControl.onStarted?.();
      await cancellationControl.gate;
      if (cancellationControl.failAfterGate) throw new Error('simulated late OS cancellation failure');
    }
    scheduled.delete(identifier);
  },
  cancelAllScheduledNotificationsAsync: async () => { scheduled.clear(); },
  scheduleNotificationAsync: async (request: any) => {
    if (scheduleControl.gate) {
      scheduleControl.onStarted?.();
      await scheduleControl.gate;
    }
    scheduledRequests.push(request);
    const identifier = request.identifier || `generated-${++nextId}`;
    scheduled.add(identifier);
    return identifier;
  },
};

Module._load = function notificationLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === 'expo-notifications') return Notifications;
  return load.call(this, request, parent, isMain);
};

// Other test files register their module loaders after this file. Install the
// storage fixture during the actual test, and restore the exact prior loader.
async function withPendingCancelStorage<T>(operation: () => Promise<T>): Promise<T> {
  const previousLoad = Module._load;
  Module._load = function pendingCancelLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === '@react-native-async-storage/async-storage') return pendingCancelStorage;
    return previousLoad.call(this, request, parent, isMain);
  };
  try {
    return await operation();
  } finally {
    Module._load = previousLoad;
  }
}

const {
  cancelAllReminders,
  cancelIdleWrapUpNudge,
  replaceIdleWrapUpNudge,
  scheduleIdleWrapUpNudgeAt,
  getScheduledRepNotificationContent,
  reconcileReminders,
  bumpReminderGeneration,
  scheduleDailyReminders,
  scheduleRepReminders,
} = require('../src/shared/lib/notifications');
const { resolveLeaveMirrorCorrection } = require('../src/shared/lib/sessionHelpers');
const { createReminderReconciliationQueue, retryPendingReminderCancellation } = require('../src/shared/lib/reminderRetry');

// Exercise the production owner-aware queue used by AppRoot. The Settings
// callbacks are extracted from AppRoot, while this fixture supplies their
// mounted refs and the same reconciliation engine as the app.
function mountedReminderQueue(userStateRef: { current: any }, ownerIdRef: { current: string }, authenticatedOwnerIdRef: { current: string }, accountGeneration: { current: number }) {
  return createReminderReconciliationQueue({
    getCurrent: () => ({
      ownerId: ownerIdRef.current,
      state: userStateRef.current,
      identity: String(accountGeneration.current),
      ready: true,
      boundary: false,
    }),
    reconcile: (state: any, ownerId: string) => reconcileReminders(state.preferences, 45, {
      plannedReps: state.plannedReps ?? [],
      sessions: state.sessions,
      isCurrent: () => ownerIdRef.current === ownerId && userStateRef.current === state && accountGeneration.current === 1,
      canScheduleReminderSet: () => ownerIdRef.current === authenticatedOwnerIdRef.current,
    }),
    record: async () => {},
  });
}


test('Settings grant reconciliation rechecks owner and preferences after native cancellation starts', async () => {
  const fs = require('fs');
  const path = require('path');
  const ts = require('typescript');
  const source = ts.createSourceFile('AppRoot.tsx', fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function callback(name: string, scope: Record<string, unknown>) {
    let expression: any;
    function visit(node: any) {
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) expression = name === 'applyReminderReconciliation' ? node.initializer.arguments[0] : node.initializer;
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(expression, name);
    const code = ts.transpileModule(`return (${expression.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    return Function(...Object.keys(scope), code)(...Object.values(scope));
  }
  for (const change of ['unchanged', 'owner', 'disabled']) {
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.getAllScheduledNotificationsAsync;
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const userStateRef: any = { current: { preferences: { notificationsEnabled: false }, sessions: [] } };
    const ownerIdRef = { current: 'first' };
    const authenticatedOwnerIdRef = { current: 'first' };
    const revenueCatAccountGenerationRef = { current: 1 };
    const notificationPreferenceGenerationRef = { current: 0 };
    let queued: Promise<unknown> | undefined;
    const apply = callback('applyReminderReconciliation', {
      reminderReconciliationQueueRef: { current: mountedReminderQueue(userStateRef, ownerIdRef, authenticatedOwnerIdRef, revenueCatAccountGenerationRef) },
      ownerIdRef, isAccountBoundaryInProgress: () => false,
    });
    const handler = callback('handleUpdatePreferences', {
      bumpReminderGeneration,
      userState: userStateRef.current, userStateRef, ownerIdRef, authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef, notificationPreferenceGenerationRef,
      notificationEnabledRequestGenerationRef: { current: 0 }, isAccountBoundaryInProgress: () => false,
      setUserState: (update: any) => { userStateRef.current = update(userStateRef.current); },
      requestNotificationPermission: async () => true, recordTrainingFrequencyChange: () => [],
      applyReminderReconciliation: (...args: unknown[]) => { queued = apply(...args); return queued; },
    });
    try {
      handler({ notificationsEnabled: true });
      await started;
      assert.ok(queued, 'Settings reconciliation started');
      if (change === 'owner') ownerIdRef.current = 'second';
      if (change === 'disabled') userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
      release();
      await queued;
      assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
    } finally {
      Notifications.getAllScheduledNotificationsAsync = original;
    }
  }
});

for (const change of ['unchanged', 'owner', 'disabled', 'schedule']) {
  test(`Settings schedule edit rechecks current preferences after cancellation starts: ${change}`, async () => {
    const fs = require('fs');
    const path = require('path');
    const ts = require('typescript');
    const source = ts.createSourceFile('AppRoot.tsx', fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function callback(name: string, scope: Record<string, unknown>) {
      let expression: any;
      function visit(node: any) {
        if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) expression = name === 'applyReminderReconciliation' ? node.initializer.arguments[0] : node.initializer;
        ts.forEachChild(node, visit);
      }
      visit(source);
      assert.ok(expression, name);
      const code = ts.transpileModule(`return (${expression.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
      return Function(...Object.keys(scope), code)(...Object.values(scope));
    }
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.getAllScheduledNotificationsAsync;
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const userStateRef: any = { current: { preferences: { notificationsEnabled: true, trainingDays: [1] }, sessions: [] } };
    const ownerIdRef = { current: 'first' };
    const authenticatedOwnerIdRef = { current: 'first' };
    const revenueCatAccountGenerationRef = { current: 1 };
    const notificationPreferenceGenerationRef = { current: 0 };
    let queued: Promise<unknown> | undefined;
    const apply = callback('applyReminderReconciliation', {
      reminderReconciliationQueueRef: { current: mountedReminderQueue(userStateRef, ownerIdRef, authenticatedOwnerIdRef, revenueCatAccountGenerationRef) },
      ownerIdRef, isAccountBoundaryInProgress: () => false,
    });
    const handler = callback('handleUpdatePreferences', {
      bumpReminderGeneration,
      userState: userStateRef.current, userStateRef, ownerIdRef, authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef, notificationPreferenceGenerationRef,
      notificationEnabledRequestGenerationRef: { current: 0 }, isAccountBoundaryInProgress: () => false,
      setUserState: (update: any) => { userStateRef.current = update(userStateRef.current); },
      requestNotificationPermission: async () => true, recordTrainingFrequencyChange: () => [],
      applyReminderReconciliation: (...args: unknown[]) => { queued = apply(...args); return queued; },
    });
    try {
      handler({ notificationsEnabled: true, trainingDays: [2] });
      await started;
      assert.ok(queued, 'Settings edit reconciliation started');
      if (change === 'owner') ownerIdRef.current = 'second';
      if (change === 'disabled') userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
      if (change === 'schedule') userStateRef.current = { preferences: { notificationsEnabled: true, trainingDays: [3, 5], trainingTime: '07:35' }, sessions: [] };
      release();
      await queued;
      if (change === 'schedule') {
        assert.deepStrictEqual(scheduledRequests.map(({ identifier, trigger }: any) => ({ identifier, trigger })), [
          { identifier: 'tempo-daily-morning-3', trigger: { type: 'weekly', weekday: 4, hour: 7, minute: 35 } },
          { identifier: 'tempo-daily-afternoon-3', trigger: { type: 'weekly', weekday: 4, hour: 15, minute: 0 } },
          { identifier: 'tempo-daily-evening-3', trigger: { type: 'weekly', weekday: 4, hour: 21, minute: 0 } },
          { identifier: 'tempo-daily-morning-5', trigger: { type: 'weekly', weekday: 6, hour: 7, minute: 35 } },
          { identifier: 'tempo-daily-afternoon-5', trigger: { type: 'weekly', weekday: 6, hour: 15, minute: 0 } },
          { identifier: 'tempo-daily-evening-5', trigger: { type: 'weekly', weekday: 6, hour: 21, minute: 0 } },
          { identifier: 'tempo-daily-weekly', trigger: { type: 'weekly', weekday: 2, hour: 19, minute: 0 } },
        ]);
      } else {
        assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 4 : 0, change);
      }
    } finally {
      Notifications.getAllScheduledNotificationsAsync = original;
    }
  });
}

test('reminder reconciliation stops scheduling after the owner changes during a native schedule', async () => {
  for (const change of ['unchanged', 'owner', 'disabled']) {
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.scheduleNotificationAsync;
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.scheduleNotificationAsync = async request => {
      Notifications.scheduleNotificationAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original(request);
    };
    let current: any = { preferences: { notificationsEnabled: true, trainingDays: [1] }, trainedRange: 45 };
    const initial = current;
    try {
      const pending = reconcileReminders(initial.preferences, 45, {
        plannedReps: [], sessions: [],
        isCurrent: () => current === initial,
        canScheduleReminderSet: () => current === initial,
      });
      await started;
      if (change === 'owner') current = null;
      if (change === 'disabled') current = { preferences: { notificationsEnabled: false }, trainedRange: 45 };
      release();
      await pending;
      assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 4 : 1, change);
    } finally {
      Notifications.scheduleNotificationAsync = original;
    }
  }
});

test('reminder reconciliation rechecks owner and preferences after cancellation', async () => {
  for (const change of ['unchanged', 'disabled', 'owner']) {
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.getAllScheduledNotificationsAsync;
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    let current: any = { preferences: { notificationsEnabled: true }, trainedRange: 45 };
    const initial = current;
    try {
      const reconciliation = reconcileReminders(initial.preferences, 45, {
        plannedReps: [], sessions: [],
        isCurrent: () => current === initial,
        canScheduleReminderSet: () => current === initial,
      });
      await started;
      if (change === 'disabled') current = { preferences: { notificationsEnabled: false }, trainedRange: 45 };
      if (change === 'owner') current = null;
      release();
      const result = await reconciliation;
      assert.strictEqual(result, true, 'successful cancellation is still reported for a superseded owner');
      assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
    } finally {
      Notifications.getAllScheduledNotificationsAsync = original;
    }
  }
});

test('queued foreground retry checks current intent and owner before touching notifications or retry marker', async () => {
  for (const change of ['disabled', 'owner', 'unchanged']) {
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.getAllScheduledNotificationsAsync;
    let release: () => void = () => {};
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const ownerIdRef = { current: 'first' };
    const userStateRef: any = { current: { preferences: { notificationsEnabled: true }, sessions: [] } };
    let marker = true;
    const queue = createReminderReconciliationQueue({
      getCurrent: () => ({ ownerId: ownerIdRef.current, state: userStateRef.current, ready: true, boundary: false }),
      reconcile: (state: any, ownerId: string) => reconcileReminders(state.preferences, 45, {
        plannedReps: [], sessions: [],
        isCurrent: () => ownerIdRef.current === ownerId && userStateRef.current === state,
        canScheduleReminderSet: () => ownerIdRef.current === 'first',
      }),
      record: (cancelled: boolean) => { marker = !cancelled; },
    });
    const blocker = reconcileReminders(undefined, undefined);
    try {
      await started;
      const retry = retryPendingReminderCancellation({
        stateLoaded: true,
        ownerId: 'first',
        getCurrentOwnerId: () => ownerIdRef.current,
        readPending: async () => marker,
        reconcile: queue,
      });
      if (change === 'disabled') userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
      if (change === 'owner') ownerIdRef.current = 'second';
      release();
      await Promise.all([blocker, retry]);
      assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
      assert.strictEqual(marker, change === 'owner', change);
    } finally {
      release();
      Notifications.getAllScheduledNotificationsAsync = original;
      await blocker;
    }
  }
});

test('Premium foreground queue uses current state and rejects a changed owner', async () => {
  const fs = require('fs');
  const path = require('path');
  const ts = require('typescript');
  const source = ts.createSourceFile('AppRoot.tsx', fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function callback(name: string, scope: Record<string, unknown>) {
    let expression: any;
    function visit(node: any) {
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) expression = node.initializer.arguments[0];
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(expression, name);
    const code = ts.transpileModule(`return (${expression.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    return Function(...Object.keys(scope), code)(...Object.values(scope));
  }
  for (const change of ['unchanged', 'disabled', 'owner']) {
    scheduledRequests.length = 0;
    scheduled = new Set();
    const original = Notifications.getAllScheduledNotificationsAsync;
    let release: () => void = () => {};
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const blocker = reconcileReminders(undefined, undefined);
    const userStateRef: any = { current: { preferences: { notificationsEnabled: true }, sessions: [] } };
    const ownerIdRef = { current: 'first' };
    const persistenceBarrierRef = { current: { hasLoadSucceeded: () => true } };
    let markerWrites = 0;
    let queued: Promise<unknown> | undefined;
    const queue = createReminderReconciliationQueue({
      getCurrent: () => ({ ownerId: ownerIdRef.current, state: userStateRef.current, identity: 'premium', ready: true, boundary: false }),
      reconcile: (state: any, ownerId: string) => reconcileReminders(state.preferences, 45, {
        plannedReps: [], sessions: [],
        isCurrent: () => ownerIdRef.current === ownerId && userStateRef.current === state,
        canScheduleReminderSet: () => ownerIdRef.current === 'first',
      }),
      record: async () => { markerWrites++; },
    });
    let notifyQueued!: () => void;
    const queuedSignal = new Promise<void>(resolve => { notifyQueued = resolve; });
    const foreground = callback('reconcileNotificationState', {
      Platform: { OS: 'ios' }, userStateRef, ownerIdRef, persistenceBarrierRef,
      isAccountBoundaryInProgress: () => false,
      checkNotificationPermissionGranted: async () => true, setNotificationsPermissionBlocked: () => {},
      isNotificationDeliveryBlocked: () => false,
      retryPendingReminderCancellation, getPendingReminderCancellation: async () => false,
      applyReminderReconciliation: (ownerId: string) => { queued = queue(ownerId); notifyQueued(); return queued; },
      console,
    });
    try {
      await started;
      foreground();
      await queuedSignal;
      assert.ok(queued, 'Premium reconciliation was queued');
      if (change === 'disabled') userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
      if (change === 'owner') ownerIdRef.current = 'second';
      release();
      await Promise.all([blocker, queued]);
      assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
      assert.strictEqual(markerWrites, change === 'owner' ? 0 : 1, change);
    } finally {
      release();
      Notifications.getAllScheduledNotificationsAsync = original;
      await blocker;
    }
  }
});

function rep(overrides: Partial<ScheduledRep> = {}): ScheduledRep {
  return {
    id: 'rep-1',
    hour: 9,
    minute: 0,
    daysOfWeek: [1],
    durationMinutes: 45,
    enabled: true,
    ...overrides,
  };
}

test('disabling morning reminders cancels them and keeps other reminder families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-morning-1', 'idle-nudge']);
  const result = await reconcileReminders({ notificationsEnabled: true, morningReminderEnabled: false, trainingDays: [1], scheduledReps: [rep()] }, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
  assert.strictEqual(result, true);
  assert.ok(!scheduled.has('tempo-daily-morning-1'));
  assert.ok(scheduled.has('tempo-daily-afternoon-1'));
  assert.ok(scheduled.has('tempo-daily-evening-1'));
  assert.ok(scheduled.has('tempo-daily-weekly'));
  assert.ok(scheduled.has('tempo-rep-rep-1-1'));
  assert.ok(scheduled.has('idle-nudge'));
});

test('scheduled rep notification names duration, mode, and category', () => {
  const content = getScheduledRepNotificationContent(rep({
    label: 'Write launch notes',
    mode: 'Intense',
    depth: 'Deep',
    category: 'Work',
  }));

  assert.strictEqual(content.title, 'Write launch notes: 45-min Deep Work rep');
  assert.match(content.body, /45-min Deep Work rep/);
});

test('legacy scheduled reps still get specific notification copy', () => {
  const content = getScheduledRepNotificationContent(rep({ durationMinutes: 25 }));

  assert.strictEqual(content.title, '25-min Moderate rep');
  assert.match(content.body, /25-min Moderate rep/);
});

test('daily reminders use SDK trigger types and preserve other notification families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-existing', 'idle-nudge', 'tempo-other-family']);

  await scheduleDailyReminders(45);

  // Unset training days = every day: 3 nudges x 7 weekdays + the weekly recap.
  // All weekly triggers now — a blanket DAILY trigger also fired on rest days.
  assert.strictEqual(scheduledRequests.length, 22);
  assert.ok(scheduledRequests.every(request => request.trigger.type === 'weekly'));
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(scheduled.has('tempo-rep-existing'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});

test('rep reminder rebuild cancels only Tempo daily and rep families', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'idle-nudge', 'tempo-other-family']);

  await scheduleRepReminders([rep({ id: 'new-rep', daysOfWeek: [1, 3] })], 45);

  // 22 daily-family requests (3 nudges x 7 days + weekly recap) + 2 rep reminders.
  assert.strictEqual(scheduledRequests.length, 24);
  assert.ok(scheduledRequests.every(request => request.trigger.type === 'weekly'));
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(!scheduled.has('tempo-rep-old'));
  assert.ok(scheduled.has('idle-nudge'));
  assert.ok(scheduled.has('tempo-other-family'));
});

test('daily nudges are scheduled only on the selected training days', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();

  // Monday, Wednesday, Friday (0=Sunday..6=Saturday).
  await scheduleDailyReminders(45, [1, 3, 5]);

  const nudges = scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly');
  assert.strictEqual(nudges.length, 9); // 3 nudges x 3 days
  // expo weekdays are 1=Sunday..7=Saturday, so Mon/Wed/Fri are 2/4/6.
  assert.deepStrictEqual([...new Set(nudges.map(r => r.trigger.weekday))].sort(), [2, 4, 6]);
  assert.deepStrictEqual([...new Set(nudges.map(r => r.trigger.hour))].sort((a, b) => a - b), [9, 15, 21]);
  // Rest days get nothing.
  assert.ok(!nudges.some(r => [1, 3, 5, 7].includes(r.trigger.weekday)));
});

test('changing training days cancels the obsolete daily requests and creates the new set', async () => {
  scheduled = new Set();
  await scheduleDailyReminders(45, [1, 3, 5]);
  const afterFirst = [...scheduled];
  assert.ok(afterFirst.some(id => id === 'tempo-daily-morning-3'));

  scheduledRequests.length = 0;
  await scheduleDailyReminders(45, [2]); // switch to Tuesday only

  assert.ok(!scheduled.has('tempo-daily-morning-3'), 'obsolete Wednesday request should be cancelled');
  assert.ok(scheduled.has('tempo-daily-morning-2'), 'new Tuesday request should exist');
  assert.strictEqual(scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly').length, 3);
});

test('empty or unset training days fall back to every day', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45, []);
  const nudges = scheduledRequests.filter(r => r.identifier !== 'tempo-daily-weekly');
  assert.strictEqual(nudges.length, 21);
  assert.strictEqual(new Set(nudges.map(r => r.trigger.weekday)).size, 7);
});

test('timer Log it replaces the old idle nudge once, and clears it instead of scheduling in the past', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;

  let id = await replaceIdleWrapUpNudge(null, 240);
  assert.ok(id);
  assert.strictEqual(scheduled.size, 1);

  const correction = resolveLeaveMirrorCorrection({
    leaveStartMs: 1_700_000_000_000,
    awaySeconds: 120,
    elapsedAtReturn: 1560,
    consumed: false,
  }, 1860, 1500);
  assert.ok(correction);
  id = await replaceIdleWrapUpNudge(id, 1800 - correction.elapsedSeconds);
  assert.strictEqual(scheduled.size, 1, 'the previous request is cancelled before one corrected request is scheduled');
  assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 60);

  id = await replaceIdleWrapUpNudge(id, 30);
  assert.strictEqual(scheduled.size, 1, 'a repeated correction still leaves exactly one request');
  assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 30);

  id = await replaceIdleWrapUpNudge(id, 1800 - 1900);
  assert.strictEqual(id, null, 'a corrected time past the threshold leaves no replacement');
  assert.strictEqual(scheduled.size, 0);
  assert.strictEqual(scheduledRequests.length, 3);
});

test('a failed old-nudge cancellation does not create a duplicate replacement', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const id = await replaceIdleWrapUpNudge(null, 60);
  assert.ok(id);

  cancelShouldFail = true;
  try {
    assert.strictEqual(await replaceIdleWrapUpNudge(id, 30), id);
    assert.strictEqual(scheduled.size, 1);
    assert.strictEqual(scheduledRequests.length, 1);
  } finally {
    cancelShouldFail = false;
  }
});

test('absolute idle-nudge deadlines are rechecked after notification loading', async () => {
  const originalNow = Date.now;
  const start = 1_700_000_000_000;
  scheduledRequests.length = 0;
  scheduled = new Set();
  try {
    Date.now = () => start;
    const pastDeadline = scheduleIdleWrapUpNudgeAt(start + 1_000);
    Date.now = () => start + 2_000;
    assert.strictEqual(await pastDeadline, null, 'loading delay must not create a request for an expired deadline');
    assert.strictEqual(scheduledRequests.length, 0);

    Date.now = () => start;
    const id = await scheduleIdleWrapUpNudgeAt(start + 5_000);
    assert.ok(id);
    assert.strictEqual(scheduledRequests.at(-1).trigger.seconds, 5);
  } finally {
    Date.now = originalNow;
  }
});

test('rebuilding daily nudges leaves scheduled-rep reminders intact', async () => {
  scheduled = new Set();
  await scheduleRepReminders([rep({ id: 'keep-me', daysOfWeek: [1] })], 45, [1, 3]);
  assert.ok(scheduled.has('tempo-rep-keep-me-1'));

  // A daily-only rebuild must not touch the rep family.
  await scheduleDailyReminders(45, [5]);
  assert.ok(scheduled.has('tempo-rep-keep-me-1'), 'scheduled-rep reminder should survive a daily rebuild');
});

test('F-005: the weekly recap fires on Monday, not Sunday', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45);
  const weekly = scheduledRequests.find(r => r.identifier === 'tempo-daily-weekly');
  assert.ok(weekly, 'expected a weekly recap request');
  // expo weekdays are 1=Sunday..7=Saturday, so Monday is 2.
  assert.strictEqual(weekly.trigger.weekday, 2);
});

test('F-111: the weekly recap uses truthful, generic copy instead of promising an unbuilt personalized summary', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  await scheduleDailyReminders(45);
  const weekly = scheduledRequests.find(r => r.identifier === 'tempo-daily-weekly');
  assert.ok(weekly);
  assert.strictEqual(weekly.content.title, 'Weekly check-in');
  assert.doesNotMatch(weekly.content.body, /strongest skill/i);
});

for (const [name, schedule, message] of [
  ['daily', () => scheduleDailyReminders(45, [1]), '[notifications] Failed to schedule daily reminders'],
  ['rep', () => scheduleRepReminders([rep()]), '[notifications] Failed to schedule rep reminders'],
  ['idle', () => scheduleIdleWrapUpNudgeAt(Date.now() + 60_000), '[notifications] Failed to schedule idle wrap-up nudge'],
] as const) {
  test(`${name} scheduling rejection logs only a fixed warning`, async () => {
    const originalSchedule = Notifications.scheduleNotificationAsync;
    const originalWarn = console.warn;
    const warnings: unknown[][] = [];
    let attempts = 0;
    console.warn = (...args: unknown[]) => { warnings.push(args); };
    Notifications.scheduleNotificationAsync = async () => {
      attempts++;
      throw new Error('synthetic-private-scheduling-data');
    };
    try {
      scheduled = new Set();
      assert.strictEqual(await schedule(), name === 'idle' ? null : false);
      assert.strictEqual(attempts, 1);
      assert.deepStrictEqual(warnings, [[message]]);

      Notifications.scheduleNotificationAsync = originalSchedule;
      scheduledRequests.length = 0;
      const result = await schedule();
      assert.ok(scheduledRequests.length > 0);
      if (name === 'idle') assert.ok(result);
      assert.deepStrictEqual(warnings, [[message]]);
    } finally {
      Notifications.scheduleNotificationAsync = originalSchedule;
      console.warn = originalWarn;
    }
  });
}

test('native trial cancellation retains its retry marker when the notification import fails', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalLoad = Module._load;
  const originalWarn = console.warn;
  let pending = true;
  Module._load = function(request: string, parent: unknown, isMain: boolean) {
    if (request === 'expo-notifications') throw new Error('simulated import failure');
    return originalLoad.call(this, request, parent, isMain);
  };
  console.warn = () => {};
  try {
    delete require.cache[path];
    const { cancelTrialReminder } = require('../src/shared/lib/notifications');
    const { retryPendingTrialReminderCancellation } = require('../src/shared/lib/trialReminder');
    assert.strictEqual(await cancelTrialReminder(), false);
    assert.strictEqual(await retryPendingTrialReminderCancellation({
      readPending: async () => pending,
      cancel: cancelTrialReminder,
      record: async (value: boolean) => { pending = value; },
    }), false);
    assert.strictEqual(pending, true);
  } finally {
    require.cache[path] = originalModule;
    Module._load = originalLoad;
    console.warn = originalWarn;
  }
});

test('a transient notification import failure can recover on a later trial cancellation retry', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalLoad = Module._load;
  const originalWarn = console.warn;
  let attempts = 0;
  let pending = true;
  Module._load = function(request: string, parent: unknown, isMain: boolean) {
    if (request === 'expo-notifications' && ++attempts === 1) throw new Error('transient');
    return originalLoad.call(this, request, parent, isMain);
  };
  console.warn = () => {};
  scheduled = new Set(['tempo-trial-reminder']);
  try {
    delete require.cache[path];
    const { cancelTrialReminder } = require('../src/shared/lib/notifications');
    const { retryPendingTrialReminderCancellation } = require('../src/shared/lib/trialReminder');
    const retry = () => retryPendingTrialReminderCancellation({
      readPending: async () => pending,
      cancel: cancelTrialReminder,
      record: async (value: boolean) => { pending = value; },
    });
    assert.strictEqual(await retry(), false);
    assert.strictEqual(pending, true);
    assert.strictEqual(await retry(), true);
    assert.strictEqual(pending, false);
    assert.strictEqual(scheduled.has('tempo-trial-reminder'), false);
    assert.strictEqual(attempts, 2);
  } finally {
    require.cache[path] = originalModule;
    Module._load = originalLoad;
    console.warn = originalWarn;
  }
});

test('a failed foreground handler installation can be retried', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalHandler = Notifications.setNotificationHandler;
  const originalWarn = console.warn;
  let installations = 0;
  Notifications.setNotificationHandler = () => {
    if (++installations === 1) throw new Error('transient handler failure');
  };
  console.warn = () => {};
  try {
    delete require.cache[path];
    const { cancelTrialReminder } = require('../src/shared/lib/notifications');
    assert.strictEqual(await cancelTrialReminder(), false);
    assert.strictEqual(await cancelTrialReminder(), true);
    assert.strictEqual(installations, 2);
  } finally {
    require.cache[path] = originalModule;
    Notifications.setNotificationHandler = originalHandler;
    console.warn = originalWarn;
  }
});

test('concurrent notification loads install the foreground handler only once', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalHandler = Notifications.setNotificationHandler;
  const originalWarn = console.warn;
  let installations = 0;
  Notifications.setNotificationHandler = () => {
    installations++;
    if (installations > 1) throw new Error('duplicate installation');
  };
  console.warn = () => {};
  try {
    delete require.cache[path];
    const { cancelTrialReminder } = require('../src/shared/lib/notifications');
    assert.deepStrictEqual(await Promise.all([cancelTrialReminder(), cancelTrialReminder()]), [true, true]);
    assert.strictEqual(installations, 1);
  } finally {
    require.cache[path] = originalModule;
    Notifications.setNotificationHandler = originalHandler;
    console.warn = originalWarn;
  }
});

test('concurrent mixed notification calls retry after a shared handler failure', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalHandler = Notifications.setNotificationHandler;
  const originalWarn = console.warn;
  let installations = 0;
  Notifications.setNotificationHandler = () => {
    if (++installations === 1) throw new Error('transient handler failure');
  };
  console.warn = () => {};
  scheduled = new Set(['tempo-trial-reminder', 'tempo-daily-old']);
  try {
    delete require.cache[path];
    const fresh = require('../src/shared/lib/notifications');
    assert.deepStrictEqual(await Promise.all([fresh.cancelTrialReminder(), fresh.cancelAllReminders()]), [false, false]);
    assert.strictEqual(installations, 1);
    assert.deepStrictEqual(await Promise.all([fresh.cancelTrialReminder(), fresh.cancelAllReminders()]), [true, true]);
    assert.strictEqual(installations, 2);
    assert.strictEqual(scheduled.size, 0);
  } finally {
    require.cache[path] = originalModule;
    Notifications.setNotificationHandler = originalHandler;
    console.warn = originalWarn;
  }
});

test('trial cancellation succeeds on web without loading notifications', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalLoad = Module._load;
  let imports = 0;
  Module._load = function(request: string, parent: unknown, isMain: boolean) {
    if (request === 'react-native') return { Platform: { OS: 'web' } };
    if (request === 'expo-notifications') { imports++; throw new Error('unexpected import'); }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[path];
    const { cancelTrialReminder } = require('../src/shared/lib/notifications');
    assert.strictEqual(await cancelTrialReminder(), true);
    assert.strictEqual(imports, 0);
  } finally {
    require.cache[path] = originalModule;
    Module._load = originalLoad;
  }
});

test('native trial cancellation reports OS success and failure', async () => {
  const { cancelTrialReminder } = require('../src/shared/lib/notifications');
  scheduled = new Set(['tempo-trial-reminder']);
  cancelShouldFail = true;
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.strictEqual(await cancelTrialReminder(), false);
    assert.ok(scheduled.has('tempo-trial-reminder'));
    cancelShouldFail = false;
    assert.strictEqual(await cancelTrialReminder(), true);
    assert.ok(!scheduled.has('tempo-trial-reminder'));
  } finally {
    cancelShouldFail = false;
    console.warn = originalWarn;
  }
});

test('notification loading failure logs no exception data during cancellation', async () => {
  const path = require.resolve('../src/shared/lib/notifications');
  const originalModule = require.cache[path];
  const originalHandler = Notifications.setNotificationHandler;
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  Notifications.setNotificationHandler = () => { throw new Error('synthetic-private-load-data'); };
  try {
    delete require.cache[path];
    const fresh = require('../src/shared/lib/notifications');
    assert.strictEqual(await fresh.cancelAllReminders(), false);
    assert.deepStrictEqual(warnings, [['[notifications] Failed to load expo-notifications']]);
  } finally {
    require.cache[path] = originalModule;
    Notifications.setNotificationHandler = originalHandler;
    console.warn = originalWarn;
  }
});

test('cancellation failures log fixed messages without exposing exception data', async () => {
  const originalWarn = console.warn;
  const originalList = Notifications.getAllScheduledNotificationsAsync;
  const originalCancel = Notifications.cancelScheduledNotificationAsync;
  const warnings: unknown[][] = [];
  const secret = new Error('synthetic-private-notification-data');
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'unrelated']);
    Notifications.getAllScheduledNotificationsAsync = async () => { throw secret; };
    assert.strictEqual(await reconcileReminders(undefined, undefined), false);
    assert.deepStrictEqual(warnings.splice(0), [['[notifications] Failed to enumerate scheduled notifications']]);

    Notifications.getAllScheduledNotificationsAsync = originalList;
    Notifications.cancelScheduledNotificationAsync = async id => {
      if (id === 'tempo-daily-old') throw secret;
      scheduled.delete(id);
    };
    assert.strictEqual(await reconcileReminders(undefined, undefined), false);
    assert.deepStrictEqual([...scheduled], ['tempo-daily-old', 'unrelated']);
    assert.deepStrictEqual(warnings.splice(0), [['[notifications] Failed to cancel a scheduled notification']]);

    Notifications.cancelScheduledNotificationAsync = async () => { throw secret; };
    assert.strictEqual(await cancelIdleWrapUpNudge('idle-nudge'), false);
    assert.deepStrictEqual(warnings.splice(0), [['[notifications] Failed to cancel idle wrap-up nudge']]);

    Notifications.getAllScheduledNotificationsAsync = async () => [null as any];
    assert.strictEqual(await cancelAllReminders(), false);
    assert.deepStrictEqual(warnings.splice(0), [['[notifications] Failed to cancel reminders']]);

    Notifications.getAllScheduledNotificationsAsync = originalList;
    Notifications.cancelScheduledNotificationAsync = originalCancel;
    assert.strictEqual(await reconcileReminders(undefined, undefined), true);
    assert.deepStrictEqual([...scheduled], ['unrelated']);
    assert.strictEqual(await cancelIdleWrapUpNudge(null), true);
    assert.deepStrictEqual(warnings, []);
  } finally {
    console.warn = originalWarn;
    Notifications.getAllScheduledNotificationsAsync = originalList;
    Notifications.cancelScheduledNotificationAsync = originalCancel;
  }
});

// F-011/F-145: cancelAllReminders must report real success/failure instead of
// always resolving, so callers can tell a genuine OS failure apart from an
// empty schedule.
test('F-145: cancelAllReminders reports true when every matching request is actually cancelled', async () => {
  cancelShouldFail = false;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old', 'idle-nudge']);
  const result = await cancelAllReminders();
  assert.strictEqual(result, true);
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(!scheduled.has('tempo-rep-old'));
  assert.ok(scheduled.has('idle-nudge'), 'a non-Tempo-prefixed request is untouched');
});

test('F-145: cancelAllReminders reports false when the OS rejects a cancellation, and does not silently pretend to have cleared it', async () => {
  cancelShouldFail = true;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old']);
  try {
    const result = await cancelAllReminders();
    assert.strictEqual(result, false);
  } finally {
    cancelShouldFail = false;
  }
});

// F-011: reconcileReminders must not schedule a replacement set of reminders
// until cancellation of the prior set is CONFIRMED successful -- otherwise a
// switched-away or deleted account's reminders could end up interleaved with
// the new account's.
test('F-011: reconcileReminders does not schedule when cancellation fails, and reports failure', async () => {
  cancelShouldFail = true;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old']);
  try {
    const succeeded = await reconcileReminders(
      { notificationsEnabled: true, scheduledReps: [rep({ id: 'new-account-rep' })] },
      45,
    );
    assert.strictEqual(succeeded, false);
    assert.strictEqual(scheduledRequests.length, 0, 'must not schedule the new account\'s reminders while the old ones are still stuck');
  } finally {
    cancelShouldFail = false;
  }
});

for (const scope of ['all', 'daily'] as const) {
  for (const failure of ['enumeration', 'cancellation'] as const) {
    test(`${scope} reconciliation reports a failed second ${failure} and schedules nothing`, async () => {
      const originalList = Notifications.getAllScheduledNotificationsAsync;
      const originalCancel = Notifications.cancelScheduledNotificationAsync;
      let enumerations = 0;
      scheduledRequests.length = 0;
      scheduled = new Set(['tempo-daily-old', 'tempo-rep-preserved', 'idle-nudge', 'tempo-trial-existing']);
      Notifications.getAllScheduledNotificationsAsync = async () => {
        if (++enumerations === 2) {
          if (failure === 'enumeration') throw new Error('synthetic enumeration failure');
          scheduled.add('tempo-daily-late');
        }
        return originalList();
      };
      Notifications.cancelScheduledNotificationAsync = async id => {
        if (id === 'tempo-daily-late') throw new Error('synthetic cancellation failure');
        return originalCancel(id);
      };
      try {
        const result = scope === 'all'
          ? await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true })
          : await require('../src/shared/lib/notifications').reconcileDailyReminders(45);
        assert.strictEqual(result, false);
        assert.strictEqual(enumerations, 2);
        assert.strictEqual(scheduledRequests.length, 0);
        assert.ok(scheduled.has('idle-nudge'));
        assert.ok(scheduled.has('tempo-trial-existing'));
        if (scope === 'daily') assert.ok(scheduled.has('tempo-rep-preserved'));
        if (failure === 'cancellation') assert.ok(scheduled.has('tempo-daily-late'));
      } finally {
        Notifications.getAllScheduledNotificationsAsync = originalList;
        Notifications.cancelScheduledNotificationAsync = originalCancel;
      }
    });
  }
}

for (const scope of ['all', 'daily'] as const) {
  test(`${scope} reconciliation reports failure when scheduling fails`, async () => {
    const originalSchedule = Notifications.scheduleNotificationAsync;
    const originalWarn = console.warn;
    const warnings: unknown[][] = [];
    scheduled = new Set(['tempo-daily-old', 'idle-nudge', 'tempo-trial-existing', 'tempo-rep-preserved']);
    console.warn = (...args: unknown[]) => { warnings.push(args); };
    Notifications.scheduleNotificationAsync = async () => { throw new Error('synthetic scheduling failure'); };
    try {
      const result = scope === 'all'
        ? await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true })
        : await require('../src/shared/lib/notifications').reconcileDailyReminders(45);
      assert.strictEqual(result, false);
      assert.deepStrictEqual(warnings, [[`[notifications] Failed to schedule ${scope === 'all' ? 'rep' : 'daily'} reminders`]]);
      assert.ok(scheduled.has('idle-nudge'));
      assert.ok(scheduled.has('tempo-trial-existing'));
      if (scope === 'daily') assert.ok(scheduled.has('tempo-rep-preserved'));
    } finally {
      Notifications.scheduleNotificationAsync = originalSchedule;
      console.warn = originalWarn;
    }
  });
}

test('partial recurring rebuild keeps the retry marker until a full retry succeeds', async () => {
  let pending = false;
  const original = Notifications.scheduleNotificationAsync;
  const originalWarn = console.warn;
  let attempts = 0;
  const preferences = { notificationsEnabled: true, trainingDays: [1], scheduledReps: [rep()] };
  const ownerIdRef = { current: 'first' };
  const state = { preferences, sessions: [], plannedReps: [] };
  const apply = createReminderReconciliationQueue({
    getCurrent: () => ({ ownerId: ownerIdRef.current, state, ready: true, boundary: false }),
    reconcile: (current: typeof state, ownerId: string) => reconcileReminders(current.preferences, 45, {
      plannedReps: current.plannedReps, sessions: current.sessions,
      isCurrent: () => ownerIdRef.current === ownerId,
      canScheduleReminderSet: () => ownerIdRef.current === 'first',
    }),
    record: async (success: boolean) => { pending = !success; },
  });
  scheduled = new Set(['unrelated']);
  Notifications.scheduleNotificationAsync = async request => {
    if (++attempts === 3) throw new Error('synthetic failure');
    return original(request);
  };
  console.warn = () => {};
  try {
    assert.strictEqual(await apply('first'), false);
    assert.strictEqual(pending, true);
    assert.deepStrictEqual([...scheduled], ['unrelated'], 'failed partial rebuild withdraws newly-issued reminders');
    Notifications.scheduleNotificationAsync = original;
    await retryPendingReminderCancellation({
      stateLoaded: true, ownerId: 'first', getCurrentOwnerId: () => ownerIdRef.current,
      readPending: async () => pending, reconcile: apply,
    });
    assert.strictEqual(pending, false);
    assert.strictEqual(scheduled.size, 6);
    assert.ok(scheduled.has('tempo-rep-rep-1-1'));
    assert.ok(scheduled.has('unrelated'));
  } finally {
    Notifications.scheduleNotificationAsync = original;
    console.warn = originalWarn;
  }
});

for (const scope of ['rep', 'daily'] as const) {
  test(`direct ${scope} scheduling stops when cancellation fails`, async () => {
    scheduledRequests.length = 0;
    scheduled = new Set([scope === 'rep' ? 'tempo-rep-old' : 'tempo-daily-old', 'idle-nudge']);
    cancelShouldFail = true;
    try {
      const result = scope === 'rep' ? await scheduleRepReminders([rep()]) : await scheduleDailyReminders(45);
      assert.strictEqual(result, false);
      assert.strictEqual(scheduledRequests.length, 0);
      assert.ok(scheduled.has(scope === 'rep' ? 'tempo-rep-old' : 'tempo-daily-old'));
      assert.ok(scheduled.has('idle-nudge'));
    } finally {
      cancelShouldFail = false;
    }
  });
}

test('F-011: reconcileReminders schedules the new preferences once cancellation is confirmed successful', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old', 'tempo-rep-old']);
  const succeeded = await reconcileReminders(
    { notificationsEnabled: true, scheduledReps: [rep({ id: 'new-account-rep', daysOfWeek: [3] })] },
    45,
    { plannedReps: [], sessions: [], canScheduleReminderSet: () => true },
  );
  assert.strictEqual(succeeded, true);
  assert.ok(!scheduled.has('tempo-daily-old'), 'the old account\'s reminders are gone');
  assert.ok(scheduled.has('tempo-rep-new-account-rep-3'), 'the new account\'s reminder was scheduled');
});

test('F-011: reconcileReminders skips scheduling (but still confirms cancellation) when the new preferences have notifications off', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old']);
  const succeeded = await reconcileReminders({ notificationsEnabled: false }, undefined);
  assert.strictEqual(succeeded, true);
  assert.strictEqual(scheduledRequests.length, 0);
});

test('a later disable wins over a paused older reminder rebuild', async () => {
  const original = Notifications.scheduleNotificationAsync;
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  let first = true;
  scheduled = new Set(['unrelated']);
  Notifications.scheduleNotificationAsync = async request => {
    if (first) { first = false; started(); await paused; }
    return original(request);
  };
  try {
    const enable = reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
    await entered;
    const disable = reconcileReminders({ notificationsEnabled: false }, undefined);
    await new Promise(resolve => setTimeout(resolve, 0));
    release();
    await Promise.all([enable, disable]);
    assert.deepStrictEqual([...scheduled], ['unrelated']);
  } finally {
    release();
    Notifications.scheduleNotificationAsync = original;
  }
});

test('a later account replacement wins over a paused daily rebuild', async () => {
  const original = Notifications.scheduleNotificationAsync;
  const { reconcileDailyReminders } = require('../src/shared/lib/notifications');
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  let first = true;
  scheduled = new Set(['unrelated']);
  Notifications.scheduleNotificationAsync = async request => {
    if (first) { first = false; started(); await paused; }
    return original(request);
  };
  try {
    const oldDaily = reconcileDailyReminders(45, [1]);
    await entered;
    const newOwner = reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'new-owner' })], trainingDays: [2] }, 25, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
    await new Promise(resolve => setTimeout(resolve, 0));
    release();
    await Promise.all([oldDaily, newOwner]);
    assert.ok(scheduled.has('tempo-rep-new-owner-1'));
    assert.ok(scheduled.has('tempo-daily-morning-2'));
    assert.ok(!scheduled.has('tempo-daily-morning-1'));
    assert.ok(scheduled.has('unrelated'));
  } finally {
    release();
    Notifications.scheduleNotificationAsync = original;
  }
});

// F-011/F-145: a failed account-switch cancellation followed shortly after by
// a completely different caller (first-rep opt-in, or the notification
// primer's Enable button) must not let that second caller schedule anything
// while the prior account's reminders are still confirmed-uncancelled --
// every caller independently re-attempts and re-confirms cancellation through
// the same gate, rather than any of them assuming an earlier attempt's
// success. Only once the OS genuinely allows cancellation to succeed does a
// later attempt schedule.
test('F-011/F-145: an account-switch cancellation failure blocks scheduling for a later, unrelated caller until cancellation genuinely succeeds', async () => {
  const newAccountPrefs = { notificationsEnabled: true, scheduledReps: [rep({ id: 'race-rep', daysOfWeek: [4] })] };

  // Attempt 1: account switch. The OS is still holding the prior account's
  // reminders and refuses to cancel them.
  cancelShouldFail = true;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-prior-account']);
  const accountSwitchSucceeded = await reconcileReminders(newAccountPrefs, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
  assert.strictEqual(accountSwitchSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the new account\'s reminders must not be scheduled yet');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live');

  // Attempt 2: shortly after, an unrelated caller (first-rep opt-in / the
  // notification primer's Enable button) fires against the SAME still-broken
  // OS state. It must independently re-confirm cancellation, not assume
  // attempt 1 already handled it -- so it must also refuse to schedule.
  const firstRepOptInSucceeded = await reconcileReminders(newAccountPrefs, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
  assert.strictEqual(firstRepOptInSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the second, unrelated caller must not schedule either while cancellation is still unconfirmed');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live after the second failed attempt');

  // The OS recovers. The next attempt (whichever caller retries next) finally
  // confirms cancellation and is the first one allowed to schedule.
  cancelShouldFail = false;
  const retrySucceeded = await reconcileReminders(newAccountPrefs, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true });
  assert.strictEqual(retrySucceeded, true);
  assert.ok(!scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is finally gone');
  assert.ok(scheduled.has('tempo-rep-race-rep-4'), 'the new account\'s reminder is now scheduled, only after confirmed cancellation');
});

// TEM-274: planned one-off reminders are rebuilt with the same confirmed-cancellation
// contract as the rep family, and a full reconciliation cancels stale plan requests.
test('TEM-274: full reconciliation rebuilds planned one-off reminders and cancels stale ones', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-plan-stale', 'tempo-rep-keep', 'tempo-daily-old', 'idle-nudge']);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const dayKey = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  const succeeded = await reconcileReminders(
    { notificationsEnabled: true, scheduledReps: [] },
    45,
    {
      plannedReps: [{
        id: 'p1',
        dayKey,
        time: '23:59',
        goal: 'Planned read',
        durationMinutes: 25,
        mode: 'Moderate',
        depth: 'Deep',
        reminderEnabled: true,
        createdAt: 1,
        updatedAt: 1,
      }],
      sessions: [],
      canScheduleReminderSet: () => true,
    },
  );
  assert.strictEqual(succeeded, true);
  assert.ok(!scheduled.has('tempo-plan-stale'), 'a stale planned reminder is cancelled');
  assert.ok(scheduled.has('tempo-plan-p1'), 'the planned one-off reminder is scheduled');
  assert.ok(!scheduled.has('tempo-rep-keep'), 'the rep family is rebuilt from the current scheduled reps (none here)');
  assert.ok(!scheduled.has('tempo-daily-old'));
  assert.ok(scheduled.has('idle-nudge'), 'a non-Tempo-prefixed request is untouched');
  const planRequest = scheduledRequests.find(request => request.identifier === 'tempo-plan-p1');
  assert.strictEqual(planRequest.trigger.type, 'date');
});

test('failed plan scheduling leaves a pending retry and the retry rebuilds the reminder', async () => {
  const future = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const dayKey = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  const plans = { plannedReps: [{ id: 'retry-plan', dayKey, time: '23:59', goal: 'Read', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', reminderEnabled: true, createdAt: 1, updatedAt: 1 }], sessions: [], canScheduleReminderSet: () => true };
  const original = Notifications.scheduleNotificationAsync;
  let pending = false;
  scheduled = new Set();
  Notifications.scheduleNotificationAsync = async request => {
    if (request.identifier === 'tempo-plan-retry-plan') throw new Error('native schedule failure');
    return original(request);
  };
  const state = {};
  const queue = createReminderReconciliationQueue({
    getCurrent: () => ({ ownerId: 'owner', state, ready: true, boundary: false }),
    reconcile: () => reconcileReminders({ notificationsEnabled: true }, undefined, plans),
    record: (success: boolean) => { pending = !success; },
  });
  try {
    assert.strictEqual(await queue('owner'), false);
    assert.strictEqual(pending, true);
    assert.ok(!scheduled.has('tempo-plan-retry-plan'));
    Notifications.scheduleNotificationAsync = original;
    assert.strictEqual(await retryPendingReminderCancellation({ stateLoaded: true, ownerId: 'owner', getCurrentOwnerId: () => 'owner', readPending: async () => pending, reconcile: queue }), true);
    assert.strictEqual(pending, false);
    assert.ok(scheduled.has('tempo-plan-retry-plan'));
  } finally {
    Notifications.scheduleNotificationAsync = original;
  }
});

test('recurring scheduling failure reports failure and a subsequent reconciliation retries', async () => {
  const original = Notifications.scheduleNotificationAsync;
  scheduled = new Set();
  Notifications.scheduleNotificationAsync = async request => {
    if (request.identifier === 'tempo-rep-retry-1') throw new Error('native schedule failure');
    return original(request);
  };
  const prefs = { notificationsEnabled: true, scheduledReps: [rep({ id: 'retry' })] };
  const plans = { plannedReps: [], sessions: [], canScheduleReminderSet: () => true };
  try {
    assert.strictEqual(await reconcileReminders(prefs, undefined, plans), false);
    Notifications.scheduleNotificationAsync = original;
    assert.strictEqual(await reconcileReminders(prefs, undefined, plans), true);
    assert.ok(scheduled.has('tempo-rep-retry-1'));
  } finally { Notifications.scheduleNotificationAsync = original; }
});

test('permission denial is not a scheduling failure or a retry loop', async () => {
  const original = Notifications.getPermissionsAsync;
  scheduled = new Set();
  Notifications.getPermissionsAsync = async () => ({ status: 'denied' });
  try {
    assert.strictEqual(await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true }), true);
    assert.strictEqual(scheduled.size, 0);
  } finally { Notifications.getPermissionsAsync = original; }
});

test('permission API failure during plan scheduling remains retryable', async () => {
  const original = Notifications.getPermissionsAsync;
  let checks = 0;
  Notifications.getPermissionsAsync = async () => {
    if (++checks === 2) throw new Error('permission API failed');
    return { status: 'granted' };
  };
  try {
    assert.strictEqual(await reconcileReminders({ notificationsEnabled: true }, undefined, { plannedReps: [], sessions: [], canScheduleReminderSet: () => true }), false);
  } finally { Notifications.getPermissionsAsync = original; }
});

test('TEM-274: reconciliation does not schedule an old owner after ownership changes during cancellation', async () => {
  let ownerId = 'account-a';
  let releaseCancellation!: () => void;
  let markCancellationStarted!: () => void;
  const cancellationStartedPromise = new Promise<void>(resolve => { markCancellationStarted = resolve; });
  cancellationControl.gate = new Promise<void>(resolve => { releaseCancellation = resolve; });
  cancellationControl.onStarted = markCancellationStarted;
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-daily-old']);

  const reconciliation = reconcileReminders(
    { notificationsEnabled: true, scheduledReps: [rep({ id: 'prior-owner' })] },
    45,
    {
      plannedReps: [],
      sessions: [],
      isCurrent: () => ownerId === 'account-a',
      canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', ownerId, true),
    },
  );
  try {
    await cancellationStartedPromise;
    ownerId = 'account-b';
    releaseCancellation();
    assert.strictEqual(await reconciliation, true);
    assert.strictEqual(scheduledRequests.length, 0, 'stale owner reminders must not be scheduled after cancellation');
  } finally {
    releaseCancellation();
    cancellationControl.gate = null;
    cancellationControl.onStarted = null;
  }
});


test('TEM-274: reconciliation with notifications off cancels planned reminders and schedules none', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-plan-p1']);
  const succeeded = await reconcileReminders({ notificationsEnabled: false }, undefined, { plannedReps: [], sessions: [] });
  assert.strictEqual(succeeded, true);
  assert.strictEqual(scheduled.size, 0);
  assert.strictEqual(scheduledRequests.length, 0);
});

// TEM-274 cross-account defect: one-off plan reminders name the user's own plans, so they follow the same
// verified-owner rule that lets a rep start. A pass superseded while it awaits the OS withdraws what it issued.
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(next => { resolve = next; });
  return { promise, resolve };
}

function tomorrowDayKey(): string {
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
}

function planFor(id: string, goal: string): PlannedRep {
  return {
    id,
    dayKey: tomorrowDayKey(),
    time: '23:59',
    goal,
    durationMinutes: 25,
    mode: 'Moderate',
    depth: 'Deep',
    reminderEnabled: true,
    createdAt: 1,
    updatedAt: 1,
  };
}

function liveIdentifiers(prefix: RegExp): string[] {
  return [...scheduled].filter(id => prefix.test(id));
}

test('TEM-274: a cold cache A with unresolved identity schedules no private reminder family', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const succeeded = await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({
    id: 'a-recurring',
    label: 'A private recurring plan',
    category: 'A private category',
    daysOfWeek: [2],
  })] }, 45, {
    plannedReps: [planFor('a', 'private account A plan')],
    sessions: [],
    isCurrent: () => true,
    canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', null, false),
  });
  assert.strictEqual(succeeded, true);
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
  assert.ok(!scheduledRequests.some(request => `${request.content.title} ${request.content.body}`.includes('private')));
});

test('TEM-274: cache A with verified account B schedules no private reminder family', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const succeeded = await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({
    id: 'a-recurring',
    label: 'A private recurring plan',
    category: 'A private category',
    daysOfWeek: [2],
  })] }, 45, {
    plannedReps: [planFor('a', 'private account A plan')],
    sessions: [],
    isCurrent: () => true,
    canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', 'account-b', true),
  });
  assert.strictEqual(succeeded, true);
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
  assert.ok(!scheduledRequests.some(request => `${request.content.title} ${request.content.body}`.includes('private')));
});

test('TEM-274: confirmed signed-out local-only state still schedules daily, recurring, and one-off reminders', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const succeeded = await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({
    id: 'local-recurring',
    label: 'Local writing rep',
    category: 'Local work',
    daysOfWeek: [3],
  })] }, 45, {
    plannedReps: [planFor('local', 'local plan')],
    sessions: [],
    isCurrent: () => true,
    canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner(null, null, true),
  });
  assert.strictEqual(succeeded, true);
  assert.deepStrictEqual(liveIdentifiers(/^tempo-plan-/), ['tempo-plan-local']);
  assert.ok(scheduled.has('tempo-rep-local-recurring-3'));
  assert.ok(scheduled.has('tempo-daily-morning-0'));
});

test('TEM-274: a verified same-owner cache still schedules all reminder families with its intended copy', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  const succeeded = await reconcileReminders({
    notificationsEnabled: true,
    scheduledReps: [rep({ id: 'a-recurring', label: 'Owner A writing', category: 'Private work', daysOfWeek: [2] })],
  }, 45, {
    plannedReps: [planFor('a', 'Owner A private plan')],
    sessions: [],
    isCurrent: () => true,
    canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', 'account-a', true),
  });
  assert.strictEqual(succeeded, true);
  assert.ok(scheduled.has('tempo-daily-morning-0'));
  assert.ok(scheduled.has('tempo-rep-a-recurring-2'));
  assert.ok(scheduled.has('tempo-plan-a'));
  const recurring = scheduledRequests.find(request => request.identifier === 'tempo-rep-a-recurring-2');
  assert.match(recurring.content.title, /Owner A writing/);
});

test('TEM-274: legacy-unknown signed-out cache fails closed and leaves the separate trial reminder alone', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-trial-reminder']);
  cancelShouldFail = false;
  const succeeded = await reconcileReminders({
    notificationsEnabled: true,
    scheduledReps: [rep({ id: 'unknown-recurring', label: 'Unknown private task', category: 'Unknown private category', daysOfWeek: [2] })],
  }, 45, {
    plannedReps: [planFor('unknown', 'Unknown private plan')],
    sessions: [],
    isCurrent: () => true,
    canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('legacy-unknown', null, true),
  });
  assert.strictEqual(succeeded, true);
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
  assert.ok(scheduled.has('tempo-trial-reminder'), 'the independently-owned trial reminder is not part of this reconciliation');
  assert.ok(!scheduledRequests.some(request => `${request.content.title} ${request.content.body}`.includes('Unknown private')));
});

test('TEM-274: an account switch during the permission await leaves no plan or recurring reminder from the stale pass', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  let owner = 'account-a';
  const gate = deferred<void>();
  permissionControl.gate = gate.promise;
  permissionControl.onStarted = () => {
    owner = 'account-b';
    gate.resolve();
  };
  try {
    await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'a-rep', daysOfWeek: [2] })] }, 45, {
      plannedReps: [planFor('a', 'private account A plan')],
      sessions: [],
      isCurrent: () => owner === 'account-a',
      canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', owner, true),
    });
  } finally {
    permissionControl.gate = null;
    permissionControl.onStarted = null;
  }
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
});

test('TEM-274: an account switch during a schedule await withdraws everything the stale pass has scheduled', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  let owner = 'account-a';
  const gate = deferred<void>();
  scheduleControl.gate = gate.promise;
  scheduleControl.onStarted = () => {
    owner = 'account-b';
    gate.resolve();
  };
  try {
    await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'a-rep', daysOfWeek: [2] })] }, 45, {
      plannedReps: [planFor('a', 'private account A plan')],
      sessions: [],
      isCurrent: () => owner === 'account-a',
      canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', owner, true),
    });
  } finally {
    scheduleControl.gate = null;
    scheduleControl.onStarted = null;
  }
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
});

test('TEM-274: a refused withdrawal after a switch makes the reconciliation report failure', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  pendingCancelStore.clear();
  let owner = 'account-a';
  const gate = deferred<void>();
  scheduleControl.gate = gate.promise;
  scheduleControl.onStarted = () => {
    owner = 'account-b';
    cancelShouldFail = true;
    gate.resolve();
  };
  let succeeded = true;
  try {
    succeeded = await withPendingCancelStorage(() => reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'a-rep', daysOfWeek: [2] })] }, 45, {
      plannedReps: [planFor('a', 'private account A plan')],
      sessions: [],
      isCurrent: () => owner === 'account-a',
      canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', owner, true),
    }));
  } finally {
    scheduleControl.gate = null;
    scheduleControl.onStarted = null;
    cancelShouldFail = false;
  }
  assert.strictEqual(succeeded, false, 'a stale reminder the OS kept must not be reported as cleared');
  assert.ok(liveIdentifiers(/^tempo-(plan|rep|daily)-/).length > 0, 'the kept request stays visible, so a retry is recorded');
  assert.deepStrictEqual([...pendingCancelStore.keys()], ['tempo_pending_recurring_cancel:tempo-daily-morning-0'],
    'failed native cancellation persists its identifier for a later retry');
});

test('TEM-274: an A-B-A auth race invalidates the first generation and reconciles only the latest one', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  cancelShouldFail = false;
  let cacheOwner = 'account-a';
  let authenticatedOwner = 'account-a';
  let generation = 1;
  let switched = false;
  const state = {
    preferences: {
      notificationsEnabled: true,
      scheduledReps: [rep({ id: 'a-recurring', label: 'A private recurring task', daysOfWeek: [2] })],
    },
    plannedReps: [planFor('a', 'A private one-off plan')],
    sessions: [],
  };
  const recorded: boolean[] = [];
  const queue = createReminderReconciliationQueue({
    getCurrent: () => ({ ownerId: cacheOwner, state, identity: generation, ready: true, boundary: false }),
    reconcile: (currentState: typeof state, expectedOwnerId: string) => {
      const passGeneration = generation;
      return reconcileReminders(currentState.preferences, 45, {
        plannedReps: currentState.plannedReps,
        sessions: currentState.sessions,
        isCurrent: () => cacheOwner === expectedOwnerId && generation === passGeneration,
        canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner(cacheOwner, authenticatedOwner, true),
      });
    },
    record: async (cancelled: boolean) => { recorded.push(cancelled); },
  });
  const gate = deferred<void>();
  scheduleControl.gate = gate.promise;
  scheduleControl.onStarted = () => {
    if (switched) return;
    switched = true;
    authenticatedOwner = 'account-b';
    generation += 1;
    authenticatedOwner = 'account-a';
    generation += 1;
    gate.resolve();
  };
  try {
    assert.strictEqual(await withPendingCancelStorage(() => queue('account-a')), true);
  } finally {
    scheduleControl.gate = null;
    scheduleControl.onStarted = null;
  }
  assert.strictEqual(switched, true);
  assert.strictEqual(pendingCancelStore.size, 0, 'the superseded native cancellation is confirmed and removed from durable retries');
  assert.strictEqual(scheduledRequests.filter(request => request.identifier === 'tempo-daily-morning-0').length, 2,
    'the request started under the superseded generation is withdrawn before the latest pass schedules its replacement');
  assert.ok(scheduled.has('tempo-daily-morning-0'));
  assert.ok(scheduled.has('tempo-rep-a-recurring-2'));
  assert.ok(scheduled.has('tempo-plan-a'));
  assert.deepStrictEqual(recorded, [true]);
});

test('TEM-274: a late cancellation failure stays retryable and never reschedules cache A for identity B', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set([
    'tempo-daily-a-old',
    'tempo-rep-a-old',
    'tempo-plan-a-old',
    'tempo-trial-reminder',
  ]);
  cancelShouldFail = false;
  let cacheOwner = 'account-a';
  let authenticatedOwner = 'account-a';
  let generation = 4;
  let identityChanged = false;
  let cancellationPending = false;
  const state = {
    preferences: {
      notificationsEnabled: true,
      scheduledReps: [rep({ id: 'a-recurring', label: 'A private recurring task', daysOfWeek: [2] })],
    },
    plannedReps: [planFor('a', 'A private one-off plan')],
    sessions: [],
  };
  const recorded: boolean[] = [];
  const queue = createReminderReconciliationQueue({
    getCurrent: () => ({ ownerId: cacheOwner, state, identity: generation, ready: true, boundary: false }),
    reconcile: (currentState: typeof state, expectedOwnerId: string) => {
      const passGeneration = generation;
      return reconcileReminders(currentState.preferences, 45, {
        plannedReps: currentState.plannedReps,
        sessions: currentState.sessions,
        isCurrent: () => cacheOwner === expectedOwnerId && generation === passGeneration,
        canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner(cacheOwner, authenticatedOwner, true),
      });
    },
    record: async (cancelled: boolean) => {
      cancellationPending = !cancelled;
      recorded.push(cancelled);
    },
  });
  const gate = deferred<void>();
  cancellationControl.gate = gate.promise;
  cancellationControl.failAfterGate = true;
  cancellationControl.onStarted = () => {
    if (identityChanged) return;
    identityChanged = true;
    authenticatedOwner = 'account-b';
    generation += 1;
    gate.resolve();
  };
  try {
    assert.strictEqual(await queue('account-a'), false);
  } finally {
    cancellationControl.gate = null;
    cancellationControl.onStarted = null;
    cancellationControl.failAfterGate = false;
  }
  assert.strictEqual(identityChanged, true);
  assert.strictEqual(cancellationPending, true, 'the failed late cleanup leaves the durable retry pending');
  assert.deepStrictEqual(recorded, [false]);
  assert.deepStrictEqual(scheduledRequests, [], 'unverified cache A was never rebuilt after auth switched to B');
  assert.ok(scheduled.has('tempo-daily-a-old'));

  const retried = await retryPendingReminderCancellation({
    stateLoaded: true,
    ownerId: 'account-a',
    getCurrentOwnerId: () => cacheOwner,
    readPending: async () => cancellationPending,
    reconcile: (expectedOwnerId: string | undefined) => queue(expectedOwnerId),
  });
  assert.strictEqual(retried, true);
  assert.strictEqual(cancellationPending, false);
  assert.deepStrictEqual(liveIdentifiers(/^tempo-(plan|rep|daily)-/), []);
  assert.ok(scheduled.has('tempo-trial-reminder'));
  assert.deepStrictEqual(scheduledRequests, [], 'the retry removes stale requests but does not schedule A for B');
  assert.deepStrictEqual(recorded, [false, true]);
});

import { ScheduledRep } from '../src/shared/types';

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
const Notifications = {
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    TIME_INTERVAL: 'timeInterval',
  },
  setNotificationHandler: () => {},
  getPermissionsAsync: async () => ({ status: 'granted' }),
  getAllScheduledNotificationsAsync: async () => [...scheduled].map(identifier => ({ identifier })),
  cancelScheduledNotificationAsync: async (identifier: string) => {
    if (cancelShouldFail) throw new Error('simulated OS cancellation failure');
    scheduled.delete(identifier);
  },
  cancelAllScheduledNotificationsAsync: async () => { scheduled.clear(); },
  scheduleNotificationAsync: async (request: any) => {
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

const {
  cancelAllReminders,
  cancelIdleWrapUpNudge,
  createIdleWrapUpNudgeId,
  replaceIdleWrapUpNudge,
  scheduleIdleWrapUpNudge,
  scheduleIdleWrapUpNudgeAt,
  getScheduledRepNotificationContent,
  reconcileReminders,
  bumpReminderGeneration,
  scheduleDailyReminders,
  scheduleRepReminders,
} = require('../src/shared/lib/notifications');
const { resolveLeaveMirrorCorrection } = require('../src/shared/lib/sessionHelpers');
const { retryPendingReminderCancellation } = require('../src/shared/lib/reminderRetry');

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
      reconcileReminders, recordReminderCancellationOutcome: async () => {}, hasPremiumEntitlement: true,
      getStaminaTracking: () => ({}), capStaminaForPlan: () => ({ currentDurationTarget: 45 }), isPremiumUser: () => true,
    });
    const handler = callback('handleUpdatePreferences', {
      bumpReminderGeneration,
      userState: userStateRef.current, userStateRef, ownerIdRef, authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef, notificationPreferenceGenerationRef, isAccountBoundaryInProgress: () => false,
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
      reconcileReminders, recordReminderCancellationOutcome: async () => {}, hasPremiumEntitlement: true,
      getStaminaTracking: () => ({}), capStaminaForPlan: () => ({ currentDurationTarget: 45 }), isPremiumUser: () => true,
    });
    const handler = callback('handleUpdatePreferences', {
      bumpReminderGeneration,
      userState: userStateRef.current, userStateRef, ownerIdRef, authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef, notificationPreferenceGenerationRef, isAccountBoundaryInProgress: () => false,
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
    try {
      const pending = reconcileReminders(current.preferences, 45, () => current);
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
    try {
      const reconciliation = reconcileReminders(current.preferences, 45, () => current);
      await started;
      if (change === 'disabled') current = { preferences: { notificationsEnabled: false }, trainedRange: 45 };
      if (change === 'owner') current = null;
      release();
      const result = await reconciliation;
      assert.strictEqual(result, change === 'owner' ? null : true, change);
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
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const blocker = reconcileReminders(undefined, undefined);
    await started;
    let current: any = { preferences: { notificationsEnabled: true }, sessions: [] };
    let queued!: () => void;
    const enqueued = new Promise<void>(resolve => { queued = resolve; });
    let marker = true;
    const retry = retryPendingReminderCancellation({
      stateLoaded: true, ...current, readPending: async () => true,
      getCurrent: () => current,
      reconcile: (prefs: any, _sessions: any, getCurrent: any) => {
        const result = reconcileReminders(prefs, 45, getCurrent && (() => {
          const latest = getCurrent();
          return latest && { preferences: latest.preferences, trainedRange: 45 };
        })).then((cancelled: boolean | null) => { if (cancelled !== null) marker = !cancelled; });
        queued();
        return result;
      },
    });
    await enqueued;
    if (change === 'disabled') current = { preferences: { notificationsEnabled: false }, sessions: [] };
    if (change === 'owner') current = null;
    release();
    await Promise.all([blocker, retry]);
    assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
    assert.strictEqual(marker, change === 'owner', change);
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
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) {
        expression = name === 'reconcileNotifications' ? node.initializer : node.initializer.arguments[0];
      }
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
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    Notifications.getAllScheduledNotificationsAsync = async () => {
      Notifications.getAllScheduledNotificationsAsync = original;
      entered();
      await new Promise<void>(resolve => { release = resolve; });
      return original();
    };
    const blocker = reconcileReminders(undefined, undefined);
    await started;
    const userStateRef = { current: { preferences: { notificationsEnabled: true }, sessions: [] } };
    const ownerIdRef = { current: 'first' };
    const authIdentityResolvedRef = { current: true };
    const authenticatedOwnerIdRef = { current: 'first' };
    const authSessionVersionRef = { current: 1 };
    const revenueCatAccountGenerationRef = { current: 1 };
    const persistenceBarrierRef = { current: { hasLoadSucceeded: () => true } };
    let markerWrites = 0;
    let queued: Promise<unknown> | undefined;
    const apply = callback('applyReminderReconciliation', {
      reconcileReminders, recordReminderCancellationOutcome: async () => { markerWrites++; },
      hasPremiumEntitlement: true, getStaminaTracking: () => ({}),
      capStaminaForPlan: () => ({ currentDurationTarget: 45 }), isPremiumUser: () => true,
    });
    const foreground = callback('reconcileNotifications', {
      // Fixture stub: the cancellation sweep is outside this queue test.
      sweepPendingRecurringReminderCancels: async () => {},
      Platform: { OS: 'ios' }, userStateRef, ownerIdRef, authIdentityResolvedRef,
      reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
      canScheduleRemindersForCurrentOwner: require('../src/shared/lib/activeRepPersistence').canScheduleRemindersForCurrentOwner,
      authenticatedOwnerIdRef, authSessionVersionRef, revenueCatAccountGenerationRef, persistenceBarrierRef,
      isAccountBoundaryInProgress: () => false, loading: false, hasPremiumEntitlement: true,
      checkNotificationPermissionGranted: async () => true, setNotificationsPermissionBlocked: () => {},
      isNotificationDeliveryBlocked: () => false,
      applyReminderReconciliation: (...args: unknown[]) => { queued = apply(...args); return queued; },
      retryPendingTrialReminderCancellation: async () => {}, getPendingTrialReminderCancellation: () => {},
      cancelTrialReminder: () => {}, setPendingTrialReminderCancellation: () => {},
      refreshRevenueCatEntitlement: async () => {}, console,
    });
    await foreground();
    assert.ok(queued, 'Premium reconciliation was queued');
    if (change === 'disabled') userStateRef.current = { preferences: { notificationsEnabled: false }, sessions: [] };
    if (change === 'owner') ownerIdRef.current = 'second';
    release();
    await Promise.all([blocker, queued]);
    assert.strictEqual(scheduledRequests.length, change === 'unchanged' ? 22 : 0, change);
    assert.strictEqual(markerWrites, change === 'owner' ? 0 : 1, change);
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

test('TEM-328: a pre-reserved idle nudge keeps the same identifier at the OS', async () => {
  scheduledRequests.length = 0;
  scheduled = new Set();
  const id = createIdleWrapUpNudgeId();
  assert.match(id, /^tempo-idle-nudge-/);
  assert.notStrictEqual(createIdleWrapUpNudgeId(), id, 'every attempt gets its own identity');
  assert.strictEqual(await scheduleIdleWrapUpNudge(90, id), id);
  assert.strictEqual(scheduledRequests.at(-1).identifier, id);
  assert.ok(scheduled.has(id));
  assert.strictEqual(await cancelIdleWrapUpNudge(id), true);
  assert.ok(!scheduled.has(id));
});

test('TEM-328: a resolved cancellation that did not remove the request is not reported as cleanup', async () => {
  scheduled = new Set(['stuck-nudge']);
  const originalCancel = Notifications.cancelScheduledNotificationAsync;
  const originalList = Notifications.getAllScheduledNotificationsAsync;
  try {
    // iOS resolves cancelScheduledNotificationAsync after dispatch -- the
    // request can still be in the platform's list when the promise settles.
    Notifications.cancelScheduledNotificationAsync = async () => {};
    assert.strictEqual(await cancelIdleWrapUpNudge('stuck-nudge'), false);

    Notifications.getAllScheduledNotificationsAsync = async () => { throw new Error('enumeration failed'); };
    assert.strictEqual(await cancelIdleWrapUpNudge('stuck-nudge'), false, 'unconfirmed removal must not be claimed');

    delete (Notifications as any).getAllScheduledNotificationsAsync;
    assert.strictEqual(await cancelIdleWrapUpNudge('stuck-nudge'), false, 'an unsupported list is not evidence of removal');
  } finally {
    Notifications.cancelScheduledNotificationAsync = originalCancel;
    Notifications.getAllScheduledNotificationsAsync = originalList;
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
          ? await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45)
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
        ? await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45)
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
  const fs = require('fs');
  const path = require('path');
  const ts = require('typescript');
  const source = ts.createSourceFile('AppRoot.tsx', fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression: any;
  function visit(node: any) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'applyReminderReconciliation') expression = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(expression);
  const code = ts.transpileModule(`return (${expression.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  let pending = false;
  const apply = Function('reconcileReminders', 'recordReminderCancellationOutcome', 'hasPremiumEntitlement', 'getStaminaTracking', 'capStaminaForPlan', 'isPremiumUser', code)(
    reconcileReminders, async (success: boolean) => { pending = !success; }, true,
    () => ({}), () => ({ currentDurationTarget: 45 }), () => true,
  );
  const original = Notifications.scheduleNotificationAsync;
  const originalWarn = console.warn;
  let attempts = 0;
  const preferences = { notificationsEnabled: true, trainingDays: [1], scheduledReps: [rep()] };
  scheduled = new Set(['unrelated']);
  Notifications.scheduleNotificationAsync = async request => {
    if (++attempts === 3) throw new Error('synthetic failure');
    return original(request);
  };
  console.warn = () => {};
  try {
    assert.strictEqual(await apply(preferences, []), false);
    assert.strictEqual(pending, true);
    assert.strictEqual(scheduled.size, 3);
    Notifications.scheduleNotificationAsync = original;
    await retryPendingReminderCancellation({
      stateLoaded: true, preferences, sessions: [], readPending: async () => pending, reconcile: apply,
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
    const enable = reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep()] }, 45);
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
    const newOwner = reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'new-owner' })], trainingDays: [2] }, 25);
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
  const accountSwitchSucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(accountSwitchSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the new account\'s reminders must not be scheduled yet');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live');

  // Attempt 2: shortly after, an unrelated caller (first-rep opt-in / the
  // notification primer's Enable button) fires against the SAME still-broken
  // OS state. It must independently re-confirm cancellation, not assume
  // attempt 1 already handled it -- so it must also refuse to schedule.
  const firstRepOptInSucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(firstRepOptInSucceeded, false);
  assert.strictEqual(scheduledRequests.length, 0, 'the second, unrelated caller must not schedule either while cancellation is still unconfirmed');
  assert.ok(scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is still live after the second failed attempt');

  // The OS recovers. The next attempt (whichever caller retries next) finally
  // confirms cancellation and is the first one allowed to schedule.
  cancelShouldFail = false;
  const retrySucceeded = await reconcileReminders(newAccountPrefs, 45);
  assert.strictEqual(retrySucceeded, true);
  assert.ok(!scheduled.has('tempo-daily-prior-account'), 'the prior account\'s reminder is finally gone');
  assert.ok(scheduled.has('tempo-rep-race-rep-4'), 'the new account\'s reminder is now scheduled, only after confirmed cancellation');
});

// TEM-274: the full rebuild owns the one-off plan family too. These are the
// integration points the plan-family unit tests cannot prove: the choke point
// cancels stale plan requests, schedules current plans, and honours an owner
// getter that invalidates the pass.
const planRep = (overrides: Record<string, unknown> = {}) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  return {
    id: 'plan-1', dayKey, time: '09:30', goal: 'Write', durationMinutes: 25,
    mode: 'Moderate', depth: 'Deep', reminderEnabled: true, createdAt: 1, updatedAt: 1,
    ...overrides,
  } as any;
};

test('TEM-274: full reconciliation replaces the planned one-off reminder family', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-plan-stale']);
  const plan = planRep();
  const succeeded = await reconcileReminders(
    { notificationsEnabled: true },
    undefined,
    { plannedReps: [plan], sessions: [] },
  );
  assert.strictEqual(succeeded, true);
  assert.ok(!scheduled.has('tempo-plan-stale'), 'the stale plan reminder is cancelled');
  assert.ok(scheduled.has('tempo-plan-plan-1'), 'the current plan reminder is scheduled');
  const request = scheduledRequests.find(item => item.identifier === 'tempo-plan-plan-1');
  assert.strictEqual(request.content.title, 'Write: 25-min Moderate rep');
});

test('TEM-274: notifications off cancels planned reminders and schedules none', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-plan-old']);
  const succeeded = await reconcileReminders({ notificationsEnabled: false }, undefined, {
    plannedReps: [planRep()],
    sessions: [],
  });
  assert.strictEqual(succeeded, true);
  assert.ok(!scheduled.has('tempo-plan-old'));
  assert.strictEqual(scheduledRequests.length, 0);
});

test('TEM-274: an owner getter that invalidates the pass schedules no plan reminder', async () => {
  cancelShouldFail = false;
  scheduledRequests.length = 0;
  scheduled = new Set(['tempo-plan-old']);
  const result = await reconcileReminders(
    { notificationsEnabled: true },
    undefined,
    { plannedReps: [planRep()], sessions: [] },
    () => null,
  );
  assert.strictEqual(result, null);
  assert.ok(scheduled.has('tempo-plan-old'), 'an invalidated pass must not cancel or schedule');
  assert.strictEqual(scheduledRequests.length, 0);
});

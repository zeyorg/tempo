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

const {
  cancelAllReminders,
  replaceIdleWrapUpNudge,
  scheduleIdleWrapUpNudgeAt,
  getScheduledRepNotificationContent,
  reconcileReminders,
  scheduleDailyReminders,
  scheduleRepReminders,
} = require('../src/shared/lib/notifications');
const { resolveLeaveMirrorCorrection } = require('../src/shared/lib/sessionHelpers');
const { createReminderReconciliationQueue, retryPendingReminderCancellation } = require('../src/shared/lib/reminderRetry');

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
    succeeded = await reconcileReminders({ notificationsEnabled: true, scheduledReps: [rep({ id: 'a-rep', daysOfWeek: [2] })] }, 45, {
      plannedReps: [planFor('a', 'private account A plan')],
      sessions: [],
      isCurrent: () => owner === 'account-a',
      canScheduleReminderSet: () => canScheduleRemindersForCurrentOwner('account-a', owner, true),
    });
  } finally {
    scheduleControl.gate = null;
    scheduleControl.onStarted = null;
    cancelShouldFail = false;
  }
  assert.strictEqual(succeeded, false, 'a stale reminder the OS kept must not be reported as cleared');
  assert.ok(liveIdentifiers(/^tempo-(plan|rep|daily)-/).length > 0, 'the kept request stays visible, so a retry is recorded');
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
    assert.strictEqual(await queue('account-a'), true);
  } finally {
    scheduleControl.gate = null;
    scheduleControl.onStarted = null;
  }
  assert.strictEqual(switched, true);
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

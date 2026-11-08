import assert = require('assert');

declare const test: (name: string, fn: () => Promise<void>) => void;

const TRIAL_START = new Date('2099-01-01');
const TRIAL_TERMS = { localizedPrice: '$3', endsAt: new Date('2099-01-08') };

async function withScheduler(run: (api: any, fake: any) => Promise<void>) {
  const Module = require('module');
  const load = Module._load;
  const path = require.resolve('../src/shared/lib/notifications');
  const saved = require.cache[path];
  const originalTimeout = global.setTimeout;
  const timers: Array<() => void> = [];
  const scheduled = new Set<string>(['unrelated']);
  const calls: string[] = [];
  const cancelled: string[] = [];
  const data = new Map<string, string>();
  const store = {
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); },
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
  let failCancel = false;
  let silentCancel = false;
  let release!: () => void;
  let entered!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  let pause = false;
  const fake = {
    scheduled, calls, cancelled, store, data, started, release,
    setFailCancel: (value: boolean) => { failCancel = value; },
    setSilentCancel: (value: boolean) => { silentCancel = value; },
    setPause: () => { pause = true; },
    advanceTimers: () => { while (timers.length) timers.shift()!(); },
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
    setNotificationHandler: () => {},
    getPermissionsAsync: async () => ({ status: 'granted' }),
    getAllScheduledNotificationsAsync: async () => [...scheduled].map(identifier => ({ identifier })),
    cancelScheduledNotificationAsync: async (id: string) => {
      cancelled.push(id);
      if (failCancel) throw new Error('cancel failed');
      // A resolved native call does not prove removal; exercise the platform
      // evidence path where the request is still present afterwards.
      if (silentCancel) return;
      scheduled.delete(id);
    },
    scheduleNotificationAsync: async (request: any) => {
      calls.push(request.identifier);
      if (pause) { pause = false; entered(); await paused; }
      scheduled.add(request.identifier);
      return request.identifier;
    },
  };
  global.setTimeout = ((callback: () => void) => { timers.push(callback); return 1; }) as typeof setTimeout;
  Module._load = function (request: string, parent: unknown, isMain: boolean) {
    if (request === 'expo-notifications') return fake;
    if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: store };
    return load.call(this, request, parent, isMain);
  };
  delete require.cache[path];
  try {
    const notifications = require(path);
    // The app supplies verified owner proof; recreate that account context in
    // this fixture so generation fencing runs through the real scheduler.
    const verifiedApi = {
      ...notifications,
      reconcileReminders(preferences: any, trainedRange: any, plans: any = {}) {
        return notifications.reconcileReminders(preferences, trainedRange, {
          plannedReps: [], sessions: [], ...plans, canScheduleReminderSet: () => true,
        });
      },
    };
    await run(verifiedApi, fake);
  } finally {
    release();
    global.setTimeout = originalTimeout;
    Module._load = load;
    delete require.cache[path];
    if (saved) require.cache[path] = saved;
  }
}

test('older paused reconciliation makes no further scheduling calls after disable', async () => {
  await withScheduler(async (api, fake) => {
    fake.setPause();
    const older = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    const disable = api.reconcileReminders({ notificationsEnabled: false }, undefined);
    const countAtDisable = fake.calls.length;
    setTimeout(() => fake.release(), 0);
    fake.advanceTimers();
    await Promise.all([older, disable]);
    assert.strictEqual(fake.calls.length, countAtDisable, 'stale reconciliation scheduled after disable');
    assert.deepStrictEqual([...fake.scheduled], ['unrelated']);
  });
});

test('stale in-flight completion is cancelled immediately', async () => {
  await withScheduler(async (api, fake) => {
    fake.setPause();
    const older = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    api.bumpReminderGeneration?.();
    fake.release();
    await older;
    assert.ok(fake.cancelled.includes(fake.calls[0]), 'completed stale ID must be cancelled');
    assert.ok(!fake.scheduled.has(fake.calls[0]));
  });
});

test('failed stale cancel remains until a successful recurring sweep', async () => {
  await withScheduler(async (api, fake) => {
    fake.setPause();
    const older = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    api.bumpReminderGeneration();
    fake.setFailCancel(true);
    fake.release();
    await older;
    assert.ok([...fake.data.keys()].some((key: string) => key.includes(fake.calls[0])), 'failed cancellation must be recorded');
    fake.setFailCancel(false);
    await api.sweepPendingRecurringReminderCancels();
    assert.strictEqual(fake.data.size, 0);
    assert.ok(!fake.scheduled.has(fake.calls[0]));
  });
});

test('a cancellation that resolves without removing the request stays unconfirmed and queued', async () => {
  await withScheduler(async (api, fake) => {
    fake.scheduled.add('tempo-daily-old');
    fake.setSilentCancel(true);
    assert.strictEqual(await api.cancelAllReminders(), false, 'a resolved call is not proof of removal');
    assert.ok([...fake.data.keys()].some((key: string) => key.includes('tempo-daily-old')), 'unconfirmed removal must keep retry intent');
    fake.setSilentCancel(false);
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), true);
    assert.strictEqual(fake.data.size, 0);
    assert.ok(!fake.scheduled.has('tempo-daily-old'));
  });
});

test('a family cancellation rejection records every stuck request and the sweep clears them', async () => {
  await withScheduler(async (api, fake) => {
    fake.scheduled.add('tempo-daily-old');
    fake.scheduled.add('tempo-rep-old');
    fake.setFailCancel(true);
    assert.strictEqual(await api.cancelAllReminders(), false);
    assert.strictEqual(fake.data.size, 2, 'each stuck request keeps its own durable retry record');
    fake.setFailCancel(false);
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), true);
    assert.strictEqual(fake.data.size, 0);
    assert.ok(!fake.scheduled.has('tempo-daily-old'));
    assert.ok(!fake.scheduled.has('tempo-rep-old'));
  });
});

test('a failed confirmation enumeration is never reported as cleanup', async () => {
  await withScheduler(async (api, fake) => {
    fake.scheduled.add('tempo-daily-old');
    const originalList = fake.getAllScheduledNotificationsAsync;
    let enumerations = 0;
    fake.getAllScheduledNotificationsAsync = async () => {
      if (++enumerations === 2) throw new Error('synthetic enumeration failure');
      return originalList();
    };
    assert.strictEqual(await api.cancelAllReminders(), false, 'no platform list means no proof of removal');
    assert.ok([...fake.data.keys()].some((key: string) => key.includes('tempo-daily-old')));
    fake.getAllScheduledNotificationsAsync = originalList;
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), true);
    assert.strictEqual(fake.data.size, 0);
    assert.ok(!fake.scheduled.has('tempo-daily-old'));
  });
});

test('a failed retry-intent write keeps the in-memory fence until a sweep can recover it', async () => {
  await withScheduler(async (api, fake) => {
    fake.scheduled.add('tempo-daily-old');
    const originalSet = fake.store.setItem;
    fake.store.setItem = async () => { throw new Error('storage failure'); };
    fake.setFailCancel(true);
    assert.strictEqual(await api.cancelAllReminders(), false);
    assert.strictEqual(fake.data.size, 0, 'the durable record could not be written');
    // Remove the id from the platform list so the family gate succeeds; only
    // the in-memory fence can keep scheduling blocked now.
    fake.scheduled.delete('tempo-daily-old');
    assert.strictEqual(await api.scheduleDailyReminders(45), false, 'the in-memory fence must keep blocking scheduling');
    // Restore storage while the OS still refuses cancellation: the sweep must
    // re-record the stuck id and keep the fence up.
    fake.store.setItem = originalSet;
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), false);
    assert.ok([...fake.data.keys()].some((key: string) => key.includes('tempo-daily-old')), 'the sweep re-recorded the id');
    fake.setFailCancel(false);
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), true);
    assert.strictEqual(fake.data.size, 0);
    assert.strictEqual(await api.scheduleDailyReminders(45), true);
  });
});

test('a late schedule whose cancellation resolves without removal is queued and swept', async () => {
  await withScheduler(async (api, fake) => {
    fake.setPause();
    const older = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    api.bumpReminderGeneration();
    fake.setSilentCancel(true);
    fake.release();
    await older;
    assert.ok([...fake.data.keys()].some((key: string) => key.includes(fake.calls[0])), 'unconfirmed stale removal must be recorded');
    fake.setSilentCancel(false);
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), true);
    assert.strictEqual(fake.data.size, 0);
    assert.ok(!fake.scheduled.has(fake.calls[0]));
  });
});

test('an unrelated settings edit does not discard a trial reminder waiting for permission', async () => {
  await withScheduler(async (api, fake) => {
    let releasePermission!: () => void;
    let permissionStarted!: () => void;
    const permission = new Promise<void>(resolve => { releasePermission = resolve; });
    const started = new Promise<void>(resolve => { permissionStarted = resolve; });
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    let permissionChecks = 0;
    fake.getPermissionsAsync = async () => {
      if (++permissionChecks === 1) { permissionStarted(); await permission; }
      return { status: 'granted' };
    };
    const trial = api.scheduleTrialReminder(TRIAL_START, TRIAL_TERMS);
    await started;
    await api.reconcileReminders({ notificationsEnabled: true, trainingDays: [1, 3, 5] }, 45);
    releasePermission();
    assert.strictEqual(await trial, true);
    assert.ok(fake.scheduled.has('tempo-trial-reminder'));
  });
});

test('idle cancel records still expire after 24 hours', async () => {
  const ledger = require('../src/shared/lib/pendingNativeCancels');
  const data = new Map<string, string>();
  const store = {
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); },
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
  await ledger.recordPendingNudgeCancel(store, 'idle', 1000);
  await ledger.sweepPendingNudgeCancels(store, async () => false, 1000 + 86_400_000);
  assert.strictEqual(data.size, 1);
  await ledger.sweepPendingNudgeCancels(store, async () => false, 1000 + 86_400_001);
  assert.strictEqual(data.size, 0);
});

test('recurring sweep cannot erase a newly enabled replacement with the same ID', async () => {
  await withScheduler(async (api, fake) => {
    fake.setPause();
    const old = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    api.bumpReminderGeneration();
    fake.setFailCancel(true);
    fake.release();
    await old;
    fake.setFailCancel(false);
    await api.reconcileReminders({ notificationsEnabled: true }, 45);
    assert.ok(fake.scheduled.has(fake.calls[0]));
    await api.sweepPendingRecurringReminderCancels();
    assert.ok(fake.scheduled.has(fake.calls[0]), 'sweep must not cancel a replacement reminder');
  });
});

test('serial enable then disable schedules and removes reminders', async () => {
  await withScheduler(async (api, fake) => {
    assert.strictEqual(await api.reconcileReminders({ notificationsEnabled: true }, 45), true);
    assert.ok(fake.calls.length > 0);
    assert.ok(fake.scheduled.size > 1);
    assert.strictEqual(await api.reconcileReminders({ notificationsEnabled: false }, undefined), true);
    assert.deepStrictEqual([...fake.scheduled], ['unrelated']);
  });
});

test('an unrelated settings edit during a trial write keeps the trial reminder it wrote', async () => {
  await withScheduler(async (api, fake) => {
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    fake.setPause();
    const trial = api.scheduleTrialReminder(TRIAL_START, TRIAL_TERMS);
    await fake.started;
    await api.reconcileReminders({ notificationsEnabled: true, trainingDays: [1, 3, 5] }, 45);
    fake.release();
    assert.strictEqual(await trial, true);
    assert.ok(fake.scheduled.has('tempo-trial-reminder'));
    assert.ok(!fake.cancelled.includes('tempo-trial-reminder'));
  });
});

test('an unrelated settings edit never records the fixed trial ID in the recurring cancellation ledger', async () => {
  await withScheduler(async (api, fake) => {
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    fake.setPause();
    const trial = api.scheduleTrialReminder(TRIAL_START, TRIAL_TERMS);
    await fake.started;
    await api.reconcileReminders({ notificationsEnabled: true, trainingDays: [1, 3, 5] }, 45);
    fake.setFailCancel(true);
    fake.release();
    await trial;
    assert.ok(fake.scheduled.has('tempo-trial-reminder'), 'the trial reminder must stay pending');
    assert.deepStrictEqual([...fake.data.keys()], [], 'the fixed trial ID must not enter the recurring ledger');
  });
});

test('a failing recurring cancellation backlog does not block a trial reminder', async () => {
  await withScheduler(async (api, fake) => {
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    fake.setPause();
    const older = api.reconcileReminders({ notificationsEnabled: true }, 45);
    await fake.started;
    api.bumpReminderGeneration();
    fake.setFailCancel(true);
    fake.release();
    await older;
    assert.strictEqual(fake.data.size, 1, 'precondition: an unresolved recurring cancellation is recorded');
    assert.strictEqual(await api.scheduleTrialReminder(TRIAL_START, TRIAL_TERMS), true);
    assert.ok(fake.scheduled.has('tempo-trial-reminder'));
  });
});

test('an unrelated settings edit leaves a scheduled trial reminder in place', async () => {
  await withScheduler(async (api, fake) => {
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    assert.strictEqual(await api.scheduleTrialReminder(TRIAL_START, TRIAL_TERMS), true);
    await api.reconcileReminders({ notificationsEnabled: false }, undefined);
    await api.reconcileReminders({ notificationsEnabled: true, trainingDays: [2] }, 45);
    assert.ok(fake.scheduled.has('tempo-trial-reminder'));
    assert.ok(!fake.cancelled.includes('tempo-trial-reminder'));
  });
});

test('an account switch during a trial write removes that write, even after a recurring bump', async () => {
  await withScheduler(async (api, fake) => {
    const trialLib = require('../src/shared/lib/trialReminder');
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    let owner: string | null = null;
    fake.setPause();
    const writing = trialLib.syncTrialReminderForSubscription({
      isTrial: true, willRenew: true, trial: TRIAL_TERMS, ownerId: 'account-a', sameOwner: false,
      readOwner: async () => owner, readPending: async () => false,
      setOwner: async () => { owner = 'account-a'; },
      schedule: (terms: typeof TRIAL_TERMS) => api.scheduleTrialReminder(TRIAL_START, terms),
      cancel: api.cancelTrialReminder, record: async () => {},
    });
    await fake.started;
    api.bumpReminderGeneration();
    const switched = trialLib.cancelTrialReminderForAccount({
      userId: 'account-b', sameOwner: false, readOwner: async () => owner,
      cancel: api.cancelTrialReminder, record: async () => {},
    });
    fake.release();
    await Promise.all([writing, switched]);
    assert.strictEqual(owner, 'account-a');
    assert.ok(!fake.scheduled.has('tempo-trial-reminder'), 'the account-a reminder must not survive the switch');
  });
});

test('a cancelled trial removes a trial write that is still in flight', async () => {
  await withScheduler(async (api, fake) => {
    const trialLib = require('../src/shared/lib/trialReminder');
    fake.SchedulableTriggerInputTypes.DATE = 'date';
    fake.getPermissionsAsync = async () => ({ status: 'granted' });
    let pending = false;
    fake.setPause();
    const writing = trialLib.syncTrialReminderForSubscription({
      isTrial: true, willRenew: true, trial: TRIAL_TERMS,
      readPending: async () => pending,
      schedule: (terms: typeof TRIAL_TERMS) => api.scheduleTrialReminder(TRIAL_START, terms),
      cancel: api.cancelTrialReminder, record: async (next: boolean) => { pending = next; },
    });
    await fake.started;
    const cancelling = trialLib.syncTrialReminderForSubscription({
      isTrial: true, willRenew: false, readPending: async () => pending,
      schedule: async () => false,
      cancel: api.cancelTrialReminder, record: async (next: boolean) => { pending = next; },
    });
    fake.release();
    await Promise.all([writing, cancelling]);
    assert.ok(!fake.scheduled.has('tempo-trial-reminder'));
    assert.strictEqual(pending, false);
  });
});

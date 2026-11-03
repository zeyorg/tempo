import assert from 'assert';

declare const test: (name: string, fn: () => Promise<void>) => void;

test('recurring reschedule is refused while pending cancellation re-sweep fails', async () => {
  const Module = require('module');
  const load = Module._load;
  const path = require.resolve('../src/shared/lib/notifications');
  const saved = require.cache[path];
  const key = 'tempo_pending_recurring_cancel:old';
  const data = new Map([[key, 'old']]);
  let cancelAttempts = 0;
  let scheduleAttempts = 0;
  const fake = {
    setNotificationHandler: () => {},
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
    getAllScheduledNotificationsAsync: async () => [],
    cancelScheduledNotificationAsync: async () => { cancelAttempts++; throw new Error('cancel failed'); },
    scheduleNotificationAsync: async () => { scheduleAttempts++; return 'new'; },
  };
  const store = {
    getAllKeys: async () => [...data.keys()],
    getItem: async (k: string) => data.get(k) ?? null,
    removeItem: async (k: string) => { data.delete(k); },
    setItem: async (k: string, v: string) => { data.set(k, v); },
  };
  Module._load = function (request: string, parent: unknown, isMain: boolean) {
    if (request === 'expo-notifications') return fake;
    if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: store };
    return load.call(this, request, parent, isMain);
  };
  delete require.cache[path];
  try {
    const api = require(path);
    assert.strictEqual(await api.sweepPendingRecurringReminderCancels(), false);
    assert.strictEqual(cancelAttempts, 1);
    assert.strictEqual(await api.scheduleDailyReminders(45), false);
    assert.strictEqual(cancelAttempts, 2);
    assert.strictEqual(scheduleAttempts, 0);
    assert.strictEqual(data.get(key), 'old');
  } finally {
    Module._load = load;
    delete require.cache[path];
    if (saved) require.cache[path] = saved;
  }
});

// Device-local storage for the trial reminder's pending-cancellation record. The module
// loads against a fake AsyncStorage, the same way activeRepStorage.test.ts loads its module.
const Module = require('module');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function loadTrialNoticesStorage(storage: {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}) {
  const previousLoad = Module._load;
  const modulePath = require.resolve('../src/storage/trialNotices');
  const previousModule = require.cache[modulePath];
  Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
    const parentPath = parent?.filename.replace(/\\/g, '/');
    if (parentPath?.endsWith('/src/storage/trialNotices.ts')) {
      if (request === '@react-native-async-storage/async-storage') {
        return { __esModule: true, default: storage };
      }
      if (request === 'react-native') return { Platform: { OS: 'ios' } };
    }
    return previousLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[modulePath];
    return require(modulePath);
  } finally {
    Module._load = previousLoad;
    if (previousModule) require.cache[modulePath] = previousModule;
    else delete require.cache[modulePath];
  }
}

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: async (key: string) => entries.get(key) ?? null,
    setItem: async (key: string, value: string) => { entries.set(key, value); },
    removeItem: async (key: string) => { entries.delete(key); },
  };
}

test('the pending trial-reminder cancellation round-trips through device-local storage', async () => {
  const storage = fakeStorage();
  const notices = loadTrialNoticesStorage(storage);

  assert.strictEqual(await notices.getPendingTrialReminderCancellation(), false);
  await notices.setPendingTrialReminderCancellation(true);
  assert.strictEqual(await notices.getPendingTrialReminderCancellation(), true);
  await notices.setPendingTrialReminderCancellation(false);
  assert.strictEqual(await notices.getPendingTrialReminderCancellation(), false);
  assert.strictEqual(storage.entries.size, 0, 'clearing the record removes its key');
});

test('the Day 7 welcome record holds one account at a time and clears on null', async () => {
  const storage = fakeStorage();
  const notices = loadTrialNoticesStorage(storage);

  assert.strictEqual(await notices.getTrialWelcomeOwner(), null);
  await notices.setTrialWelcomeOwner('user-a');
  assert.strictEqual(await notices.getTrialWelcomeOwner(), 'user-a');
  await notices.setTrialWelcomeOwner(null);
  assert.strictEqual(await notices.getTrialWelcomeOwner(), null);
});

test('the trial reminder owner persists on this device across reloads until replaced by another trial', async () => {
  const storage = fakeStorage();
  const firstLoad = loadTrialNoticesStorage(storage);

  assert.strictEqual(typeof firstLoad.getTrialReminderOwner, 'function');
  await firstLoad.setTrialReminderOwner('user-a');
  const nextLoad = loadTrialNoticesStorage(storage);
  assert.strictEqual(await nextLoad.getTrialReminderOwner(), 'user-a');
  await nextLoad.setTrialReminderOwner('user-b');
  assert.strictEqual(await firstLoad.getTrialReminderOwner(), 'user-b');
});

test('the cancelled-trial notice record keeps the last trial it announced', async () => {
  const storage = fakeStorage();
  const notices = loadTrialNoticesStorage(storage);

  assert.strictEqual(await notices.getTrialCancelNotice(), null);
  await notices.setTrialCancelNotice('1782100800000');
  assert.strictEqual(await notices.getTrialCancelNotice(), '1782100800000');
});

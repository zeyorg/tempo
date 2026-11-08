// Regression tests for F-011/F-145's device-local pending-cancellation marker.
// Notification scheduling is per-device, so this marker must never live in
// synced UserPreferences -- otherwise one device's ordinary preference sync
// could clear a completely different device's real retry signal even though
// that device's stale OS reminders are still live. These tests exercise the
// real mobile/src/storage/reminderReconciliation.ts functions against a
// mocked @react-native-async-storage/async-storage (same technique this repo
// already uses for expo-notifications in notifications.test.ts), and prove
// the isolation property directly by swapping between two independent
// backing stores standing in for two physical devices.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const Module = require('module');
const load = Module._load;

// Each Map stands in for one physical device's own on-disk AsyncStorage.
// Swapping `activeStore` simulates "which device is currently running" --
// exactly what device-local storage actually is: whichever device's disk the
// code happens to be executing on, with no channel between them.
let activeStore = new Map<string, string>();
const AsyncStorageMock = {
  getItem: async (key: string) => (activeStore.has(key) ? activeStore.get(key)! : null),
  setItem: async (key: string, value: string) => { activeStore.set(key, value); },
  removeItem: async (key: string) => { activeStore.delete(key); },
  getAllKeys: async () => [...activeStore.keys()],
};

Module._load = function reminderStorageLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === '@react-native-async-storage/async-storage') return AsyncStorageMock;
  return load.call(this, request, parent, isMain);
};

const {
  getPendingReminderCancellation,
  hasPendingReminderCancellationInMemory,
  setPendingReminderCancellation,
} = require('../src/storage/reminderReconciliation');

test('marker writes retain call order even when storage completion is delayed', async () => {
  activeStore = new Map();
  const originalSet = AsyncStorageMock.setItem;
  let release!: () => void;
  let started!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  AsyncStorageMock.setItem = async (key, value) => { started(); await gate; await originalSet(key, value); };
  try {
    const first = setPendingReminderCancellation(true);
    await entered;
    let secondFinished = false;
    const second = setPendingReminderCancellation(false).then(() => { secondFinished = true; });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.strictEqual(secondFinished, false);
    release();
    await Promise.all([first, second]);
    assert.strictEqual(await getPendingReminderCancellation(), false);
  } finally {
    release();
    AsyncStorageMock.setItem = originalSet;
  }
});

test('a pending marker read waits for an earlier failure write', async () => {
  activeStore = new Map();
  const originalSet = AsyncStorageMock.setItem;
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  AsyncStorageMock.setItem = async (key, value) => { started(); await gate; await originalSet(key, value); };
  try {
    const write = setPendingReminderCancellation(true);
    await entered;
    const read = getPendingReminderCancellation();
    release();
    assert.strictEqual(await read, true);
    await write;
  } finally {
    release();
    AsyncStorageMock.setItem = originalSet;
  }
});

test('a rejected marker write leaves prior data and does not poison the next write', async () => {
  activeStore = new Map();
  await setPendingReminderCancellation(true);
  const originalRemove = AsyncStorageMock.removeItem;
  AsyncStorageMock.removeItem = async () => { throw new Error('storage failure'); };
  try {
    await assert.rejects(setPendingReminderCancellation(false), /storage failure/);
    assert.strictEqual(await getPendingReminderCancellation(), true);
  } finally {
    AsyncStorageMock.removeItem = originalRemove;
  }
  await setPendingReminderCancellation(false);
  assert.strictEqual(await getPendingReminderCancellation(), false);
});

test('the pending-cancellation marker round-trips through device-local storage', async () => {
  activeStore = new Map();
  assert.strictEqual(await getPendingReminderCancellation(), false, 'absent key reads as false');
  await setPendingReminderCancellation(true);
  assert.strictEqual(await getPendingReminderCancellation(), true);
  await setPendingReminderCancellation(false);
  assert.strictEqual(await getPendingReminderCancellation(), false);
});

test('a durable marker write failure keeps an in-process retry signal without claiming durability', async () => {
  activeStore = new Map();
  await setPendingReminderCancellation(false);
  const originalSet = AsyncStorageMock.setItem;
  AsyncStorageMock.setItem = async () => { throw new Error('storage unavailable'); };
  try {
    await assert.rejects(setPendingReminderCancellation(true), /storage unavailable/);
    assert.strictEqual(hasPendingReminderCancellationInMemory(), true, 'the failure must keep retry intent in this process');
    assert.strictEqual(await getPendingReminderCancellation(), false, 'durable storage itself is unchanged');
  } finally {
    AsyncStorageMock.setItem = originalSet;
  }
  await setPendingReminderCancellation(true);
  assert.strictEqual(hasPendingReminderCancellationInMemory(), true);
  assert.strictEqual(await getPendingReminderCancellation(), true);
  await setPendingReminderCancellation(false);
  assert.strictEqual(hasPendingReminderCancellationInMemory(), false);
  assert.strictEqual(await getPendingReminderCancellation(), false);
});

test('a failed durable clear keeps the in-process retry signal instead of reporting cleanup', async () => {
  activeStore = new Map();
  await setPendingReminderCancellation(true);
  const originalRemove = AsyncStorageMock.removeItem;
  AsyncStorageMock.removeItem = async () => { throw new Error('storage unavailable'); };
  try {
    await assert.rejects(setPendingReminderCancellation(false), /storage unavailable/);
    assert.strictEqual(hasPendingReminderCancellationInMemory(), true);
    assert.strictEqual(await getPendingReminderCancellation(), true, 'the durable marker was not removed');
  } finally {
    AsyncStorageMock.removeItem = originalRemove;
  }
  await setPendingReminderCancellation(false);
  assert.strictEqual(hasPendingReminderCancellationInMemory(), false);
});

// F-011: a failure on one device must never be erased by an unrelated
// success on a different device -- proven here by using two genuinely
// separate backing stores (standing in for two physical devices) rather than
// one shared store, which is exactly what a synced-preferences implementation
// would have collapsed into a single copy.
test('F-011: device A\'s failed-cancellation marker survives an unrelated device B success', async () => {
  const deviceAStore = new Map<string, string>();
  const deviceBStore = new Map<string, string>();

  // Device A's cancellation attempt fails -- it marks its own local storage pending.
  activeStore = deviceAStore;
  await setPendingReminderCancellation(true);
  assert.strictEqual(await getPendingReminderCancellation(), true, 'device A recorded its own failure');

  // Device B (same account, different physical device) never saw a failure at
  // all and successfully retries/clears its own, completely separate marker.
  activeStore = deviceBStore;
  assert.strictEqual(await getPendingReminderCancellation(), false, 'device B never had a pending marker to begin with');
  await setPendingReminderCancellation(false);
  assert.strictEqual(await getPendingReminderCancellation(), false, 'device B\'s own marker is (still) clear');

  // Switching back to device A: its retry signal must be exactly as it left
  // it -- device B's activity must have had zero effect on device A's store.
  activeStore = deviceAStore;
  assert.strictEqual(
    await getPendingReminderCancellation(),
    true,
    'device A must still retain/retry its own pending marker after device B\'s unrelated success',
  );
});

// F-011: the field must not exist anywhere in the synced UserPreferences
// shape -- if it were ever re-added there, an ordinary cross-device
// preference sync could clobber it exactly like the bug this fix closes.
test('F-011: pendingReminderCancellation is not part of the synced UserPreferences type', () => {
  const typesSource = fs.readFileSync(path.join(__dirname, '../src/shared/types.ts'), 'utf8');
  const interfaceStart = typesSource.indexOf('export interface UserPreferences {');
  const interfaceEnd = typesSource.indexOf('\n}', interfaceStart);
  const interfaceBody = typesSource.slice(interfaceStart, interfaceEnd);
  assert.doesNotMatch(interfaceBody, /pendingReminderCancellation/);
});

// F-011: the storage module itself must have no dependency on UserState/
// UserPreferences at all -- structurally guaranteeing it can never be
// threaded through preference sync/merge code paths by accident.
test('F-011: the reminder-reconciliation storage module never imports the shared types module', () => {
  const storageSource = fs.readFileSync(path.join(__dirname, '../src/storage/reminderReconciliation.ts'), 'utf8');
  assert.doesNotMatch(storageSource, /from ['"].*shared\/types['"]/);
});

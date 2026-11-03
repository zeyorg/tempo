import { createUserStateStore, UnreadableUserStateError, USER_STATE_KEY, USER_STATE_QUARANTINE_KEY } from '../src/storage/userStateStore';

const ARCHIVE = 'tempo_user_state_archive';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function recoveryStorage(values: Map<string, string>) {
  const fake = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
  const Module = require('module');
  const original = Module._load;
  const path = require.resolve('../src/storage/index');
  const cached = require.cache[path];
  Module._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fake };
    return original.call(this, request, parent, isMain);
  };
  try { delete require.cache[path]; return require(path) as typeof import('../src/storage/index'); }
  finally { Module._load = original; if (cached) require.cache[path] = cached; else delete require.cache[path]; }
}

test('recovery reset retains the exact quarantine bytes', async () => {
  const raw = '{ unreadable first';
  const values = new Map([[USER_STATE_KEY, raw]]);
  const storage = recoveryStorage(values);
  await assert.rejects(storage.loadUserState());
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  await storage.clearLocalUserStateForRecovery();
  assert.strictEqual(values.get(ARCHIVE), raw);
});

test('a second unreadable incident preserves both quarantine payloads', async () => {
  const first = '{ unreadable first';
  const second = '{ unreadable second';
  const values = new Map([[USER_STATE_KEY, first]]);
  const storage = recoveryStorage(values);
  await assert.rejects(storage.loadUserState());
  await storage.clearLocalUserStateForRecovery();
  values.set(USER_STATE_KEY, second);
  await assert.rejects(storage.loadUserState());
  assert.strictEqual(values.get(ARCHIVE), first);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), second);
});

function backendFor(values: Map<string, string>) {
  return {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
}

test('recovery archives primary and quarantine before a fresh store loads', async () => {
  const values = new Map([[USER_STATE_KEY, '{ broken'], [USER_STATE_QUARANTINE_KEY, '{ older']]);
  const backend = backendFor(values);
  await createUserStateStore(backend).clearForRecovery();
  assert.strictEqual(await createUserStateStore(backend).load(), null);
  assert.strictEqual(values.get(ARCHIVE), '{ broken');
  assert.strictEqual(values.get(`${ARCHIVE}:preserved:1`), '{ older');
});

test('recovery archives a readable normalization backup', async () => {
  const raw = JSON.stringify({ version: 2, ownerId: 'a', state: { sessions: [], onboardingComplete: true, preferences: { trainingFrequency: null } } });
  const values = new Map([[USER_STATE_KEY, raw]]);
  const backend = backendFor(values);
  const store = createUserStateStore(backend);
  assert.ok(await store.load());
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  await store.clearForRecovery();
  assert.strictEqual(await createUserStateStore(backend).load(), null);
  assert.strictEqual(values.get(ARCHIVE), raw);
});

test('archive failure preserves the primary and active quarantine', async () => {
  const values = new Map([[USER_STATE_KEY, 'primary'], [USER_STATE_QUARANTINE_KEY, 'quarantine']]);
  const backend = { ...backendFor(values), setItem: async () => { throw new Error('archive failed'); } };
  await assert.rejects(createUserStateStore(backend).clearForRecovery(), /archive failed/);
  assert.strictEqual(values.get(USER_STATE_KEY), 'primary');
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), 'quarantine');
});

test('fresh recovery incident keeps new active quarantine and old archive', async () => {
  const values = new Map([[USER_STATE_KEY, '{ first']]);
  const backend = backendFor(values);
  await assert.rejects(createUserStateStore(backend).load());
  await createUserStateStore(backend).clearForRecovery();
  values.set(USER_STATE_KEY, '{ second');
  await assert.rejects(createUserStateStore(backend).load());
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), '{ second');
  assert.strictEqual(values.get(ARCHIVE), '{ first');
});

test('a failed archive never leaves a hidden copy behind a fresh start', async () => {
  const values = new Map([
    [USER_STATE_QUARANTINE_KEY, 'A'],
    [`${USER_STATE_QUARANTINE_KEY}:preserved:1`, 'B'],
    [`${USER_STATE_QUARANTINE_KEY}:preserved:2`, 'C'],
  ]);
  const setItem = values.set.bind(values);
  let failArchiveOfC = true;
  values.set = (key: string, value: string) => {
    if (failArchiveOfC && key.startsWith(ARCHIVE) && value === 'C') throw new Error('synthetic archive failure');
    return setItem(key, value);
  };
  await assert.rejects(recoveryStorage(values).clearLocalUserStateForRecovery(), /synthetic archive failure/);
  await assert.rejects(recoveryStorage(values).loadUserState(), UnreadableUserStateError);
  failArchiveOfC = false;
  await recoveryStorage(values).clearLocalUserStateForRecovery();
  assert.strictEqual(await recoveryStorage(values).loadUserState(), null);
  const archived = [...values.entries()].filter(([key]) => key.startsWith(ARCHIVE)).map(([, value]) => value).sort();
  assert.deepStrictEqual(archived, ['A', 'B', 'C']);
});

test('a copy behind a missing index is archived by a clean reset', async () => {
  const values = new Map([[`${USER_STATE_QUARANTINE_KEY}:preserved:2`, 'hidden']]);
  await recoveryStorage(values).clearLocalUserStateForRecovery();
  assert.strictEqual(await recoveryStorage(values).loadUserState(), null);
  assert.deepStrictEqual([...values.keys()].filter(key => key.startsWith(USER_STATE_QUARANTINE_KEY)), []);
  const archived = [...values.entries()].filter(([key]) => key.startsWith(ARCHIVE)).map(([, value]) => value);
  assert.deepStrictEqual(archived, ['hidden']);
});

test('a copy behind a missing index still blocks a fresh start', async () => {
  const hiddenKey = `${USER_STATE_QUARANTINE_KEY}:preserved:2`;
  const values = new Map([[hiddenKey, 'hidden']]);
  await assert.rejects(recoveryStorage(values).loadUserState(), UnreadableUserStateError);
  assert.strictEqual(values.get(hiddenKey), 'hidden');
});

test('a new copy never overwrites a copy behind a missing index', async () => {
  const values = new Map([
    [USER_STATE_KEY, '{ broken'],
    [USER_STATE_QUARANTINE_KEY, 'A'],
    [`${USER_STATE_QUARANTINE_KEY}:preserved:2`, 'C'],
  ]);
  await assert.rejects(recoveryStorage(values).loadUserState(), UnreadableUserStateError);
  const copies = [...values.entries()].filter(([key]) => key.startsWith(USER_STATE_QUARANTINE_KEY)).map(([, value]) => value).sort();
  assert.deepStrictEqual(copies, ['A', 'C', '{ broken']);
});

test('a copy at the largest safe index is refused, never overwritten', async () => {
  const top = `${USER_STATE_QUARANTINE_KEY}:preserved:${Number.MAX_SAFE_INTEGER}`;
  const values = new Map([
    [USER_STATE_KEY, '{ broken'],
    [USER_STATE_QUARANTINE_KEY, 'A'],
    [top, 'C'],
  ]);
  await assert.rejects(recoveryStorage(values).loadUserState(), UnreadableUserStateError);
  assert.strictEqual(values.get(top), 'C');
  const copies = [...values.entries()].filter(([key]) => key.startsWith(USER_STATE_QUARANTINE_KEY)).map(([, value]) => value).sort();
  assert.deepStrictEqual(copies, ['A', 'C']);
});

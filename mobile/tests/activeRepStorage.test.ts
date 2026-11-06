import type { PersistedActiveRep } from '../src/shared/lib/activeRepPersistence';
const Module = require('module');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function loadActiveRepModule(storage: {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}, platform: 'ios' | 'web' = 'ios') {
  const previousLoad = Module._load;
  const modulePath = require.resolve('../src/storage/activeRep');
  const previousModule = require.cache[modulePath];
  Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
    const parentPath = parent?.filename.replace(/\\/g, '/');
    if (parentPath?.endsWith('/src/storage/activeRep.ts')) {
      if (request === '@react-native-async-storage/async-storage') {
        return { __esModule: true, default: storage };
      }
      if (request === 'react-native') return { Platform: { OS: platform } };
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

function snapshot(id: string) {
  return {
    version: 1 as const,
    ownerId: 'owner-1',
    screen: 'timer' as const,
    sessionConfig: { id },
    repState: 'running' as const,
    accumulatedMs: 0,
    runStartMs: 1000,
    pauses: [],
    pauseStart: null,
    parkedThoughts: [],
    targetMinutes: 25,
    liveActivityId: null,
    idleNudgeId: null,
    leaveMirrorShown: false,
    leaveStart: null,
    selectedCategory: null,
    savedAt: 1000,
  };
}

test('active-rep save retries transient storage failures, then loads the saved snapshot', async () => {
  const values = new Map<string, string>();
  let attempts = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      attempts += 1;
      if (attempts < 3) throw new Error('temporary storage failure');
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  await storage.saveActiveRep(snapshot('rep-retried'));

  assert.strictEqual(attempts, 3);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'rep-retried');
});

test('active-rep snapshot round-trips a strict dated plan reference and rejects malformed references', async () => {
  const values = new Map<string, string>();
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const planReference = { kind: 'one-off' as const, sourceId: 'plan-1', occurrenceDayKey: '2026-10-27' };
  const plannedSnapshot = { ...snapshot('rep-with-plan'), sessionConfig: { id: 'rep-with-plan', planReference } };
  await storage.saveActiveRep(plannedSnapshot);
  assert.deepStrictEqual((await storage.loadActiveRep())?.sessionConfig.planReference, planReference);

  values.set('tempo_active_rep', JSON.stringify({
    ...plannedSnapshot,
    sessionConfig: { id: 'rep-with-plan', planReference: { ...planReference, occurrenceDayKey: '2026-02-30' } },
  }));
  assert.strictEqual(await storage.loadActiveRep(), null);
});

test('active-rep write queue preserves call order and continues after bounded retry failure', async () => {
  const values = new Map<string, string>();
  const attempts: string[] = [];
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      const id = JSON.parse(value).sessionConfig.id as string;
      attempts.push(id);
      if (id === 'rep-failing') throw new Error('persistent storage failure');
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  const failedWrite = storage.saveActiveRep(snapshot('rep-failing'));
  const nextWrite = storage.saveActiveRep(snapshot('rep-next'));
  await assert.rejects(failedWrite, /persistent storage failure/);
  await nextWrite;

  assert.deepStrictEqual(attempts, [
    'rep-failing',
    'rep-failing',
    'rep-failing',
    'rep-next',
  ]);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'rep-next');
});

test('owner-guarded active-rep rollback rechecks ownership after waiting in the write queue', async () => {
  const values = new Map<string, string>();
  let startBlockingWrite!: () => void;
  let finishBlockingWrite!: () => void;
  const blockingWriteStarted = new Promise<void>(resolve => { startBlockingWrite = resolve; });
  const blockingWrite = new Promise<void>(resolve => { finishBlockingWrite = resolve; });
  let cacheOwner = 'owner-1';
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      const id = JSON.parse(value).sessionConfig.id as string;
      if (id === 'blocking-rep') {
        startBlockingWrite();
        await blockingWrite;
      }
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  const queuedWrite = storage.saveActiveRep(snapshot('blocking-rep'));
  await blockingWriteStarted;
  const rollback = storage.saveActiveRepIfCurrent(
    snapshot('old-owner-rep'),
    () => cacheOwner === 'owner-1',
  );
  cacheOwner = 'owner-2';
  finishBlockingWrite();

  await queuedWrite;
  assert.strictEqual(await rollback, false);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'blocking-rep');

  cacheOwner = 'owner-1';
  assert.strictEqual(await storage.saveActiveRepIfCurrent(
    snapshot('owner-1-rep'),
    () => cacheOwner === 'owner-1',
  ), true);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'owner-1-rep');
});

test('active-rep reads wait for earlier queued writes before capturing rollback state', async () => {
  const values = new Map<string, string>();
  let startBlockingWrite!: () => void;
  let finishBlockingWrite!: () => void;
  const blockingWriteStarted = new Promise<void>(resolve => { startBlockingWrite = resolve; });
  const blockingWrite = new Promise<void>(resolve => { finishBlockingWrite = resolve; });
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      startBlockingWrite();
      await blockingWrite;
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  const queuedWrite = storage.saveActiveRep(snapshot('rep-with-latest-progress'));
  await blockingWriteStarted;
  let readSettled = false;
  const queuedRead = storage.loadActiveRep().then((value: PersistedActiveRep | null) => {
    readSettled = true;
    return value;
  });
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  assert.strictEqual(readSettled, false);

  finishBlockingWrite();
  await queuedWrite;
  assert.strictEqual((await queuedRead)?.sessionConfig.id, 'rep-with-latest-progress');
});

test('active-rep reads keep later writes behind the captured read in the same queue', async () => {
  const values = new Map<string, string>();
  let startRead!: () => void;
  let finishRead!: () => void;
  const readStarted = new Promise<void>(resolve => { startRead = resolve; });
  const readGate = new Promise<void>(resolve => { finishRead = resolve; });
  let writeStarted = false;
  const storage = loadActiveRepModule({
    getItem: async key => {
      startRead();
      await readGate;
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => {
      writeStarted = true;
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  const read = storage.loadActiveRep();
  await readStarted;
  const write = storage.saveActiveRep(snapshot('after-captured-read'));
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  assert.strictEqual(writeStarted, false);

  finishRead();
  assert.strictEqual(await read, null);
  await write;
  assert.strictEqual(writeStarted, true);
});

test('a failed active-rep clear retains the snapshot and a later retry clears it', async () => {
  const values = new Map<string, string>();
  let failClears = true;
  let clearAttempts = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => {
      clearAttempts += 1;
      if (failClears) throw new Error('storage unavailable');
      values.delete(key);
    },
  });

  await storage.saveActiveRep(snapshot('completed-rep'));
  await assert.rejects(storage.saveActiveRep(null), /storage unavailable/);
  assert.strictEqual(clearAttempts, 3);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'completed-rep');

  failClears = false;
  await storage.saveActiveRep(null);
  assert.strictEqual(await storage.loadActiveRep(), null);
});

test('web active-rep reads and writes report unavailable local storage', async () => {
  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let reads = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get: () => { reads += 1; return undefined; },
  });
  try {
    const storage = loadActiveRepModule({
      getItem: async () => null,
      setItem: async () => {},
      removeItem: async () => {},
    }, 'web');
    await assert.rejects(storage.loadActiveRep(), /local storage unavailable/i);
    assert.strictEqual(reads, 1);
    await assert.rejects(storage.saveActiveRep(snapshot('web-rep')), /local storage unavailable/i);
    assert.strictEqual(reads, 4);
  } finally {
    if (previousDescriptor) Object.defineProperty(globalThis, 'localStorage', previousDescriptor);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

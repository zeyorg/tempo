import type { PersistedActiveRep } from '../src/shared/lib/activeRepPersistence';
const Module = require('module');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function loadActiveRepModule(storage: {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  getAllKeys?: () => Promise<string[]>;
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

test('a null start time, which NaN or Infinity serializes to, stays readable as before', async () => {
  const raw = JSON.stringify({ ...snapshot('null-start'), sessionConfig: { id: 'null-start', startTime: null } });
  const values = new Map([['tempo_active_rep', raw]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const status = await storage.readActiveRepStatus();
  assert.strictEqual(status.kind, 'readable');
  assert.strictEqual(status.rep.sessionConfig.startTime, null);
});

test('a non-numeric start time is unreadable and preserved before replacement', async () => {
  const raw = JSON.stringify({ ...snapshot('invalid'), sessionConfig: { id: 'invalid', startTime: 'not-a-time' } });
  const values = new Map([['tempo_active_rep', raw]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
  await storage.saveActiveRep(snapshot('replacement'));
  assert.ok([...values.entries()].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
});

test('an array in place of session config is unreadable and preserved before replacement', async () => {
  const raw = JSON.stringify({ ...snapshot('invalid'), sessionConfig: [] });
  const values = new Map([['tempo_active_rep', raw]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
  await storage.saveActiveRep(snapshot('replacement'));
  assert.ok([...values.entries()].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
  assert.strictEqual(values.get('tempo_active_rep'), JSON.stringify(snapshot('replacement')));
});

for (const invalid of [null, 'not-an-array', [null], [{ text: 'note', capturedAtSeconds: 'bad' }]]) {
  test(`invalid session parked thoughts are preserved before replacement: ${JSON.stringify(invalid)}`, async () => {
    const raw = JSON.stringify({ ...snapshot('invalid'), screen: 'rate', sessionConfig: { id: 'invalid', parkedThoughts: invalid } });
    const values = new Map([['tempo_active_rep', raw]]);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      getAllKeys: async () => [...values.keys()],
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
    });
    assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
    await storage.saveActiveRep(snapshot('replacement'));
    assert.ok([...values.entries()].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
  });
}

test('invalid top-level parked thoughts are preserved before replacement', async () => {
  const raw = JSON.stringify({ ...snapshot('invalid'), parkedThoughts: [null] });
  const values = new Map([['tempo_active_rep', raw]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
  await storage.saveActiveRep(snapshot('replacement'));
  assert.ok([...values.entries()].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
});

for (const location of ['session', 'snapshot'] as const) for (const invalid of [
  null,
  {},
  { type: 'urge', startTime: 'bad', durationSeconds: 1 },
  { type: 'urge', startTime: 1, durationSeconds: 1, category: null },
  { type: 'urge', startTime: 1, durationSeconds: 1, recalled: 'yes' },
]) {
  test(`invalid ${location} pause ${JSON.stringify(invalid)} is preserved before replacement`, async () => {
    const rep = snapshot('invalid-pause');
    const raw = JSON.stringify(location === 'session'
      ? { ...rep, screen: 'rate', sessionConfig: { ...rep.sessionConfig, pauses: [invalid] } }
      : { ...rep, pauses: [invalid] });
    const values = new Map([['tempo_active_rep', raw]]);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      getAllKeys: async () => [...values.keys()],
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
    });
    assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
    await storage.saveActiveRep(snapshot('replacement'));
    assert.ok([...values.entries()].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
  });
}

test('legacy background pause entries remain readable', async () => {
  const pause = { type: 'background', startTime: 1000, durationSeconds: 5, reason: null, returnedToFocusAtElapsedSeconds: null };
  const rep = { ...snapshot('valid-pause'), pauses: [pause], sessionConfig: { id: 'valid-pause', pauses: [pause] } };
  const values = new Map([['tempo_active_rep', JSON.stringify(rep)]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'readable', rep });
});

test('a pause the user-state store would reject is unreadable on resume', async () => {
  const pause = { type: 'urge', startTime: 1000, durationSeconds: 5, reason: 'x' };
  const rep = { ...snapshot('bad-pause'), pauses: [pause] };
  const values = new Map([['tempo_active_rep', JSON.stringify(rep)]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
  assert.strictEqual(await storage.loadActiveRep(), null);
});

test('a legacy null return time on an urge pause stays readable', async () => {
  const pause = { type: 'urge', startTime: 1000, durationSeconds: 5, returnedToFocusAtElapsedSeconds: null };
  const rep = { ...snapshot('legacy-null-return'), pauses: [pause] };
  const values = new Map([['tempo_active_rep', JSON.stringify(rep)]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'readable', rep });
});

test('valid session parked thoughts remain readable', async () => {
  const rep = { ...snapshot('valid'), screen: 'rate', sessionConfig: { id: 'valid', parkedThoughts: [{ text: 'note', capturedAtSeconds: 10 }] } };
  const values = new Map([['tempo_active_rep', JSON.stringify(rep)]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'readable', rep });
});

test('typed active-rep reads wait for a previously queued write', async () => {
  const values = new Map<string, string>();
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => {
      if (key === 'tempo_active_rep') { entered(); await held; }
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });
  const writing = storage.saveActiveRep(snapshot('queued'));
  await started;
  let readSettled = false;
  const reading = storage.readActiveRepStatus().then((result: unknown) => { readSettled = true; return result; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.strictEqual(readSettled, false);
  release();
  await writing;
  assert.deepStrictEqual(await reading, { kind: 'readable', rep: snapshot('queued') });
});

test('a queued write waits for a pending typed active-rep read', async () => {
  const values = new Map<string, string>();
  let entered!: () => void;
  let release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  let blockRead = true;
  const storage = loadActiveRepModule({
    getItem: async key => {
      if (key === 'tempo_active_rep' && blockRead) { blockRead = false; entered(); await held; }
      return values.get(key) ?? null;
    },
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const reading = storage.readActiveRepStatus();
  await started;
  const writing = storage.saveActiveRep(snapshot('after-read'));
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.strictEqual(values.has('tempo_active_rep'), false);
  release();
  assert.deepStrictEqual(await reading, { kind: 'missing' });
  await writing;
  assert.strictEqual(values.get('tempo_active_rep'), JSON.stringify(snapshot('after-read')));
});

test('typed active-rep read propagates storage I/O errors and allows a retry', async () => {
  let failing = true;
  const storage = loadActiveRepModule({
    getItem: async () => { if (failing) throw new Error('fake storage I/O error'); return null; },
    setItem: async () => {},
    removeItem: async () => {},
  });
  await assert.rejects(storage.readActiveRepStatus(), /fake storage I\/O error/);
  failing = false;
  assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'missing' });
});

for (const raw of ['', '{bad json', JSON.stringify({ ...snapshot('future-rep'), version: 2 })]) {
  test(`typed active-rep read distinguishes unreadable bytes: ${JSON.stringify(raw)}`, async () => {
    const values = new Map([['tempo_active_rep', raw]]);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
    });
    assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'unreadable' });
    assert.strictEqual(values.get('tempo_active_rep'), raw);
    values.delete('tempo_active_rep');
    assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'missing' });
    values.set('tempo_active_rep', JSON.stringify(snapshot('valid')));
    assert.deepStrictEqual(await storage.readActiveRepStatus(), { kind: 'readable', rep: snapshot('valid') });
  });
  test(`active-rep read reports unreadable stored bytes as null without changing them: ${JSON.stringify(raw)}`, async () => {
    const values = new Map([['tempo_active_rep', raw]]);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
    });
    // Approved contract: null after the bytes are left in place. Replacement and clear archive them first (see the survival tests).
    assert.strictEqual(await storage.loadActiveRep(), null);
    assert.strictEqual(values.get('tempo_active_rep'), raw);
  });
}

for (const raw of ['', '{bad json', JSON.stringify({ ...snapshot('future'), version: 2 })]) {
  for (const operation of ['save', 'clear'] as const) {
    test(`unreadable active-rep bytes survive ${operation}: ${JSON.stringify(raw)}`, async () => {
      const values = new Map([['tempo_active_rep', raw]]);
      const hasPreservedCopy = () => [...values.entries()].some(([key, value]) =>
        key !== 'tempo_active_rep' && key !== 'tempo_account_reset_pending' && value === raw);
      let mutationWithoutCopy = false;
      const storage = loadActiveRepModule({
        getItem: async key => values.get(key) ?? null,
        getAllKeys: async () => [...values.keys()],
        setItem: async (key, value) => {
          if (key === 'tempo_active_rep' && !hasPreservedCopy()) mutationWithoutCopy = true;
          values.set(key, value);
        },
        removeItem: async key => {
          if (key === 'tempo_active_rep' && !hasPreservedCopy()) mutationWithoutCopy = true;
          values.delete(key);
        },
      });
      try {
        await storage.saveActiveRep(operation === 'save' ? snapshot('new') : null);
      } catch {
        assert.strictEqual(values.get('tempo_active_rep'), raw);
      }
      assert.strictEqual(mutationWithoutCopy, false);
      assert.ok(values.get('tempo_active_rep') === raw || hasPreservedCopy());
    });
  }
}

test('unreadable active-rep replacement requires verified copy readback', async () => {
  const raw = '{unreadable rep';
  const values = new Map([['tempo_active_rep', raw]]);
  let primaryWrites = 0;
  const storage = loadActiveRepModule({
    getItem: async key => key === 'tempo_active_rep' || key === 'tempo_account_reset_pending'
      ? values.get(key) ?? null
      : null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => {
      if (key === 'tempo_active_rep') primaryWrites++;
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });

  await assert.rejects(storage.saveActiveRep(snapshot('new')));
  assert.strictEqual(primaryWrites, 0);
  assert.strictEqual(values.get('tempo_active_rep'), raw);
});

test('archiving unreadable active-rep bytes notifies only after a verified copy exists', async () => {
  const raw = '{unreadable rep';
  const values = new Map([['tempo_active_rep', raw]]);
  let notified = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  storage.subscribeActiveRepArchived(() => { notified++; });
  await storage.saveActiveRep(snapshot('new'));
  assert.strictEqual(notified, 1);
  assert.strictEqual([...values.values()].includes(raw), true);
});

test('readable active-rep replacement does not send the archive notice', async () => {
  const values = new Map([['tempo_active_rep', JSON.stringify(snapshot('old'))]]);
  let notified = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  storage.subscribeActiveRepArchived(() => { notified++; });
  await storage.saveActiveRep(snapshot('new'));
  assert.strictEqual(notified, 0);
});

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

test('owner-guarded rollback refuses a write if ownership changes while checking the deletion marker', async () => {
  const values = new Map<string, string>();
  let markerReadStarted!: () => void;
  let releaseMarkerRead!: () => void;
  const started = new Promise<void>(resolve => { markerReadStarted = resolve; });
  const gate = new Promise<void>(resolve => { releaseMarkerRead = resolve; });
  let current = true;
  const storage = loadActiveRepModule({
    getItem: async key => {
      if (key === 'tempo_account_reset_pending') {
        markerReadStarted();
        await gate;
      }
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });

  const rollback = storage.saveActiveRepIfCurrent(snapshot('old-owner'), () => current);
  await started;
  current = false;
  releaseMarkerRead();
  assert.strictEqual(await rollback, false);
  assert.strictEqual(values.has('tempo_active_rep'), false);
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

const ACCOUNT_RESET_KEY = 'tempo_account_reset_pending';
const REP_KEY = 'tempo_active_rep';
const freshState = { sessions: [], onboardingComplete: false };
const normalResetMarker = JSON.stringify({ version: 1, status: 'pending', freshState, deletesAccount: false });
const pendingDeletionMarker = JSON.stringify({ version: 1, status: 'pending', freshState, deletesAccount: true, deletedOwnerId: 'owner-1' });

test('a guarded rollback fails closed without retry when its second owner check throws', async () => {
  const values = new Map<string, string>();
  let checks = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const result = await storage.saveActiveRepIfCurrent(snapshot('old-owner'), async () => {
    checks++;
    if (checks > 1) throw new Error('owner lookup unavailable');
    return true;
  });
  assert.strictEqual(result, false);
  assert.strictEqual(checks, 2);
  assert.strictEqual(values.has(REP_KEY), false);
});

test('guarded rollback preserves the rep when ownership changes during the primary read', async () => {
  const existing = JSON.stringify(snapshot('existing'));
  const values = new Map<string, string>([[REP_KEY, existing]]);
  let readStarted!: () => void;
  let releaseRead!: () => void;
  const started = new Promise<void>(resolve => { readStarted = resolve; });
  const held = new Promise<void>(resolve => { releaseRead = resolve; });
  let current = true;
  const storage = loadActiveRepModule({
    getItem: async key => {
      if (key === REP_KEY) { readStarted(); await held; }
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const rollback = storage.saveActiveRepIfCurrent(snapshot('old-owner'), () => current);
  await started;
  current = false;
  releaseRead();
  assert.strictEqual(await rollback, false);
  assert.strictEqual(values.get(REP_KEY), existing);
});

test('guarded rollback refuses a deletion marker created while checking ownership', async () => {
  const values = new Map<string, string>();
  let checkStarted!: () => void;
  let releaseCheck!: () => void;
  const started = new Promise<void>(resolve => { checkStarted = resolve; });
  const held = new Promise<void>(resolve => { releaseCheck = resolve; });
  let checks = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  const rollback = storage.saveActiveRepIfCurrent(snapshot('old-owner'), async () => {
    if (++checks === 2) { checkStarted(); await held; }
    return true;
  });
  await started;
  values.set(ACCOUNT_RESET_KEY, pendingDeletionMarker);
  releaseCheck();
  await assert.rejects(rollback, /deletion/i);
  assert.strictEqual(values.has(REP_KEY), false);
  assert.strictEqual(values.get(ACCOUNT_RESET_KEY), pendingDeletionMarker);
});

test('ordinary active-rep saves refuse pending or unreadable deletion markers without retrying after the marker clears', async () => {
  const values = new Map<string, string>();
  let writes = 0;
  const storage = loadActiveRepModule({
    getItem: async key => {
      const value = values.get(key) ?? null;
      // The marker clears inside the first 100 ms backoff a retry would have used.
      if (key === ACCOUNT_RESET_KEY && value !== null) setTimeout(() => values.delete(key), 20);
      return value;
    },
    setItem: async (key, value) => { writes += 1; values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  });
  for (const marker of ['unreadable marker', pendingDeletionMarker]) {
    values.set(ACCOUNT_RESET_KEY, marker);
    await assert.rejects(storage.saveActiveRep(snapshot('refused-rep')), /deletion/i);
    await new Promise<void>(resolve => setTimeout(resolve, 150));
    assert.strictEqual(values.has(ACCOUNT_RESET_KEY), false);
  }
  assert.strictEqual(writes, 0);
  assert.strictEqual(values.has(REP_KEY), false);
  await Promise.race([
    storage.saveActiveRep(snapshot('after-refusal')),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('write queue deadlocked')), 500)),
  ]);
  assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'after-refusal');
});

test('a deletion marker that appears during write backoff stops the retry before it writes', async () => {
  const values = new Map<string, string>();
  let writes = 0;
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      writes += 1;
      if (writes === 1) {
        setTimeout(() => values.set(ACCOUNT_RESET_KEY, pendingDeletionMarker), 20);
        throw new Error('temporary storage failure');
      }
      values.set(key, value);
    },
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(storage.saveActiveRep(snapshot('backoff-rep')), /deletion/i);
  assert.strictEqual(writes, 1);
  assert.strictEqual(values.has(REP_KEY), false);
});

test('ordinary active-rep saves are unchanged without a deletion marker or with a normal reset or cancelled marker', async () => {
  for (const marker of [null, normalResetMarker, JSON.stringify({ version: 1, status: 'cancelled' })]) {
    const values = new Map<string, string>();
    if (marker !== null) values.set(ACCOUNT_RESET_KEY, marker);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
    });
    await storage.saveActiveRep(snapshot('ordinary-rep'));
    assert.strictEqual((await storage.loadActiveRep())?.sessionConfig.id, 'ordinary-rep');
  }
});

test('confirmed deletion clears only a matching-owner readable rep under the exact marker', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: false }, deletesAccount: true, deletedOwnerId: 'owner-1', operationId: 'del-rep-operation', deletionConfirmed: true });
  for (const [label, ownerId] of [['matching', 'owner-1'], ['other', 'owner-2'], ['unknown', null], ['legacy', 'legacy-unknown']] as const) {
    const raw = JSON.stringify({ ...snapshot(label), ownerId });
    const values = new Map([['tempo_active_rep', raw], ['tempo_account_reset_pending', marker]]);
    const storage = loadActiveRepModule({
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
      removeItem: async key => { values.delete(key); },
      getAllKeys: async () => [...values.keys()],
    });
    await storage.clearActiveRepForConfirmedDeletion('owner-1', marker);
    assert.strictEqual(values.get('tempo_active_rep'), ownerId === 'owner-1' ? undefined : raw, label);
    assert.strictEqual(values.get('tempo_account_reset_pending'), marker);
  }
});

test('confirmed deletion preserves unreadable rep bytes and refuses a mismatched marker', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: false }, deletesAccount: true, deletedOwnerId: 'owner-1', operationId: 'del-rep-operation', deletionConfirmed: true });
  const unreadable = '{ not a rep';
  const values = new Map([['tempo_active_rep', unreadable], ['tempo_account_reset_pending', marker]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  });
  await storage.clearActiveRepForConfirmedDeletion('owner-1', marker);
  assert.strictEqual(values.get('tempo_active_rep'), unreadable);

  const raw = JSON.stringify({ ...snapshot('kept'), ownerId: 'owner-1' });
  values.set('tempo_active_rep', raw);
  await assert.rejects(storage.clearActiveRepForConfirmedDeletion('owner-1', 'different-marker'));
  assert.strictEqual(values.get('tempo_active_rep'), raw);
});

test('confirmed deletion rep removal verification failure keeps the rep and reports failure', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: false }, deletesAccount: true, deletedOwnerId: 'owner-1', operationId: 'del-rep-operation', deletionConfirmed: true });
  const raw = JSON.stringify({ ...snapshot('kept'), ownerId: 'owner-1' });
  const values = new Map([['tempo_active_rep', raw], ['tempo_account_reset_pending', marker]]);
  const storage = loadActiveRepModule({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async () => {},
    getAllKeys: async () => [...values.keys()],
  });
  await assert.rejects(storage.clearActiveRepForConfirmedDeletion('owner-1', marker), /verification failed/);
  assert.strictEqual(values.get('tempo_active_rep'), raw);
});

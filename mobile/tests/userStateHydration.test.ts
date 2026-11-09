import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';
import { UserState } from '../src/shared/types';
import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  LOCAL_RECOVERY_PENDING_KEY,
  USER_STATE_KEY,
  USER_STATE_QUARANTINE_KEY,
} from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const freshState: UserState = {
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: false,
};

function memoryBackend(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
}

test('app hydration blocks empty-state persistence until unreadable data is explicitly reset', async () => {
  const raw = '{"version":77';
  const backend = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  const barrier = createPersistenceBarrier();

  const failed = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(failed.status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.strictEqual(await barrier.run(() => store.save(freshState)), false);
  assert.strictEqual(backend.values.get(USER_STATE_KEY), raw);
  assert.strictEqual(backend.values.get(USER_STATE_QUARANTINE_KEY), raw);

  await store.clearForRecovery();
  const recovered = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.deepStrictEqual(recovered, { status: 'loaded', loaded: null });
  assert.strictEqual(await barrier.run(() => store.save(freshState)), true);
  assert.deepStrictEqual(JSON.parse(backend.values.get(USER_STATE_KEY)!).state, freshState);
});

test('a missing local-state key is a successful empty-state hydration', async () => {
  const backend = memoryBackend();
  const store = createUserStateStore(backend);
  const barrier = createPersistenceBarrier();

  const result = await hydrateUserStateForApp(() => store.load(), barrier);

  assert.deepStrictEqual(result, { status: 'loaded', loaded: null });
  assert.strictEqual(barrier.hasLoadSucceeded(), true);
});

test('failure reading the reset marker shows the retry boundary instead of empty startup', async () => {
  const backend = memoryBackend();
  const setup = createUserStateStore(backend);
  await setup.save(freshState, 'owner-a');
  const original = backend.values.get(USER_STATE_KEY);
  let fail = true;
  const failing = {
    ...backend,
    getItem: async (key: string) => {
      if (fail && key === ACCOUNT_RESET_PENDING_KEY) throw new Error('marker read unavailable');
      return backend.getItem(key);
    },
  };
  const store = createUserStateStore(failing);
  const barrier = createPersistenceBarrier();
  const result = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(result.status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.strictEqual(await barrier.run(() => store.save(freshState, null)), false);
  assert.strictEqual(backend.values.get(USER_STATE_KEY), original);
  fail = false;
  assert.deepStrictEqual(await hydrateUserStateForApp(() => store.load(), barrier), {
    status: 'loaded', loaded: { state: freshState, ownerId: 'owner-a' },
  });
});

for (const failure of ['primary', 'quarantine-list'] as const) {
  test(`${failure} read failure blocks empty startup until retry`, async () => {
    const backend = memoryBackend();
    if (failure === 'primary') await createUserStateStore(backend).save(freshState, 'owner-a');
    let fail = true;
    const failing = {
      ...backend,
      getItem: async (key: string) => {
        if (fail && failure === 'primary' && key === USER_STATE_KEY) throw new Error('primary read unavailable');
        return backend.getItem(key);
      },
      getAllKeys: async () => {
        if (fail && failure === 'quarantine-list') throw new Error('quarantine list unavailable');
        return backend.getAllKeys();
      },
    };
    const before = [...backend.values.entries()];
    const barrier = createPersistenceBarrier();
    const store = createUserStateStore(failing);
    const result = await hydrateUserStateForApp(() => store.load(), barrier);
    assert.strictEqual(result.status, 'unreadable');
    assert.strictEqual(barrier.hasLoadSucceeded(), false);
    assert.strictEqual(await barrier.run(() => store.save(freshState)), false);
    assert.deepStrictEqual([...backend.values.entries()], before);
    fail = false;
    const retried = await hydrateUserStateForApp(() => store.load(), barrier);
    assert.strictEqual(retried.status, 'loaded');
    if (retried.status === 'loaded') assert.deepStrictEqual(retried.loaded, failure === 'primary' ? { state: freshState, ownerId: 'owner-a' } : null);
  });
}

test('a listed quarantine copy read failure keeps startup closed and preserves the copy', async () => {
  const key = `${USER_STATE_QUARANTINE_KEY}:preserved:2`;
  const raw = '{unreadable quarantine';
  const backend = memoryBackend({ [key]: raw });
  let fail = true;
  const store = createUserStateStore({
    ...backend,
    getItem: async requested => {
      if (fail && requested === key) throw new Error('quarantine copy unavailable');
      return backend.getItem(requested);
    },
  });
  const barrier = createPersistenceBarrier();
  const failed = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(failed.status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.strictEqual(await barrier.run(() => store.save(freshState)), false);
  assert.strictEqual(backend.values.get(key), raw);
  fail = false;
  const retried = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(retried.status, 'unreadable');
  assert.strictEqual(backend.values.get(key), raw);
  assert.strictEqual(backend.values.has(USER_STATE_KEY), false);
});

for (const failure of ['write', 'marker-removal'] as const) {
  test(`pending reset ${failure} failure blocks hydration and later edits until retry`, async () => {
    const previous = { ...freshState, onboardingComplete: true };
    const backend = memoryBackend();
    const setup = createUserStateStore(backend);
    await setup.save(previous, 'owner-a');
    await setup.prepareAccountReset(freshState);
    const original = backend.values.get(USER_STATE_KEY);
    const marker = backend.values.get(ACCOUNT_RESET_PENDING_KEY);
    let fail = true;
    const failing = {
      ...backend,
      setItem: async (key: string, value: string) => {
        if (fail && failure === 'write' && key === USER_STATE_KEY) throw new Error('reset write unavailable');
        await backend.setItem(key, value);
      },
      removeItem: async (key: string) => {
        if (fail && failure === 'marker-removal' && key === ACCOUNT_RESET_PENDING_KEY) throw new Error('marker removal unavailable');
        await backend.removeItem(key);
      },
    };
    const store = createUserStateStore(failing);
    const barrier = createPersistenceBarrier();
    const failed = await hydrateUserStateForApp(() => store.load(), barrier);
    assert.strictEqual(failed.status, 'unreadable', 'startup must show the retry/support boundary');
    assert.strictEqual(barrier.hasLoadSucceeded(), false);
    assert.strictEqual(backend.values.get(ACCOUNT_RESET_PENDING_KEY), marker);
    if (failure === 'write') assert.strictEqual(backend.values.get(USER_STATE_KEY), original);
    const savedAfterFailure = backend.values.get(USER_STATE_KEY);
    assert.strictEqual(await barrier.run(() => store.save(previous, 'owner-a')), false);
    assert.strictEqual(backend.values.get(USER_STATE_KEY), savedAfterFailure);
    fail = false;
    const retried = await hydrateUserStateForApp(() => store.load(), barrier);
    assert.deepStrictEqual(retried, { status: 'loaded', loaded: { state: freshState, ownerId: null } });
    assert.strictEqual(backend.values.has(ACCOUNT_RESET_PENDING_KEY), false);
    assert.strictEqual(await barrier.run(() => store.save(previous, null)), true);
    const restarted = await createUserStateStore(backend).load();
    assert.deepStrictEqual(restarted, { state: previous, ownerId: null });
  });
}

test('a failed first storage read at launch shows the unreadable boundary, not a silent empty state', async () => {
  const backend = memoryBackend();
  await createUserStateStore(backend).save({ ...freshState, onboardingComplete: true }, 'owner-a');
  const saved = backend.values.get(USER_STATE_KEY);
  let reads = 0;
  const store = createUserStateStore({
    ...backend,
    getItem: async (key: string) => {
      if (reads++ === 0) throw new Error('storage unavailable');
      return backend.getItem(key);
    },
  });
  const barrier = createPersistenceBarrier();

  const result = await hydrateUserStateForApp(() => store.load(), barrier);

  assert.strictEqual(result.status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.strictEqual(await barrier.run(() => store.save(freshState)), false);
  assert.strictEqual(backend.values.get(USER_STATE_KEY), saved);
});

test('a pending local recovery at launch shows the unreadable boundary, not a silent empty state', async () => {
  const backend = memoryBackend({ [LOCAL_RECOVERY_PENDING_KEY]: 'marker' });
  const barrier = createPersistenceBarrier();

  const result = await hydrateUserStateForApp(() => createUserStateStore(backend).load(), barrier);

  assert.strictEqual(result.status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
});

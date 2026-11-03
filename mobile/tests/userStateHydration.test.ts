import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';
import { UserState } from '../src/shared/types';
import {
  createUserStateStore,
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

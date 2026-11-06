import { createUserStateStore, UnreadableUserStateError, USER_STATE_KEY, USER_STATE_QUARANTINE_KEY } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function memoryBackend(initialState: string) {
  const items = new Map<string, string>([[USER_STATE_KEY, initialState]]);
  return {
    items,
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => { items.set(key, value); },
    getAllKeys: async () => [...items.keys()],
    removeItem: async (key: string) => { items.delete(key); },
  };
}

test('invalid rating-prompted version is quarantined', async () => {
  const raw = JSON.stringify({
    version: 2,
    ownerId: null,
    state: { sessions: [], onboardingComplete: true, preferences: { ratingPromptedVersion: 42 } },
  });
  const backend = memoryBackend(raw);
  const store = createUserStateStore(backend);

  await assert.rejects(() => store.load(), UnreadableUserStateError);
  assert.strictEqual(backend.items.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('persisted rating-prompted app version loads', async () => {
  const raw = JSON.stringify({
    version: 2,
    ownerId: 'user-a',
    state: { sessions: [], onboardingComplete: true, preferences: { ratingPromptedVersion: '1.0.0' } },
  });
  const store = createUserStateStore(memoryBackend(raw));

  const loaded = await store.load();
  assert.strictEqual(loaded?.state.preferences?.ratingPromptedVersion, '1.0.0');
});

test('older persisted preferences without a rating-prompted version still load', async () => {
  const raw = JSON.stringify({
    version: 1,
    ownerId: 'user-a',
    state: { sessions: [], onboardingComplete: true, preferences: { ratingPrompted: true, ratingPromptedAt: 123 } },
  });
  const store = createUserStateStore(memoryBackend(raw));

  const loaded = await store.load();
  assert.strictEqual(loaded?.ownerId, 'user-a');
  assert.strictEqual(loaded?.state.preferences?.ratingPromptedAt, 123);
});

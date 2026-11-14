import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  USER_STATE_KEY,
} from '../src/storage/userStateStore';
import type { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const state = {
  sessions: [],
  onboardingComplete: true,
  preferences: { focusGoal: 'account-a' },
} as UserState;
const raw = JSON.stringify({ version: 2, ownerId: 'account-a', state });
const fresh = { sessions: [], onboardingComplete: false } as never;

function marker() {
  return JSON.stringify({
    version: 1,
    status: 'pending',
    freshState: fresh,
    deletesAccount: false,
  });
}

test('load completes a pending sign-out reset and reports it', async () => {
  const values = new Map<string, string>([
    [USER_STATE_KEY, raw],
    [ACCOUNT_RESET_PENDING_KEY, marker()],
  ]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
  const store = createUserStateStore(backend, {});

  const loaded = await store.load();

  assert.strictEqual(loaded?.ownerId, null);
  assert.strictEqual(loaded?.completedReset, true);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

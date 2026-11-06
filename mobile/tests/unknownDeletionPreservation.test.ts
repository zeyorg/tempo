import { ACCOUNT_RESET_PENDING_KEY, createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('malformed explicit deletion marker preserves stored bytes during load, save, and recovery reset', async () => {
  const initial: Record<string, string> = {
    [USER_STATE_KEY]: '{"version":2,"ownerId":"account-a","state":{"sessions":[],"onboardingComplete":true}}',
    [ACCOUNT_RESET_PENDING_KEY]: '{"version":1,"status":"pending","deletesAccount":true,"freshState":null}',
    [LEGACY_BACKUP_KEY]: 'legacy bytes',
    tempo_user_state_quarantine: 'quarantine bytes',
    tempo_active_rep: 'rep bytes',
  };
  const values = new Map(Object.entries(initial));
  const store = createUserStateStore({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load());
  await assert.rejects(store.save({ sessions: [], onboardingComplete: false } as never));
  await assert.rejects(store.clearForRecovery(async () => { values.delete('tempo_active_rep'); }));
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('unconfirmed deletion on restart preserves stored data and refuses ordinary saves', async () => {
  const oldState = { sessions: [], onboardingComplete: true };
  const freshState = { sessions: [], onboardingComplete: false };
  const initial: Record<string, string> = {
    [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: 'account-b', state: oldState }),
    [ACCOUNT_RESET_PENDING_KEY]: JSON.stringify({ version: 1, status: 'pending', freshState, deletesAccount: true, deletedOwnerId: 'account-a' }),
    [LEGACY_BACKUP_KEY]: 'legacy bytes',
    tempo_user_state_quarantine: 'quarantine bytes',
    tempo_active_rep: 'rep bytes',
  };
  const values = new Map(Object.entries(initial));
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createUserStateStore(backend);
  await assert.rejects(store.load());
  await assert.rejects(store.save(freshState, 'account-b'));
  let repCleared = false;
  await assert.rejects(store.clearForRecovery(async () => { repCleared = true; values.delete('tempo_active_rep'); }));
  assert.strictEqual(repCleared, false);
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

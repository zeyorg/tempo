import { createUserStateStore, USER_STATE_KEY, USER_STATE_QUARANTINE_KEY } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('recovery storage reports partial failure and preserves the recovery copy', async () => {
  const values = new Map([[USER_STATE_KEY, 'primary'], [USER_STATE_QUARANTINE_KEY, 'recovery copy'], ['tempo_active_rep', 'rep']]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    // Simulates a removal that landed but reported failure. Recovery must surface it
    // and keep the verified archive; the primary itself is already gone.
    removeItem: async (key: string) => {
      if (key === USER_STATE_KEY) {
        values.delete(key);
        throw new Error('synthetic removal failure');
      }
      values.delete(key);
    },
  };
  const store = createUserStateStore(backend);
  await assert.rejects(store.clearForRecovery(async () => { values.delete('tempo_active_rep'); }), /synthetic removal failure/);
  assert.strictEqual(values.has(USER_STATE_KEY), false);
  assert.strictEqual(values.get('tempo_user_state_archive:preserved:1'), 'recovery copy');
});

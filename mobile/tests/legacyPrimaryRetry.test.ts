import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('retry after failed replacement reuses the readable backup at its original time', async () => {
  const now = Date.now;
  let time = 300;
  Date.now = () => time++;
  try {
    const legacy = { sessions: [{ id: 'old' }] as never[], onboardingComplete: true };
    const account = { sessions: [] as never[], onboardingComplete: true };
    const original = JSON.stringify({ version: 1, state: legacy });
    const items = new Map([[USER_STATE_KEY, original]]);
    let fail = true;
    const backend = {
      getItem: async (key: string) => items.get(key) ?? null,
      getAllKeys: async () => [...items.keys()],
      setItem: async (key: string, value: string) => {
        if (key === USER_STATE_KEY && fail) { fail = false; throw new Error('primary write failed'); }
        items.set(key, value);
      },
      removeItem: async (key: string) => { items.delete(key); },
    };
    await assert.rejects(() => createUserStateStore(backend).save(account, 'user-a'), /primary write failed/);
    const backup = items.get(LEGACY_BACKUP_KEY);
    assert.ok(backup);
    assert.strictEqual(items.get(USER_STATE_KEY), original);
    await createUserStateStore(backend).save(account, 'user-a');
    assert.strictEqual(items.get(LEGACY_BACKUP_KEY), backup);
    assert.strictEqual(items.size, 2);
    assert.strictEqual(JSON.parse(items.get(USER_STATE_KEY)!).ownerId, 'user-a');
  } finally { Date.now = now; }
});

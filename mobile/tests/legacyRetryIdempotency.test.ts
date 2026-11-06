import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const legacy = { sessions: [{ id: 'old', startTime: 1, endTime: 2 }] as never[], onboardingComplete: true };
const account = { sessions: [] as never[], onboardingComplete: true };

test('advancing-clock replacement succeeds and retries retain one hidden copy and all distinct metadata', async () => {
  const now = Date.now;
  let clock = 100;
  Date.now = () => clock++;
  try {
    const original = JSON.stringify({ version: 1, state: legacy });
    const primary = JSON.stringify({ version: 1, status: 'kept', ownerId: 'other', savedAt: 1, missingReps: 0, missingNotes: 0, legacy });
    const prior = JSON.stringify({ version: 1, status: 'kept', ownerId: 'user-a', savedAt: 2, missingReps: 0, missingNotes: 0, legacy });
    const oldKey = `${LEGACY_BACKUP_KEY}:preserved:3`;
    const items = new Map([[USER_STATE_KEY, original], [LEGACY_BACKUP_KEY, primary], [oldKey, prior]]);
    const backend = {
      getItem: async (key: string) => items.get(key) ?? null,
      getAllKeys: async () => [...items.keys()],
      setItem: async (key: string, value: string) => { items.set(key, value); },
      removeItem: async (key: string) => { items.delete(key); },
    };
    let firstSave = new Map<string, string>();
    for (let i = 0; i < 4; i++) {
      await createUserStateStore(backend).save(account, 'user-a');
      if (i === 0) firstSave = new Map(items);
      else assert.deepStrictEqual(items, firstSave);
    }
    assert.strictEqual(JSON.parse(items.get(USER_STATE_KEY)!).ownerId, 'user-a');
    assert.strictEqual(items.get(LEGACY_BACKUP_KEY), primary);
    assert.strictEqual(items.get(oldKey), prior);
    assert.strictEqual(items.size, 4);
    const copy = JSON.parse(items.get(`${LEGACY_BACKUP_KEY}:preserved:4`)!);
    assert.deepStrictEqual([copy.ownerId, copy.status, copy.missingReps, copy.savedAt], ['user-a', 'pending', 1, 100]);
  } finally { Date.now = now; }
});

test('silent corruption remains preserved and retries do not multiply valid hidden copies', async () => {
  const now = Date.now;
  let clock = 200;
  Date.now = () => clock++;
  try {
    const original = JSON.stringify({ version: 1, state: legacy });
    const items = new Map([[USER_STATE_KEY, original]]);
    let corrupt = true;
    const backend = {
      getItem: async (key: string) => items.get(key) ?? null,
      getAllKeys: async () => [...items.keys()],
      setItem: async (key: string, value: string) => {
        if (key === LEGACY_BACKUP_KEY && corrupt) { corrupt = false; items.set(key, 'corrupt'); return; }
        items.set(key, value);
      },
      removeItem: async (key: string) => { items.delete(key); },
    };
    for (let i = 0; i < 4; i++) await assert.rejects(() => createUserStateStore(backend).save(account, 'user-a'));
    assert.strictEqual(items.get(USER_STATE_KEY), original);
    assert.strictEqual(items.get(LEGACY_BACKUP_KEY), 'corrupt');
    assert.strictEqual(items.size, 3);
    assert.strictEqual(JSON.parse(items.get(`${LEGACY_BACKUP_KEY}:preserved:1`)!).savedAt, 201);
  } finally { Date.now = now; }
});

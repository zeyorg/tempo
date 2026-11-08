// F-058: an old, unowned local cache is copied to a backup before an account overwrites it.
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const LEGACY_CACHE_KEY = 'tempo_user_state';
const BACKUP_KEY = 'tempo_legacy_local_backup';

function memoryBackend(options: { failWritesTo?: string } = {}) {
  const items = new Map<string, string>();
  return {
    items,
    async getItem(key: string) {
      return items.has(key) ? (items.get(key) as string) : null;
    },
    async setItem(key: string, value: string) {
      if (key === options.failWritesTo) throw new Error('disk full');
      items.set(key, value);
    },
    getAllKeys: async () => [...items.keys()],
    async removeItem(key: string) {
      items.delete(key);
    },
  };
}

const rep = (id: string) => ({ id, startTime: 1_000, endTime: 2_000 });
const state = (sessions: unknown[]) => ({ sessions, shutdownNotes: [], onboardingComplete: true });

// Version-1 caches had no owner field, so they load as 'legacy-unknown'.
function seedLegacyCache(backend: ReturnType<typeof memoryBackend>, sessions: unknown[]) {
  const raw = JSON.stringify({ version: 1, state: state(sessions) });
  backend.items.set(LEGACY_CACHE_KEY, raw);
  return raw;
}

test('an account save over an old unowned cache copies the old cache first and reports the copy', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  seedLegacyCache(backend, [rep('old-1')]);
  const created: Array<{ ownerId: string | null; status: string; legacy: { sessions: Array<{ id: string }> } }> = [];
  const store = createUserStateStore(backend, { onLegacyBackupCreated: (backup: unknown) => created.push(backup as never) });

  await store.save(state([rep('acct-1')]), 'user-a');

  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].ownerId, 'user-a');
  assert.strictEqual(created[0].status, 'pending');
  assert.deepStrictEqual(created[0].legacy.sessions.map(item => item.id), ['old-1']);
  assert.strictEqual(JSON.parse(backend.items.get(LEGACY_CACHE_KEY) as string).ownerId, 'user-a');
  assert.deepStrictEqual(JSON.parse(backend.items.get(BACKUP_KEY) as string).legacy.sessions.map((item: { id: string }) => item.id), ['old-1']);
});

test('if the old cache cannot be copied, the save fails and the old cache stays in place', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend({ failWritesTo: BACKUP_KEY });
  const legacyRaw = seedLegacyCache(backend, [rep('old-1')]);
  const store = createUserStateStore(backend);

  await assert.rejects(() => store.save(state([rep('acct-1')]), 'user-a'), /disk full/);
  assert.strictEqual(backend.items.get(LEGACY_CACHE_KEY), legacyRaw);
});

test('saves that do not replace an old cache make no copy', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  const created: unknown[] = [];
  const store = createUserStateStore(backend, { onLegacyBackupCreated: (backup: unknown) => created.push(backup) });

  await store.save(state([rep('a')]), 'user-a');
  await store.save(state([rep('b')]), 'user-b');
  await store.save(state([rep('c')]), 'user-b');

  assert.strictEqual(created.length, 0);
  assert.strictEqual(backend.items.has(BACKUP_KEY), false);
});

test('a copy whose items the account already has is kept without asking', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  seedLegacyCache(backend, [rep('same')]);
  const store = createUserStateStore(backend);

  await store.save(state([rep('same')]), 'user-a');

  const backup = JSON.parse(backend.items.get(BACKUP_KEY) as string);
  assert.strictEqual(backup.status, 'kept');
  assert.strictEqual(backup.missingReps, 0);
});

test('completing an account deletion preserves the old-cache copy of unknown ownership', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  seedLegacyCache(backend, [rep('old-1')]);
  const store = createUserStateStore(backend);
  await store.save(state([rep('acct-1')]), 'user-a');
  const backup = backend.items.get(BACKUP_KEY);
  assert.ok(backup);

  await store.prepareAccountReset(state([]), { deletesAccount: true, deletedOwnerId: 'user-a', operationId: 'del-test-operation' });
  await store.completeAccountDeletion(state([]), 'del-test-operation');

  assert.strictEqual(backend.items.get(BACKUP_KEY), backup);
});

test('the copy can be read, marked kept, and cleared, and a damaged copy reads as absent', async () => {
  const { createLegacyBackupStore } = require('../src/storage/legacyBackupStore');
  const backend = memoryBackend();
  const copies = createLegacyBackupStore(backend);

  await copies.saveReplacedCache({
    legacy: state([rep('old')]),
    ownerId: 'user-a',
    account: state([]),
    savedAt: 5,
  });
  assert.strictEqual((await copies.load()).status, 'pending');

  await copies.markKept();
  assert.strictEqual((await copies.load()).status, 'kept');

  await copies.clear();
  assert.strictEqual(await copies.load(), null);

  backend.items.set(BACKUP_KEY, '{not json');
  assert.strictEqual(await copies.load(), null);
});

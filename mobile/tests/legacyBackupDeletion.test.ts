// F-058: only a confirmed deletion may finish its local wipe on restart.
// An unconfirmed request preserves the old-cache copy, as does sign-out.
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const CACHE_KEY = 'tempo_user_state';
const BACKUP_KEY = 'tempo_legacy_local_backup';

function memoryBackend() {
  const items = new Map<string, string>();
  return {
    items,
    async getItem(key: string) {
      return items.has(key) ? (items.get(key) as string) : null;
    },
    async setItem(key: string, value: string) {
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

async function copyMadeDuringSignIn(backend: ReturnType<typeof memoryBackend>) {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  backend.items.set(CACHE_KEY, JSON.stringify({ version: 1, state: state([rep('old-1')]) }));
  await createUserStateStore(backend).save(state([rep('acct-1')]), 'user-a');
  assert.strictEqual(backend.items.has(BACKUP_KEY), true);
}

test('an unconfirmed deletion keeps the old-cache copy on restart', async () => {
  const { createUserStateStore, UnconfirmedAccountDeletionError } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  await copyMadeDuringSignIn(backend);
  await createUserStateStore(backend).prepareAccountReset(state([]), { deletesAccount: true, deletedOwnerId: 'user-a', operationId: 'del-test-operation' });
  const before = new Map(backend.items);

  await assert.rejects(createUserStateStore(backend).load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(backend.items, before);
});

test('a confirmed deletion preserves the exact old-cache copy when the local wipe finishes on next launch', async () => {
  const { createUserStateStore, ACCOUNT_RESET_PENDING_KEY } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  await copyMadeDuringSignIn(backend);
  await createUserStateStore(backend).prepareAccountReset(state([]), { deletesAccount: true, deletedOwnerId: 'user-a', operationId: 'del-test-operation' });
  const marker = JSON.parse(backend.items.get(ACCOUNT_RESET_PENDING_KEY)!);
  backend.items.set(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({ ...marker, deletionConfirmed: true }));

  const backup = backend.items.get(BACKUP_KEY);
  await createUserStateStore(backend).load();

  assert.strictEqual(backend.items.get(BACKUP_KEY), backup);
  assert.strictEqual(backend.items.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('confirmed deletion completion preserves exact backup bytes regardless of backup contents', async () => {
  const { createUserStateStore, ACCOUNT_RESET_PENDING_KEY } = require('../src/storage/userStateStore');
  for (const backup of ['{ malformed backup bytes', JSON.stringify({ version: 1, ownerId: 'other-account', legacy: state([rep('other')]) })]) {
    const backend = memoryBackend();
    await copyMadeDuringSignIn(backend);
    backend.items.set(BACKUP_KEY, backup);
    const store = createUserStateStore(backend);
    await store.prepareAccountReset(state([]), { deletesAccount: true, deletedOwnerId: 'user-a', operationId: 'del-test-operation' });
    await store.completeAccountDeletion(state([]), 'del-test-operation');
    assert.strictEqual(backend.items.get(BACKUP_KEY), backup);
    assert.strictEqual(backend.items.has(ACCOUNT_RESET_PENDING_KEY), false);
  }
});

test('an interrupted sign-out keeps the old-cache copy', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  await copyMadeDuringSignIn(backend);
  await createUserStateStore(backend).prepareAccountReset(state([]));

  await createUserStateStore(backend).load();

  assert.strictEqual(backend.items.has(BACKUP_KEY), true);
});

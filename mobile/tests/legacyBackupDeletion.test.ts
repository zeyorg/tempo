// F-058: an account deletion interrupted after its reset marker is written must still
// remove the old-cache copy when the local wipe finishes on the next launch. A sign-out
// interrupted the same way must keep the copy, so the user can still decide about it.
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

test('an interrupted account deletion removes the old-cache copy when the local wipe finishes on next launch', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  await copyMadeDuringSignIn(backend);
  await createUserStateStore(backend).prepareAccountReset(state([]), { deletesAccount: true });

  await createUserStateStore(backend).load();

  assert.strictEqual(backend.items.has(BACKUP_KEY), false);
});

test('an interrupted sign-out keeps the old-cache copy', async () => {
  const { createUserStateStore } = require('../src/storage/userStateStore');
  const backend = memoryBackend();
  await copyMadeDuringSignIn(backend);
  await createUserStateStore(backend).prepareAccountReset(state([]));

  await createUserStateStore(backend).load();

  assert.strictEqual(backend.items.has(BACKUP_KEY), true);
});

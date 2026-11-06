import { createUserStateStore, USER_STATE_KEY } from '../src/storage/userStateStore';
import { createLegacyBackupStore, LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import { listPreservedKeys, savePreservedCopy } from '../src/storage/preservedCopies';
import type { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function fixture() {
  const values = new Map<string, string>();
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const state = (id: string): UserState => ({ sessions: [{ id, startTime: 1, endTime: 2 } as never], shutdownNotes: [], onboardingComplete: true });
  async function replace(id: string) {
    values.set(USER_STATE_KEY, JSON.stringify({ version: 1, state: state(id) }));
    await createUserStateStore(backend).save(state('account'), 'user-a');
  }
  return { values, backend, replace };
}

function backupEntries(values: Map<string, string>) {
  return [...values.entries()].filter(([key]) => key === LEGACY_BACKUP_KEY || key.startsWith(`${LEGACY_BACKUP_KEY}:preserved:`));
}

test('a distinct existing backup does not block replacement, and both copies stay readable and preserved', async () => {
  const { values, backend, replace } = fixture();
  await replace('first');
  const first = values.get(LEGACY_BACKUP_KEY);
  await replace('second');
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), first);
  const entries = backupEntries(values);
  assert.deepStrictEqual(await listPreservedKeys(backend, LEGACY_BACKUP_KEY), entries.map(([key]) => key));
  assert.strictEqual(entries.length, 2);
  assert.deepStrictEqual(entries.map(([, raw]) => JSON.parse(raw).legacy.sessions[0].id).sort(), ['first', 'second']);
});

test('identical backup bytes do not create extra copies', async () => {
  const { values, backend } = fixture();
  const legacy: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true };
  const input = { legacy, ownerId: 'a', account: legacy, savedAt: 1 };
  const copies = createLegacyBackupStore(backend);
  await copies.saveReplacedCache(input);
  await copies.saveReplacedCache(input);
  assert.strictEqual(JSON.parse(values.get(LEGACY_BACKUP_KEY) as string).legacy.onboardingComplete, true);
  assert.strictEqual(backupEntries(values).length, 1);
});

test('identical legacy payload stores refreshed account metadata without replacing the old backup', async () => {
  const { values, backend } = fixture();
  const legacy: UserState = { sessions: [{ id: 'rep', startTime: 1, endTime: 2 } as never], shutdownNotes: [], onboardingComplete: true };
  const empty: UserState = { ...legacy, sessions: [] };
  const copies = createLegacyBackupStore(backend);
  await copies.saveReplacedCache({ legacy, ownerId: 'a', account: legacy, savedAt: 1 });
  assert.strictEqual(JSON.parse(values.get(LEGACY_BACKUP_KEY) as string).status, 'kept');
  const original = values.get(LEGACY_BACKUP_KEY);
  const returned = await copies.saveReplacedCache({ legacy, ownerId: 'b', account: empty, savedAt: 2 });
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), original);
  const entries = backupEntries(values);
  assert.strictEqual(entries.length, 2);
  const backup = JSON.parse(entries[1][1]);
  assert.deepStrictEqual([backup.status, backup.ownerId, backup.savedAt, backup.missingReps, backup.missingNotes], ['pending', 'b', 2, 1, 0]);
  assert.deepStrictEqual(returned, backup);
});

test('a reused preserved copy is rechecked before reporting preservation', async () => {
  const values = new Map([['test-existing', 'original bytes']]);
  let reads = 0;
  const backend = {
    getItem: async (key: string) => {
      const result = values.get(key) ?? null;
      if (key === 'test-existing' && ++reads === 1) values.set(key, 'replacement bytes');
      return result;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  await assert.rejects(savePreservedCopy(backend, 'test-existing', 'original bytes'), /verification failed/);
  assert.strictEqual(values.get('test-existing'), 'replacement bytes');
});

test('a failed reused-copy readback rejects without changing stored bytes', async () => {
  const values = new Map([['test-existing-read-error', 'original bytes']]);
  let reads = 0;
  const backend = {
    getItem: async (key: string) => {
      if (++reads === 2) throw new Error('readback failed');
      return values.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  await assert.rejects(savePreservedCopy(backend, 'test-existing-read-error', 'original bytes'), /readback failed/);
  assert.deepStrictEqual([...values.entries()], [['test-existing-read-error', 'original bytes']]);
});

test('concurrent preserved copies retain both distinct payloads', async () => {
  const values = new Map<string, string>();
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { await new Promise(resolve => setTimeout(resolve, 0)); values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const keys = await Promise.all([savePreservedCopy(backend, 'test-concurrent', 'first'), savePreservedCopy(backend, 'test-concurrent', 'second')]);
  assert.notStrictEqual(keys[0], keys[1]);
  assert.deepStrictEqual(keys.map(key => values.get(key)), ['first', 'second']);
});

test('concurrent legacy saves wait for verification and retain both metadata versions', async () => {
  const { values, backend } = fixture();
  const legacy: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true };
  let release!: () => void;
  let started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const writing = new Promise<void>(resolve => { started = resolve; });
  const setItem = backend.setItem;
  backend.setItem = async (key, value) => {
    if (key === LEGACY_BACKUP_KEY) { started(); await blocked; }
    await setItem(key, value);
  };
  const store = createLegacyBackupStore(backend);
  const first = store.saveReplacedCache({ legacy, account: legacy, ownerId: 'a', savedAt: 1 });
  await writing;
  let secondFinished = false;
  const second = store.saveReplacedCache({ legacy, account: legacy, ownerId: 'b', savedAt: 2 }).then(() => { secondFinished = true; });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(secondFinished, false);
  release();
  await Promise.all([first, second]);
  assert.deepStrictEqual(backupEntries(values).map(([, raw]) => JSON.parse(raw).ownerId), ['a', 'b']);
});

test('markKept waits for bulk delete and cannot recreate the primary', async () => {
  const { values, backend } = fixture();
  const legacy: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true };
  const store = createLegacyBackupStore(backend);
  await store.saveReplacedCache({ legacy, account: legacy, ownerId: 'a', savedAt: 1 });
  let release!: () => void;
  let entered!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const remove = backend.removeItem;
  backend.removeItem = async key => { entered(); await paused; await remove(key); };
  const deletion = store.clear();
  await started;
  let settled = false;
  const marking = store.markKept().then(() => { settled = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const early = settled;
  release();
  await Promise.all([deletion, marking]);
  assert.strictEqual(early, false);
  assert.strictEqual(values.has(LEGACY_BACKUP_KEY), false);
});

test('saveReplacedCache final read completes before a queued delete', async () => {
  const { backend } = fixture();
  const legacy: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true };
  const store = createLegacyBackupStore(backend);
  let reads = 0;
  let release!: () => void;
  let entered!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const get = backend.getItem;
  backend.getItem = async key => { if (key === LEGACY_BACKUP_KEY && ++reads === 2) { entered(); await paused; } return get(key); };
  const saving = store.saveReplacedCache({ legacy, account: legacy, ownerId: 'a', savedAt: 1 });
  await started;
  let deleted = false;
  const deletion = store.clear().then(() => { deleted = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const early = deleted;
  release();
  const [saved] = await Promise.all([saving, deletion]);
  assert.strictEqual(early, false);
  assert.strictEqual(saved.ownerId, 'a');
});

test('markKept leaves secondary copies intact but clear deletes every legacy copy', async () => {
  const { values, backend, replace } = fixture();
  await replace('first');
  await replace('second');
  const secondary = backupEntries(values).filter(([key]) => key !== LEGACY_BACKUP_KEY);
  assert.strictEqual(secondary.length, 1);
  const copies = createLegacyBackupStore(backend);
  await copies.markKept();
  assert.strictEqual(values.get(secondary[0][0]), secondary[0][1]);
  await copies.clear();
  assert.deepStrictEqual(backupEntries(values), []);
});

import { savePreservedCopy } from '../src/storage/preservedCopies';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function bulkFixture() {
  const primary = LEGACY_BACKUP_KEY;
  const values = new Map<string, string>([
    [primary, 'primary'], [`${primary}:preserved:1`, 'one'], [`${primary}:preserved:2`, 'two'],
    ['tempo_user_state', 'state'], ['tempo_user_state_quarantine', 'quarantine'],
    ['tempo_user_state_quarantine:preserved:1', 'quarantine copy'],
    ['tempo_user_state_archive', 'archive'], ['tempo_user_state_archive:preserved:1', 'archive copy'],
  ]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const Module = require('module');
  const original = Module._load;
  const path = require.resolve('../src/storage/index');
  const cached = require.cache[path];
  Module._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: backend };
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  try { delete require.cache[path]; storage = require(path); }
  finally { Module._load = original; if (cached) require.cache[path] = cached; else delete require.cache[path]; }
  return { primary, values, backend, storage };
}

test('bulk delete refuses a new copy after the reviewed snapshot', async () => {
  const { primary, values, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  values.set(`${primary}:preserved:3`, 'late different-owner bytes');
  const before = [...values];
  await assert.rejects(storage.deleteLegacyBackup(snapshot), /changed/i);
  assert.deepStrictEqual([...values], before);
});

test('bulk delete refuses an unreadable copy replaced after the reviewed snapshot', async () => {
  const { primary, values, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  values.set(`${primary}:preserved:1`, 'different unreadable bytes');
  const before = [...values];
  await assert.rejects(storage.deleteLegacyBackup(snapshot), /changed/i);
  assert.deepStrictEqual([...values], before);
});

test('bulk delete preserves every copy when snapshot verification cannot read one', async () => {
  const { primary, values, backend, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  const before = [...values];
  const get = backend.getItem;
  backend.getItem = async key => {
    if (key === `${primary}:preserved:1`) throw new Error('verification read failed');
    return get(key);
  };
  await assert.rejects(storage.deleteLegacyBackup(snapshot), /verification read failed/);
  assert.deepStrictEqual([...values], before);
});

test('queued bulk deletion refuses after the reviewing owner changes', async () => {
  const { values, backend, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  const before = [...values];
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const getAllKeys = backend.getAllKeys;
  backend.getAllKeys = async () => { started(); await paused; return getAllKeys(); };
  const held = storage.listLegacyCopies();
  await entered;
  let current = true;
  const deleting = storage.deleteLegacyBackup(snapshot, () => current);
  current = false;
  release();
  await held;
  await assert.rejects(deleting, /account changed/i);
  assert.deepStrictEqual([...values], before);
});

test('characterizes a dispatched removal completing after review owner changes', async () => {
  const { primary, values, backend, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const remove = backend.removeItem;
  backend.removeItem = async key => { started(); await paused; await remove(key); };
  let current = true;
  const deleting = storage.deleteLegacyBackup(snapshot, () => current);
  await entered;
  current = false;
  release();
  await assert.rejects(deleting, /account changed/i);
  assert.strictEqual(values.has(`${primary}:preserved:2`), false, 'the already-dispatched removal still completes');
  assert.strictEqual(values.get(`${primary}:preserved:1`), 'one');
  assert.strictEqual(values.get(primary), 'primary');
});

test('empty reviewed snapshot cannot report success after authority expires', async () => {
  const { values, storage } = bulkFixture();
  for (const key of [...values.keys()]) if (key.startsWith(LEGACY_BACKUP_KEY)) values.delete(key);
  const snapshot = await storage.listLegacyCopies();
  assert.deepStrictEqual(snapshot, []);
  await assert.rejects(storage.deleteLegacyBackup(snapshot, () => false), /account changed/i);
});

test('bulk delete accepts an unchanged reviewed snapshot', async () => {
  const { primary, values, storage } = bulkFixture();
  const snapshot = await storage.listLegacyCopies();
  await storage.deleteLegacyBackup(snapshot);
  assert.deepStrictEqual([...values.keys()].filter(key => key.startsWith(primary)), []);
});

test('bulk delete leaves look-alike keys outside the legacy copy family alone', async () => {
  const { primary, values, storage } = bulkFixture();
  const lookalikes = [`${primary}_extra`, `${primary}:preserved:`, `${primary}:preserved:1a`, `${primary}:preserved:-1`, `${primary}:preservedX`];
  for (const key of lookalikes) values.set(key, 'keep');
  await storage.deleteLegacyBackup();
  assert.deepStrictEqual(lookalikes.map(key => values.get(key)), lookalikes.map(() => 'keep'));
  assert.deepStrictEqual([...values.keys()].filter(key => key.startsWith(primary) && !lookalikes.includes(key)), []);
});

test('bulk delete preserves noncanonical numeric suffixes', async () => {
  const { primary, values, storage } = bulkFixture();
  const invalid = ['0', '01', '9007199254740993', '-1', '1.5', '1a'].map(suffix => `${primary}:preserved:${suffix}`);
  for (const key of invalid) values.set(key, 'keep');
  await storage.deleteLegacyBackup();
  assert.deepStrictEqual([...values.keys()].filter(key => key.startsWith(primary)), invalid);
  assert.deepStrictEqual(invalid.map(key => values.get(key)), invalid.map(() => 'keep'));
});

test('bulk delete removes every legacy copy and preserves unrelated storage families', async () => {
  const { primary, values, storage } = bulkFixture();
  const unrelated = [...values].filter(([key]) => !key.startsWith(primary));
  await storage.deleteLegacyBackup();
  assert.deepStrictEqual([...values].filter(([key]) => key.startsWith(primary)), []);
  assert.deepStrictEqual([...values], unrelated);
});

test('bulk delete propagates middle removal failure and keeps the primary readable', async () => {
  const { primary, values, backend, storage } = bulkFixture();
  const remove = backend.removeItem;
  backend.removeItem = async key => { if (key === `${primary}:preserved:1`) throw new Error('middle removal failed'); await remove(key); };
  await assert.rejects(storage.deleteLegacyBackup(), /middle removal failed/);
  assert.strictEqual(await backend.getItem(primary), 'primary');
  assert.strictEqual(values.has(`${primary}:preserved:2`), false);
});

test('a same-family save waits until bulk deletion finishes', async () => {
  const { primary, values, backend, storage } = bulkFixture();
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const remove = backend.removeItem;
  backend.removeItem = async key => { started(); await paused; await remove(key); };
  const deleting = storage.deleteLegacyBackup();
  await entered;
  let saved = false;
  const saving = savePreservedCopy(backend, primary, 'new').then(() => { saved = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const savedBeforeRelease = saved;
  release();
  await Promise.all([deleting, saving]);
  assert.strictEqual(savedBeforeRelease, false, 'save must wait for deletion');
  assert.strictEqual(values.get(primary), 'new');
});

test('bulk delete rejects a removal that silently leaves a copy', async () => {
  const { primary, backend, storage } = bulkFixture();
  const remove = backend.removeItem;
  backend.removeItem = async key => { if (key !== `${primary}:preserved:1`) await remove(key); };
  await assert.rejects(storage.deleteLegacyBackup(), /verification failed/);
  assert.strictEqual(await backend.getItem(primary), 'primary');
});

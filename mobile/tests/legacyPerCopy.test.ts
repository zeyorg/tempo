import { LEGACY_BACKUP_KEY, listLegacyCopies, deleteLegacyCopy, keepLegacyCopy, hasPendingLegacyCopy } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function fixture() {
  const primary = LEGACY_BACKUP_KEY;
  const backup = { version: 1, status: 'pending', ownerId: 'owner', savedAt: 10, missingReps: 1, missingNotes: 0, legacy: { sessions: [], onboardingComplete: true } };
  const values = new Map<string, string>();
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
  return { primary, backup, values, backend };
}

function storageFor(backend: ReturnType<typeof fixture>['backend']): typeof import('../src/storage/index') {
  const Module = require('module');
  const original = Module._load;
  const path = require.resolve('../src/storage/index');
  const cached = require.cache[path];
  Module._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: backend };
    return original.call(this, request, parent, isMain);
  };
  try { delete require.cache[path]; return require(path); }
  finally { Module._load = original; if (cached) require.cache[path] = cached; else delete require.cache[path]; }
}

for (const action of ['primary-keep', 'secondary-keep', 'secondary-delete'] as const) {
  test(`queued ${action} refuses when the review owner changes`, async () => {
    const { primary, backup, values, backend } = fixture();
    const key = action === 'primary-keep' ? primary : `${primary}:preserved:1`;
    const raw = JSON.stringify(backup);
    values.set(key, raw);
    const storage = storageFor(backend);
    const expected = JSON.parse(raw) as import('../src/storage/legacyBackupStore').LegacyBackup;
    let release!: () => void;
    let started!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    const getAllKeys = backend.getAllKeys;
    backend.getAllKeys = async () => { started(); await paused; return getAllKeys(); };
    const held = storage.listLegacyCopies();
    await entered;
    let current = true;
    const operation = action === 'primary-keep' ? storage.keepLegacyBackup(expected, () => current)
      : action === 'secondary-keep' ? storage.keepLegacyCopy(key, expected, () => current)
      : storage.deleteLegacyCopy(key, expected, () => current);
    current = false;
    release();
    await held;
    await assert.rejects(operation, /account changed/i);
    assert.strictEqual(values.get(key), raw);
  });
}

test('per-copy storage mutations refuse pending account deletion', async () => {
  const { primary, backup, values, backend } = fixture();
  const key = `${primary}:preserved:1`;
  const raw = JSON.stringify(backup);
  values.set(key, raw);
  const storage = storageFor(backend);
  const state = { sessions: [], onboardingComplete: false } as unknown as import('../src/shared/types').UserState;
  await storage.prepareLocalAccountReset(state, { deletesAccount: true, deletedOwnerId: 'owner', operationId: 'del-test-operation' });
  await assert.rejects(storage.keepLegacyCopy(key), storage.UnconfirmedAccountDeletionError);
  await assert.rejects(storage.deleteLegacyCopy(key), storage.UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(key), raw);
});

test('delete refuses primary, unknown and unreadable keys and preserves unrelated families', async () => {
  const { primary, backup, values, backend } = fixture();
  const key = `${primary}:preserved:1`;
  const other = `${primary}:preserved:4`;
  for (const k of [primary, key, other]) values.set(k, JSON.stringify(backup));
  for (const k of ['tempo_user_state', 'tempo_user_state_quarantine', 'tempo_user_state_archive']) values.set(k, k);
  const before = new Map(values);
  for (const k of [primary, `${primary}:preserved:99`, 'other']) {
    await assert.rejects(deleteLegacyCopy(backend, k));
    await assert.rejects(keepLegacyCopy(backend, k));
  }
  values.set(other, 'bad');
  await assert.rejects(keepLegacyCopy(backend, other));
  values.set(other, before.get(other)!);
  await deleteLegacyCopy(backend, key);
  before.delete(key);
  assert.deepStrictEqual(values, before);
});

test('per-copy mutations wait for a running bulk delete', async () => {
  for (const action of [keepLegacyCopy, deleteLegacyCopy]) {
    const { primary, backup, values, backend } = fixture();
    const key = `${primary}:preserved:1`;
    values.set(primary, JSON.stringify(backup));
    values.set(key, JSON.stringify(backup));
    const storage = storageFor(backend);
    let release!: () => void;
    let started!: () => void;
    const paused = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    const remove = backend.removeItem;
    backend.removeItem = async k => { started(); await paused; await remove(k); };
    const bulk = storage.deleteLegacyBackup();
    await entered;
    let settled = false;
    const operation = action(backend, key).then(() => { settled = true; }, () => { settled = true; });
    await new Promise(resolve => setTimeout(resolve, 10));
    const early = settled;
    release();
    await Promise.all([bulk, operation]);
    assert.strictEqual(early, false);
    assert.strictEqual(values.has(key), false);
  }
});

test('primary lists before canonical secondary while zero is ignored', async () => {
  const { primary, backup, values, backend } = fixture();
  values.set(`${primary}:preserved:0`, JSON.stringify(backup));
  values.set(primary, JSON.stringify(backup));
  assert.deepStrictEqual((await listLegacyCopies(backend, primary)).map(copy => copy.key), [primary]);
});

test('storage exports list, keep, delete and pending copy operations', async () => {
  const { primary, backup, values, backend } = fixture();
  const key = `${primary}:preserved:1`;
  values.set(key, JSON.stringify(backup));
  const storage = storageFor(backend);
  assert.strictEqual((await storage.listLegacyCopies())[0].key, key);
  assert.strictEqual(await storage.hasPendingLegacyCopy(), true);
  await storage.keepLegacyCopy(key);
  assert.strictEqual(await storage.hasPendingLegacyCopy(), false);
  await storage.deleteLegacyCopy(key);
  assert.strictEqual(values.has(key), false);
});

test('pending scan counts only readable pending copies', async () => {
  const { primary, backup, values, backend } = fixture();
  values.set(primary, JSON.stringify({ ...backup, status: 'kept' }));
  values.set(`${primary}:preserved:2`, 'bad');
  assert.strictEqual(await hasPendingLegacyCopy(backend), false);
  values.set(`${primary}:preserved:5`, JSON.stringify(backup));
  assert.strictEqual(await hasPendingLegacyCopy(backend), true);
});

test('failed readback after keep or delete throws and restores original bytes', async () => {
  for (const action of [keepLegacyCopy, deleteLegacyCopy]) {
    const { primary, backup, values, backend } = fixture();
    const key = `${primary}:preserved:1`;
    const raw = JSON.stringify(backup);
    values.set(key, raw);
    const get = backend.getItem;
    let reads = 0;
    backend.getItem = async k => { if (k === key && ++reads === 2) throw new Error('readback failed'); return get(k); };
    await assert.rejects(action(backend, key), /readback failed/);
    assert.strictEqual(values.get(key), raw);
  }
});

test('keep changes only status and verifies the exact written bytes', async () => {
  const { primary, backup, values, backend } = fixture();
  const key = `${primary}:preserved:1`;
  values.set(key, JSON.stringify({ ...backup, extra: 'preserve' }));
  let reads = 0;
  const get = backend.getItem;
  backend.getItem = async k => { reads++; return get(k); };
  await keepLegacyCopy(backend, key);
  assert.strictEqual(values.get(key), JSON.stringify({ ...backup, status: 'kept', extra: 'preserve' }));
  assert.ok(reads >= 2);
});

test('unreadable secondary is listed but cannot be deleted', async () => {
  const { primary, values, backend } = fixture();
  const key = `${primary}:preserved:3`;
  values.set(key, 'invalid');
  assert.strictEqual((await listLegacyCopies(backend, primary))[0].backup, null);
  await assert.rejects(() => deleteLegacyCopy(backend, key));
  assert.strictEqual(values.get(key), 'invalid');
});

test('noncanonical keys cannot be kept or deleted', async () => {
  const { primary, backup, values, backend } = fixture();
  const keys = ['0', '01', '9007199254740993', '-1', '1.5', '1a'].map(n => `${primary}:preserved:${n}`);
  const raw = JSON.stringify(backup);
  for (const key of keys) values.set(key, raw);
  assert.deepStrictEqual(await listLegacyCopies(backend, primary), []);
  for (const key of keys) {
    await assert.rejects(keepLegacyCopy(backend, key));
    await assert.rejects(deleteLegacyCopy(backend, key));
    assert.strictEqual(values.get(key), raw);
  }
});

test('rejected mutations that landed restore exact original bytes', async () => {
  for (const action of [keepLegacyCopy, deleteLegacyCopy]) {
    const { primary, backup, values, backend } = fixture();
    const key = `${primary}:preserved:1`;
    const raw = JSON.stringify(backup);
    values.set(key, raw);
    const set = backend.setItem;
    const remove = backend.removeItem;
    if (action === keepLegacyCopy) backend.setItem = async (k, v) => { await set(k, v); if (v !== raw) throw new Error('mutation failed'); };
    else backend.removeItem = async k => { await remove(k); throw new Error('mutation failed'); };
    await assert.rejects(action(backend, key), /mutation failed/);
    assert.strictEqual(values.get(key), raw);
  }
});

test('failed or incorrect restore exposes both errors after keep and delete', async () => {
  for (const action of [keepLegacyCopy, deleteLegacyCopy]) for (const mode of ['reject', 'wrong']) {
    const { primary, backup, values, backend } = fixture();
    const key = `${primary}:preserved:1`;
    const raw = JSON.stringify(backup);
    values.set(key, raw);
    const set = backend.setItem;
    const get = backend.getItem;
    let restoring = false;
    backend.getItem = async k => restoring && mode === 'wrong' ? 'corrupt' : get(k);
    backend.setItem = async (k, v) => {
      if (v === raw) { restoring = true; if (mode === 'reject') throw new Error('restore failed'); }
      await set(k, v);
    };
    const remove = backend.removeItem;
    if (action === keepLegacyCopy) {
      backend.setItem = async (k, v) => {
        if (v === raw) { restoring = true; if (mode === 'reject') throw new Error('restore failed'); await set(k, v); }
        else { await set(k, v); throw new Error('mutation failed'); }
      };
    } else backend.removeItem = async k => { await remove(k); throw new Error('mutation failed'); };
    await assert.rejects(action(backend, key), (error: any) => {
      assert.ok(String(error).includes('restore'));
      assert.ok(error.errors?.some((item: unknown) => String(item).includes('mutation failed')));
      assert.ok(error.errors?.some((item: unknown) => String(item).includes('restore')));
      return true;
    });
  }
});

test('legacy copies list primary first and numbered copies across gaps', async () => {
  const { primary, backup, values, backend } = fixture();
  for (const key of [`${primary}:preserved:9`, primary, `${primary}:preserved:2`]) values.set(key, JSON.stringify(backup));
  const copies = await listLegacyCopies(backend, primary);
  assert.deepStrictEqual(copies.map(copy => [copy.key, copy.index]), [[primary, 0], [`${primary}:preserved:2`, 2], [`${primary}:preserved:9`, 9]]);
});

export {};
const pendingBackupModule = require('module');
declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('production backup actions preserve the recovery copy while deletion is unconfirmed', async () => {
  const backupKey = 'tempo_legacy_local_backup';
  const markerKey = 'tempo_account_reset_pending';
  const backup = JSON.stringify({ version: 1, status: 'pending', ownerId: 'owner', savedAt: 1, missingReps: 0, missingNotes: 0, legacy: { sessions: [], onboardingComplete: true } });
  const values = new Map<string, string>([[backupKey, backup]]);
  const fake = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const original = pendingBackupModule._load;
  const modulePath = require.resolve('../src/storage/index');
  const cached = require.cache[modulePath];
  pendingBackupModule._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fake };
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  try { delete require.cache[modulePath]; storage = require(modulePath); }
  finally { pendingBackupModule._load = original; if (cached) require.cache[modulePath] = cached; else delete require.cache[modulePath]; }
  const state = { sessions: [], onboardingComplete: false } as unknown as import('../src/shared/types').UserState;
  await storage.prepareLocalAccountReset(state, { deletesAccount: true, deletedOwnerId: 'owner', operationId: 'del-test-operation' });
  const marker = values.get(markerKey);
  await assert.rejects(storage.keepLegacyBackup(), storage.UnconfirmedAccountDeletionError);
  await assert.rejects(storage.deleteLegacyBackup(), storage.UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(backupKey), backup);
  assert.strictEqual(values.get(markerKey), marker);
  const confirmed = JSON.stringify({ version: 1, status: 'pending', freshState: state, deletesAccount: true, deletedOwnerId: 'owner', deletionConfirmed: true });
  values.set(markerKey, confirmed);
  await assert.rejects(storage.keepLegacyBackup(), storage.UnconfirmedAccountDeletionError);
  await assert.rejects(storage.deleteLegacyBackup(), storage.UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(backupKey), backup);
  assert.strictEqual(values.get(markerKey), confirmed);
});

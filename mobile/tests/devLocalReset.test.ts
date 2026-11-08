declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');
declare const require: (id: string) => unknown;

type DevLocalResetDeps = {
  isDevBuild: boolean;
  isWeb: boolean;
  cancelScheduledReminders: () => Promise<unknown>;
  listStorageKeys: () => Promise<readonly string[]>;
  removeStorageKeys: (keys: readonly string[]) => Promise<void>;
  reloadApp: () => void;
  onWarning?: (message: string, error: unknown) => void;
};

type DevLocalResetModule = {
  resetLocalDataForDev: (deps: DevLocalResetDeps) => Promise<boolean>;
  selectTempoStorageKeys: (keys: readonly string[]) => string[];
};

test('local reset is a no-op outside native development builds', async () => {
  const { resetLocalDataForDev } = require('../src/shared/lib/devLocalReset') as DevLocalResetModule;

  for (const flags of [
    { isDevBuild: false, isWeb: false },
    { isDevBuild: true, isWeb: true },
  ]) {
    const calls: string[] = [];
    const result = await resetLocalDataForDev({
      ...flags,
      cancelScheduledReminders: async () => { calls.push('cancel'); },
      listStorageKeys: async () => { calls.push('list'); return []; },
      removeStorageKeys: async () => { calls.push('remove'); },
      reloadApp: () => { calls.push('reload'); },
    });

    assert.strictEqual(result, false);
    assert.deepStrictEqual(calls, []);
  }
});

test('storage selection keeps only keys with the Tempo prefix', () => {
  const { selectTempoStorageKeys } = require('../src/shared/lib/devLocalReset') as DevLocalResetModule;

  assert.deepStrictEqual(
    selectTempoStorageKeys(['tempo_user_state', 'tempo_active_rep', 'posthog-test', 'expo-dev-launcher-recent']),
    ['tempo_user_state', 'tempo_active_rep'],
  );
});

test('local reset cancels reminders, removes only Tempo keys, then reloads', async () => {
  const { resetLocalDataForDev } = require('../src/shared/lib/devLocalReset') as DevLocalResetModule;
  const calls: string[] = [];
  let removedKeys: readonly string[] = [];

  const result = await resetLocalDataForDev({
    isDevBuild: true,
    isWeb: false,
    cancelScheduledReminders: async () => { calls.push('cancel'); },
    listStorageKeys: async () => {
      calls.push('list');
      return ['tempo_user_state', 'posthog-test', 'expo-dev-launcher-recent', 'tempo_active_rep'];
    },
    removeStorageKeys: async keys => { calls.push('remove'); removedKeys = keys; },
    reloadApp: () => { calls.push('reload'); },
  });

  assert.strictEqual(result, true);
  assert.deepStrictEqual(calls, ['cancel', 'list', 'remove', 'reload']);
  assert.deepStrictEqual(removedKeys, ['tempo_user_state', 'tempo_active_rep']);
});

test('local reset propagates storage removal failures without reloading', async () => {
  const { resetLocalDataForDev } = require('../src/shared/lib/devLocalReset') as DevLocalResetModule;
  const failure = new Error('storage removal failed');
  let reloadCount = 0;

  await assert.rejects(resetLocalDataForDev({
    isDevBuild: true,
    isWeb: false,
    cancelScheduledReminders: async () => undefined,
    listStorageKeys: async () => ['tempo_user_state'],
    removeStorageKeys: async () => { throw failure; },
    reloadApp: () => { reloadCount += 1; },
  }), (error: unknown) => error === failure);

  assert.strictEqual(reloadCount, 0);
});

test('local reset warns once when reminder cancellation fails, then continues', async () => {
  const { resetLocalDataForDev } = require('../src/shared/lib/devLocalReset') as DevLocalResetModule;
  const failure = new Error('reminder cancellation failed');
  const calls: string[] = [];
  const warnings: { message: string; error: unknown }[] = [];

  const result = await resetLocalDataForDev({
    isDevBuild: true,
    isWeb: false,
    cancelScheduledReminders: async () => { calls.push('cancel'); throw failure; },
    listStorageKeys: async () => { calls.push('list'); return ['tempo_user_state']; },
    removeStorageKeys: async keys => {
      calls.push('remove');
      assert.deepStrictEqual(keys, ['tempo_user_state']);
    },
    reloadApp: () => { calls.push('reload'); },
    onWarning: (message, error) => { warnings.push({ message, error }); },
  });

  assert.strictEqual(result, true);
  assert.deepStrictEqual(calls, ['cancel', 'list', 'remove', 'reload']);
  assert.strictEqual(warnings.length, 1);
  assert.ok(warnings[0].message.length > 0);
  assert.strictEqual(warnings[0].error, failure);
});

test('exported Tempo storage keys keep the reset prefix', () => {
  const stateKeys = require('../src/storage/userStateStore') as {
    USER_STATE_KEY: string;
    USER_STATE_QUARANTINE_KEY: string;
    ACCOUNT_RESET_PENDING_KEY: string;
  };
  const legacyKeys = require('../src/storage/legacyBackupStore') as { LEGACY_BACKUP_KEY: string };
  const consentKeys = require('../src/shared/constants/posthog') as { CONSENT_STORAGE_KEY: string };

  for (const key of [
    stateKeys.USER_STATE_KEY,
    stateKeys.USER_STATE_QUARANTINE_KEY,
    stateKeys.ACCOUNT_RESET_PENDING_KEY,
    legacyKeys.LEGACY_BACKUP_KEY,
    consentKeys.CONSENT_STORAGE_KEY,
  ]) {
    assert.ok(key.startsWith('tempo'), `${key} must use the Tempo storage prefix`);
  }
});

import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  USER_STATE_QUARANTINE_KEY,
  USER_STATE_KEY,
  UnreadableUserStateError,
} from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const state: UserState = {
  sessions: [],
  shutdownNotes: [],
  onboardingComplete: true,
};

function memoryBackend(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    backend: {
      getItem: async (key: string) => values.get(key) ?? null,
      setItem: async (key: string, value: string) => { values.set(key, value); },
      removeItem: async (key: string) => { values.delete(key); },
    },
  };
}

test('legacy ownerless account caches are explicitly quarantined', async () => {
  const { backend } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 1, state }),
  });
  const loaded = await createUserStateStore(backend).load();
  assert.strictEqual(loaded?.ownerId, 'legacy-unknown');
});

test('malformed JSON is quarantined without replacing the original payload', async () => {
  const raw = '{"sessions":';
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);

  await assert.rejects(store.load(), (error: Error) => error.name === 'UnreadableUserStateError');

  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('unsupported storage versions are quarantined without replacing the original payload', async () => {
  const raw = JSON.stringify({ version: 99, state });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });

  await assert.rejects(
    createUserStateStore(backend).load(),
    (error: Error & { reason?: string; quarantineCopied?: boolean }) => (
      error.name === 'UnreadableUserStateError' &&
      error.reason === 'unsupported-format' &&
      error.quarantineCopied === true
    ),
  );

  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('malformed nested preferences are quarantined before any save can replace the original', async () => {
  const raw = JSON.stringify({
    version: 2,
    state: { ...state, preferences: 'corrupt' },
    ownerId: 'account-a',
  });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);

  await assert.rejects(
    store.load(),
    (error: Error & { reason?: string }) => (
      error.name === 'UnreadableUserStateError' && error.reason === 'unsupported-format'
    ),
  );
  await assert.rejects(store.save(state, 'account-a'), /UnreadableUserStateError/);

  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('malformed nested session pause and parked-thought data is quarantined intact', async () => {
  for (const session of [
    { pauses: {} },
    { pauses: [{}] },
    { pauses: [{ type: 'urge', startTime: 'bad', durationSeconds: 30 }] },
    { parkedThoughts: {} },
    { parkedThoughts: [{}] },
  ]) {
    const raw = JSON.stringify({
      version: 2,
      state: { ...state, sessions: [session] },
      ownerId: 'account-a',
    });
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });

    await assert.rejects(createUserStateStore(backend).load(), /UnreadableUserStateError/);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('malformed scheduled-rep preference containers and entries are quarantined intact', async () => {
  for (const scheduledReps of ['corrupt', [{}]]) {
    const raw = JSON.stringify({
      version: 2,
      state: { ...state, preferences: { scheduledReps } },
      ownerId: 'account-a',
    });
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });

    await assert.rejects(createUserStateStore(backend).load(), /UnreadableUserStateError/);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('scheduled-rep weekdays outside the calendar range are quarantined intact', async () => {
  for (const daysOfWeek of [[7], [-1], [1.5]]) {
    const raw = JSON.stringify({
      version: 2,
      state: {
        ...state,
        preferences: {
          scheduledReps: [{
            id: 'schedule-a',
            hour: 9,
            minute: 0,
            daysOfWeek,
            durationMinutes: 25,
            enabled: true,
          }],
        },
      },
      ownerId: 'account-a',
    });
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });

    await assert.rejects(createUserStateStore(backend).load(), /UnreadableUserStateError/);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('scheduled-rep clock values outside integer clock ranges are quarantined intact', async () => {
  for (const [hour, minute] of [[24, 0], [-1, 0], [1.5, 0], [9, 60], [9, -1], [9, 0.5]]) {
    const raw = JSON.stringify({
      version: 2,
      state: {
        ...state,
        preferences: {
          scheduledReps: [{
            id: 'invalid-time',
            hour,
            minute,
            daysOfWeek: [1],
            durationMinutes: 25,
            enabled: true,
          }],
        },
      },
      ownerId: 'account-a',
    });
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });

    await assert.rejects(createUserStateStore(backend).load(), /UnreadableUserStateError/);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('scheduled reps accept Sunday and Saturday weekday indices', async () => {
  const raw = JSON.stringify({
    version: 2,
    state: {
      ...state,
      preferences: {
        scheduledReps: [{
          id: 'weekend',
          hour: 9,
          minute: 0,
          daysOfWeek: [0, 6],
          durationMinutes: 25,
          enabled: true,
        }],
      },
    },
    ownerId: 'account-a',
  });
  const { backend } = memoryBackend({ [USER_STATE_KEY]: raw });

  const loaded = await createUserStateStore(backend).load();
  assert.deepStrictEqual(loaded?.state.preferences?.scheduledReps?.[0].daysOfWeek, [0, 6]);
});

test('a direct save cannot overwrite an unreadable payload before recovery', async () => {
  const raw = '{';
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);

  await assert.rejects(store.save(state, 'account-a'), /UnreadableUserStateError/);

  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('missing, current, and pre-envelope legacy state keep their supported load behavior', async () => {
  const empty = memoryBackend();
  assert.strictEqual(await createUserStateStore(empty.backend).load(), null);

  const current = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
  });
  assert.deepStrictEqual(await createUserStateStore(current.backend).load(), {
    state,
    ownerId: 'account-a',
  });

  const legacy = memoryBackend({ [USER_STATE_KEY]: JSON.stringify(state) });
  assert.deepStrictEqual(await createUserStateStore(legacy.backend).load(), {
    state,
    ownerId: 'legacy-unknown',
  });
});

test('an explicitly local-only cache remains eligible for account adoption', async () => {
  const { backend } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 1, state, ownerId: null }),
  });
  const loaded = await createUserStateStore(backend).load();
  assert.strictEqual(loaded?.ownerId, null);
});

test('a prepared account reset suppresses stale data after an interrupted destructive action', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  const fresh = { ...state, sessions: [], onboardingComplete: false };
  await store.prepareAccountReset(fresh);

  const restarted = await createUserStateStore(backend).load();
  assert.deepStrictEqual(restarted, { state: fresh, ownerId: null });
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_KEY)!).state, fresh);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('cancelling a prepared reset preserves the prior account cache', async () => {
  const { backend } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  await store.prepareAccountReset({ ...state, onboardingComplete: false });
  await store.cancelAccountReset();

  const loaded = await store.load();
  assert.strictEqual(loaded?.ownerId, 'account-a');
  assert.deepStrictEqual(loaded?.state, state);
});

test('an unreadable primary is quarantined, not deleted, when a legacy reset marker is present', async () => {
  const unreadable = '{"version":2,"state":{"sessions":[';
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: unreadable,
    [ACCOUNT_RESET_PENDING_KEY]: 'not-json',
  });
  await assert.rejects(createUserStateStore(backend).load(), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), unreadable);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), unreadable);
});

test('successful reset completion leaves a fresh explicit local-only cache', async () => {
  const { backend } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  const fresh = { ...state, sessions: [] };
  await store.prepareAccountReset(fresh);
  await store.completeAccountReset(fresh);

  const loaded = await store.load();
  assert.strictEqual(loaded?.ownerId, null);
  assert.deepStrictEqual(loaded?.state, fresh);
});

test('a failed legacy reset-marker cleanup keeps both keys and never returns stale state', async () => {
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
    [ACCOUNT_RESET_PENDING_KEY]: 'pending',
  });
  const failingBackend = {
    ...backend,
    removeItem: async (key: string) => {
      if (key === USER_STATE_KEY) throw new Error('disk busy');
      values.delete(key);
    },
  };

  const loaded = await createUserStateStore(failingBackend).load();
  assert.strictEqual(loaded, null);
  assert.strictEqual(values.has(USER_STATE_KEY), true);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), true);
});

test('an interrupted sign-out restores its intended completed-onboarding state', async () => {
  const { backend } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  const signedOut = { ...state, sessions: [], onboardingComplete: true };
  await store.prepareAccountReset(signedOut);

  const loaded = await createUserStateStore(backend).load();
  assert.deepStrictEqual(loaded, { state: signedOut, ownerId: null });
});

test('a cancelled marker preserves old data even when marker removal fails', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore({
    ...backend,
    removeItem: async () => { throw new Error('disk busy'); },
  });
  await store.save(state, 'account-a');
  await store.prepareAccountReset({ ...state, sessions: [] });
  await store.cancelAccountReset();

  const loaded = await createUserStateStore(storeBackendWithFailedRemove(backend)).load();
  assert.deepStrictEqual(loaded, { state, ownerId: 'account-a' });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), true);
});

test('cancellation falls back to marker removal when cancelled-state overwrite fails', async () => {
  const { backend, values } = memoryBackend();
  const baseStore = createUserStateStore(backend);
  await baseStore.save(state, 'account-a');
  await baseStore.prepareAccountReset({ ...state, sessions: [] });
  const store = createUserStateStore({
    ...backend,
    setItem: async (key: string, value: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('write unavailable');
      await backend.setItem(key, value);
    },
  });

  await store.cancelAccountReset();
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.deepStrictEqual(await baseStore.load(), { state, ownerId: 'account-a' });
});

test('local recovery reset removes both user state and an account-reset marker', async () => {
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
    [ACCOUNT_RESET_PENDING_KEY]: 'pending',
    [USER_STATE_QUARANTINE_KEY]: '{ corrupt copy',
  });
  await createUserStateStore(backend).clearForRecovery();

  assert.strictEqual(values.has(USER_STATE_KEY), false);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.has(USER_STATE_QUARANTINE_KEY), false);
});

test('failed account-deletion backup cleanup retains the marker and retries on next load', async () => {
  const fresh = { ...state, onboardingComplete: false };
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
    [LEGACY_BACKUP_KEY]: JSON.stringify({
      version: 1,
      status: 'pending',
      ownerId: 'account-a',
      savedAt: 1,
      missingReps: 1,
      missingNotes: 0,
      legacy: { ...state, sessions: [{ id: 'old-rep', startTime: 1, endTime: 2 }] },
    }),
  });
  const failingBackend = {
    ...backend,
    removeItem: async (key: string) => {
      if (key === LEGACY_BACKUP_KEY) throw new Error('disk busy');
      values.delete(key);
    },
  };
  const store = createUserStateStore(failingBackend);
  await store.prepareAccountReset(fresh, { deletesAccount: true });

  await assert.rejects(store.completeAccountDeletion(fresh), /disk busy/);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), true);
  assert.strictEqual(values.has(LEGACY_BACKUP_KEY), true);

  const loaded = await createUserStateStore(backend).load();
  assert.deepStrictEqual(loaded, { state: fresh, ownerId: null });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.has(LEGACY_BACKUP_KEY), false);
});

function storeBackendWithFailedRemove(backend: ReturnType<typeof memoryBackend>['backend']) {
  return {
    ...backend,
    removeItem: async () => { throw new Error('disk busy'); },
  };
}

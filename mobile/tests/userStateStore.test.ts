import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  USER_STATE_QUARANTINE_KEY,
  USER_STATE_KEY,
  UnreadableUserStateError,
} from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import { profileToState, rowToSession } from '../src/supabase/mapper';
import { mergeState } from '../src/supabase/merge';
import { calculateSessionEfficiency } from '../src/shared/lib/analytics';
import { deriveLiveRepOutcome } from '../src/shared/lib/activeRepLifecycle';
import { buildRecoveredReturnPauses } from '../src/shared/lib/activeRepPersistence';
import { getUrgeCount, getValidPauseCount } from '../src/shared/lib/trainingMetrics';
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
      getAllKeys: async () => [...values.keys()],
      removeItem: async (key: string) => { values.delete(key); },
    },
  };
}

test('legacy background pauses survive load and save without becoming urge history', async () => {
  const legacyPause = {
    type: 'background',
    startTime: 1_700_000_000_000,
    durationSeconds: 95,
    reason: null,
  };
  const session = {
    id: 'legacy-background',
    type: 'Focus',
    mode: 'Intense',
    depth: 'Deep',
    startTime: legacyPause.startTime - 600_000,
    endTime: legacyPause.startTime + 600_000,
    durationSeconds: 600,
    targetDurationMinutes: 10,
    goal: 'Read',
    pauses: [legacyPause],
  };
  const raw = JSON.stringify({
    version: 2,
    state: { ...state, sessions: [session] },
    ownerId: 'account-a',
  });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  const loaded = await store.load();
  assert.ok(loaded);
  const loadedSession = loaded.state.sessions[0];

  assert.deepStrictEqual(loadedSession.pauses, [legacyPause]);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.has(USER_STATE_QUARANTINE_KEY), false);
  assert.strictEqual(getUrgeCount(loadedSession), 0);
  assert.strictEqual(getValidPauseCount(loadedSession), 0);
  assert.strictEqual(calculateSessionEfficiency(loadedSession), 100);
  assert.strictEqual(deriveLiveRepOutcome(loadedSession), 'completed');
  assert.deepStrictEqual(
    buildRecoveredReturnPauses(loadedSession.pauses ?? [], loadedSession.durationSeconds, 10, loadedSession.startTime),
    [legacyPause],
  );

  await store.save(loaded.state, loaded.ownerId);
  const saved = JSON.parse(values.get(USER_STATE_KEY)!);
  assert.deepStrictEqual(saved.state.sessions[0].pauses, [legacyPause]);
  assert.strictEqual(values.has(USER_STATE_QUARANTINE_KEY), false);
});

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

test('an unreadable primary and legacy marker are preserved without changing quarantine', async () => {
  const unreadable = '{"version":2,"state":{"sessions":[';
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: unreadable,
    [ACCOUNT_RESET_PENDING_KEY]: '1700000000000',
  });
  await assert.rejects(createUserStateStore(backend).load(), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), unreadable);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), undefined);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), '1700000000000');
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

test('an ambiguous legacy reset marker keeps both keys and never returns stale state', async () => {
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
    [ACCOUNT_RESET_PENDING_KEY]: '1700000000000',
  });
  const failingBackend = {
    ...backend,
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => {
      if (key === USER_STATE_KEY) throw new Error('disk busy');
      values.delete(key);
    },
  };

  const before = new Map(values);
  await assert.rejects(createUserStateStore(failingBackend).load(), UnreadableUserStateError);
  assert.deepStrictEqual(values, before);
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

test('local recovery reset preserves primary, legacy marker and quarantine when outcome is ambiguous', async () => {
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
    [ACCOUNT_RESET_PENDING_KEY]: '1700000000000',
    [USER_STATE_QUARANTINE_KEY]: '{ corrupt copy',
  });
  const before = new Map(values);
  await assert.rejects(createUserStateStore(backend).clearForRecovery(), UnreadableUserStateError);
  assert.deepStrictEqual(values, before);
});

test('account deletion preserves the legacy backup even if its removal would fail', async () => {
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
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => {
      if (key === LEGACY_BACKUP_KEY) throw new Error('disk busy');
      values.delete(key);
    },
  };
  const store = createUserStateStore(failingBackend);
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a' });
  const backup = values.get(LEGACY_BACKUP_KEY);

  await store.completeAccountDeletion(fresh);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), backup);
  assert.deepStrictEqual(await createUserStateStore(backend).load(), { state: fresh, ownerId: null });
});

test('account deletion preserves a normalization recovery copy with a matching owner', async () => {
  const raw = JSON.stringify({ version: 2, ownerId: 'account-a', state: { ...state, preferences: { trainingFrequency: null } } });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  await store.load();
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  const fresh = { ...state, onboardingComplete: false };
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a' });
  await store.completeAccountDeletion(fresh);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('account deletion preserves recovery copies with another or unknown owner', async () => {
  for (const raw of [
    JSON.stringify({ version: 2, ownerId: 'account-b', state }),
    JSON.stringify({ version: 2, ownerId: null, state }),
    JSON.stringify({ version: 99, ownerId: 'account-a', state }),
    '{ malformed',
  ]) {
    const { backend, values } = memoryBackend({
      [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: 'account-a', state }),
      [USER_STATE_QUARANTINE_KEY]: raw,
    });
    const store = createUserStateStore(backend);
    await store.load();
    const fresh = { ...state, onboardingComplete: false };
    await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a' });
    await store.completeAccountDeletion(fresh);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('account deletion does not request recovery-copy removal and remains loadable', async () => {
  const raw = JSON.stringify({ version: 2, ownerId: 'account-a', state });
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: raw,
    [USER_STATE_QUARANTINE_KEY]: raw,
  });
  const store = createUserStateStore({
    ...backend,
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => {
      if (key === USER_STATE_QUARANTINE_KEY) throw new Error('disk busy');
      await backend.removeItem(key);
    },
  });
  await store.load();
  const fresh = { ...state, onboardingComplete: false };
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a' });
  await store.completeAccountDeletion(fresh);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.deepStrictEqual(await createUserStateStore(backend).load(), { state: fresh, ownerId: null });
});

test('an unconfirmed deletion marker never deletes a recovery copy on restart', async () => {
  const raw = JSON.stringify({ version: 2, ownerId: 'account-a', state });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw, [USER_STATE_QUARANTINE_KEY]: raw });
  const store = createUserStateStore(backend);
  const fresh = { ...state, onboardingComplete: false };
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a' });
  await assert.rejects(createUserStateStore(backend).load(), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

function storeBackendWithFailedRemove(backend: ReturnType<typeof memoryBackend>['backend']) {
  return {
    ...backend,
    removeItem: async () => { throw new Error('disk busy'); },
  };
}

test('mapper -> merge -> v2 save/load accepts only known optional nulls and preserves original bytes', async () => {
  const profile = profileToState({
    onboarding_complete: true,
    preferences: { trainingFrequency: null },
  } as never);
  const session = rowToSession({
    id: 'returned-pause',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    goal: 'synthetic',
    start_time: 1_000,
    end_time: 31_000,
    client_updated_at: 31_000,
    duration_seconds: 30,
    pauses: [{
      type: 'urge',
      startTime: 1_000,
      durationSeconds: 30,
      returnedToFocusAtElapsedSeconds: null,
    }],
    parked_thoughts: [],
  } as never);
  const merged = mergeState(
    { sessions: [], onboardingComplete: false },
    { ...profile, sessions: [session] },
  );
  const { backend, values } = memoryBackend();
  await createUserStateStore(backend).save(merged, 'account-a');

  const raw = values.get(USER_STATE_KEY)!;
  const persisted = JSON.parse(raw);
  assert.strictEqual(persisted.version, 2);
  assert.strictEqual(persisted.ownerId, 'account-a');
  assert.strictEqual(persisted.state.preferences.trainingFrequency, null);
  assert.strictEqual(persisted.state.sessions[0].pauses[0].returnedToFocusAtElapsedSeconds, null);

  const loaded = await createUserStateStore(backend).load();

  assert.strictEqual(loaded?.ownerId, 'account-a');
  assert.strictEqual(loaded?.state.preferences?.trainingFrequency, undefined);
  assert.strictEqual(
    Object.prototype.hasOwnProperty.call(loaded?.state.preferences ?? {}, 'trainingFrequency'),
    false,
  );
  assert.strictEqual(loaded?.state.sessions[0]?.pauses?.[0]?.returnedToFocusAtElapsedSeconds, undefined);
  assert.strictEqual(merged.preferences?.trainingFrequency, null);
  assert.strictEqual(merged.sessions[0].pauses?.[0]?.returnedToFocusAtElapsedSeconds, null);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('unlisted optional nulls, required nulls, unknown versions, and invalid owners stay quarantined and block saves', async () => {
  const corruptPayloads = [
    { version: 99, state, ownerId: 'account-a' },
    { version: 2, state, ownerId: 7 },
    { version: 2, state: { ...state, onboardingComplete: null }, ownerId: 'account-a' },
    { version: 2, state: { ...state, preferences: { soundEnabled: null } }, ownerId: 'account-a' },
    { version: 2, state: { ...state, preferences: null }, ownerId: 'account-a' },
    { version: 2, state: { ...state, sessions: [{ pauses: null }] }, ownerId: 'account-a' },
  ];

  for (const payload of corruptPayloads) {
    const raw = JSON.stringify(payload);
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    const store = createUserStateStore(backend);

    await assert.rejects(
      store.load(),
      (error: Error & { reason?: string }) => (
        error.name === 'UnreadableUserStateError' && error.reason === 'unsupported-format'
      ),
    );
    await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }
});

test('root-state fallback refuses envelope markers but still accepts unwrapped legacy state', async () => {
  for (const markedState of [
    { ...state, version: 99 },
    { ...state, ownerId: 7 },
    { ...state, state: {} },
  ]) {
    const raw = JSON.stringify(markedState);
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    const store = createUserStateStore(backend);

    await assert.rejects(
      store.load(),
      (error: Error & { reason?: string }) => (
        error.name === 'UnreadableUserStateError' && error.reason === 'unsupported-format'
      ),
    );
    await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  }

  const legacy = memoryBackend({ [USER_STATE_KEY]: JSON.stringify(state) });
  assert.deepStrictEqual(await createUserStateStore(legacy.backend).load(), {
    state,
    ownerId: 'legacy-unknown',
  });
  assert.strictEqual(legacy.values.has(USER_STATE_QUARANTINE_KEY), false);
});

function rawStateWithLegacyOptionalNulls(): string {
  return JSON.stringify({
    version: 2,
    ownerId: 'account-a',
    state: {
      ...state,
      preferences: { trainingFrequency: null },
      sessions: [{
        pauses: [{
          type: 'urge',
          startTime: 1,
          durationSeconds: 2,
          returnedToFocusAtElapsedSeconds: null,
        }],
      }],
    },
  });
}

test('normalization preserves original bytes before load can trigger startup save', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  const loaded = await store.load();

  assert.strictEqual(loaded?.state.preferences?.trainingFrequency, undefined);
  assert.strictEqual(
    loaded?.state.sessions[0]?.pauses?.[0]?.returnedToFocusAtElapsedSeconds,
    undefined,
  );
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);

  await store.save(loaded!.state, loaded!.ownerId);
  const rewritten = JSON.parse(values.get(USER_STATE_KEY)!);
  assert.strictEqual(rewritten.state.preferences.trainingFrequency, undefined);
  assert.strictEqual(rewritten.state.sessions[0].pauses[0].returnedToFocusAtElapsedSeconds, undefined);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);

  const alreadyBacked = memoryBackend({
    [USER_STATE_KEY]: raw,
    [USER_STATE_QUARANTINE_KEY]: raw,
  });
  assert.ok(await createUserStateStore(alreadyBacked.backend).load());
  assert.strictEqual(alreadyBacked.values.get(USER_STATE_QUARANTINE_KEY), raw);

  const clean = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, state, ownerId: 'account-a' }),
  });
  assert.ok(await createUserStateStore(clean.backend).load());
  assert.strictEqual(clean.values.has(USER_STATE_QUARANTINE_KEY), false);
});

test('normalization fails closed when writing its original-byte backup fails', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const failingBackend = {
    ...backend,
    setItem: async (key: string, value: string) => {
      if (key === USER_STATE_QUARANTINE_KEY) throw new Error('backup write failed');
      await backend.setItem(key, value);
    },
  };
  const store = createUserStateStore(failingBackend);

  await assert.rejects(store.load(), UnreadableUserStateError);
  await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.has(USER_STATE_QUARANTINE_KEY), false);
});

test('normalization fails closed when its original-byte backup readback fails', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  let backupWritten = false;
  const failingBackend = {
    ...backend,
    setItem: async (key: string, value: string) => {
      await backend.setItem(key, value);
      if (key === USER_STATE_QUARANTINE_KEY) backupWritten = true;
    },
    getItem: async (key: string) => {
      // Fail the first quarantine read after the backup write, which is the readback, however many reads came before it.
      if (key === USER_STATE_QUARANTINE_KEY && backupWritten) {
        backupWritten = false;
        throw new Error('backup readback failed');
      }
      return backend.getItem(key);
    },
  };
  const store = createUserStateStore(failingBackend);

  await assert.rejects(store.load(), UnreadableUserStateError);
  await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('normalization does not overwrite a different existing quarantine backup', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const differentBackup = 'preserve the existing quarantine payload';
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: raw,
    [USER_STATE_QUARANTINE_KEY]: differentBackup,
  });
  const store = createUserStateStore(backend);

  await store.load();
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), differentBackup);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY + ':preserved:1'), raw);
});

test('unreadable storage diagnostics identify the first invalid schema field and its type', async () => {
  const envelope = (storedState: unknown) => ({ version: 2, state: storedState, ownerId: 'account-a' });
  const invalidPayloads: Array<[string, unknown, string]> = [
    ['missing sessions', envelope({ onboardingComplete: true }), 'state.sessions; type: missing'],
    ['null sessions', envelope({ ...state, sessions: null }), 'state.sessions; type: null'],
    ['null onboarding flag', envelope({ ...state, onboardingComplete: null }), 'state.onboardingComplete; type: null'],
    ['session failure precedes later preference failure', envelope({ ...state, sessions: [{ pauses: null }], preferences: { trainingDays: null } }), 'state.sessions.pauses; type: null'],
    ['null session pauses', envelope({ ...state, sessions: [{ pauses: null }] }), 'state.sessions.pauses; type: null'],
    ['unknown pause label', envelope({ ...state, sessions: [{ pauses: [{ type: 'background-like', startTime: 1, durationSeconds: 2 }] }] }), 'state.sessions.pauses.type; type: string'],
    ['null pause label', envelope({ ...state, sessions: [{ pauses: [{ type: null, startTime: 1, durationSeconds: 2 }] }] }), 'state.sessions.pauses.type; type: null'],
    ['non-string pause label', envelope({ ...state, sessions: [{ pauses: [{ type: 7, startTime: 1, durationSeconds: 2 }] }] }), 'state.sessions.pauses.type; type: number'],
    ['invalid pause field', envelope({ ...state, sessions: [{ pauses: [{ type: 'urge', startTime: null, durationSeconds: 1 }] }] }), 'state.sessions.pauses.startTime; type: null'],
    ['null parked thoughts', envelope({ ...state, sessions: [{ parkedThoughts: null }] }), 'state.sessions.parkedThoughts; type: null'],
    ['invalid parked-thought field', envelope({ ...state, sessions: [{ parkedThoughts: [{ text: 'private text', capturedAtSeconds: null }] }] }), 'state.sessions.parkedThoughts.capturedAtSeconds; type: null'],
    ['null preference boolean', envelope({ ...state, preferences: { soundEnabled: null } }), 'state.preferences.soundEnabled; type: null'],
    ['null preference string', envelope({ ...state, preferences: { trainingTime: null } }), 'state.preferences.trainingTime; type: null'],
    ['null preference number', envelope({ ...state, preferences: { seenLadderLevel: null } }), 'state.preferences.seenLadderLevel; type: null'],
    ['null preference string array', envelope({ ...state, preferences: { urgeCategories: null } }), 'state.preferences.urgeCategories; type: null'],
    ['null preference number array', envelope({ ...state, preferences: { trainingDays: null } }), 'state.preferences.trainingDays; type: null'],
    ['invalid scheduled-rep field', envelope({ ...state, preferences: { scheduledReps: [{}] } }), 'state.preferences.scheduledReps.id; type: missing'],
    ['invalid training-frequency history field', envelope({ ...state, preferences: { trainingFrequencyHistory: [{ effectiveFromWeekStart: null, targetDays: 3 }] } }), 'state.preferences.trainingFrequencyHistory.effectiveFromWeekStart; type: null'],
    ['invalid achievement map value', envelope({ ...state, preferences: { achievementUnlockedAt: { privateKey: 'privateValue' } } }), 'state.preferences.achievementUnlockedAt.<value>; type: string'],
    ['invalid custom ritual field', envelope({ ...state, preferences: { customRitualItems: [{ id: 'ritual-a', label: null }] } }), 'state.preferences.customRitualItems.label; type: null'],
    ['null sync metadata', envelope({ ...state, syncMetadata: null }), 'state.syncMetadata; type: null'],
    ['null sync timestamp', envelope({ ...state, syncMetadata: { tomorrowsTaskUpdatedAt: null } }), 'state.syncMetadata.tomorrowsTaskUpdatedAt; type: null'],
    ['invalid sync preference map value', envelope({ ...state, syncMetadata: { preferenceUpdatedAt: { privateKey: 'privateValue' } } }), 'state.syncMetadata.preferenceUpdatedAt.<value>; type: string'],
  ];

  for (const [name, payload, diagnostic] of invalidPayloads) {
    const raw = JSON.stringify(payload);
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    await assert.rejects(
      createUserStateStore(backend).load(),
      (error: Error & { reason?: string; quarantineCopied?: boolean }) => (
        error.name === 'UnreadableUserStateError' &&
        error.reason === 'unsupported-format' &&
        error.quarantineCopied === true &&
        error.message === `Saved local user state uses an unsupported format. [field: ${diagnostic}]`
      ),
      name,
    );
    assert.strictEqual(values.get(USER_STATE_KEY), raw, name);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw, name);
  }
});

test('envelope diagnostics hide values, preserve raw backups, and stay attached to denied saves', async () => {
  const envelopeCases: Array<[string, unknown, string]> = [
    ['unsupported envelope version', { version: 99, state, ownerId: 'account-a' }, 'version; type: unsupported'],
    ['wrong envelope version type', { version: 'version-secret', state, ownerId: 'account-a' }, 'version; type: string'],
    ['missing v2 state', { version: 2, ownerId: 'account-a' }, 'state; type: missing'],
    ['missing v2 owner', { version: 2, state }, 'ownerId; type: missing'],
    ['invalid v2 owner', { version: 2, state, ownerId: 7 }, 'ownerId; type: number'],
    ['object v2 owner', { version: 2, state, ownerId: { email: 'private-email-canary' } }, 'ownerId; type: object'],
    ['root version marker', { ...state, version: 99 }, 'version; type: unsupported'],
    ['root owner marker', { ...state, ownerId: 7 }, 'ownerId; type: number'],
    ['root state marker', { ...state, state: {} }, 'state; type: object'],
  ];

  for (const [name, payload, diagnostic] of envelopeCases) {
    const raw = JSON.stringify(payload);
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    await assert.rejects(
      createUserStateStore(backend).load(),
      (error: Error) => error.message === `Saved local user state uses an unsupported format. [field: ${diagnostic}]`,
      name,
    );
    assert.strictEqual(values.get(USER_STATE_KEY), raw, name);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw, name);
  }

  const nonFiniteRaw = '{"version":2,"ownerId":"account-a","state":{"sessions":[],"onboardingComplete":true,"preferences":{"trainingDays":[1e400]}}}';
  const nonFiniteStore = memoryBackend({ [USER_STATE_KEY]: nonFiniteRaw });
  await assert.rejects(
    createUserStateStore(nonFiniteStore.backend).load(),
    (error: Error) => error.message === 'Saved local user state uses an unsupported format. [field: state.preferences.trainingDays.<item>; type: non-finite]' &&
      !error.message.includes('1e400'),
  );
  assert.strictEqual(nonFiniteStore.values.get(USER_STATE_KEY), nonFiniteRaw);
  assert.strictEqual(nonFiniteStore.values.get(USER_STATE_QUARANTINE_KEY), nonFiniteRaw);

  const privateKey = 'private-key-canary';
  const privateValue = 'private-value-canary';
  const payload = {
    version: 2,
    ownerId: 'account-a',
    state: {
      ...state,
      preferences: { achievementUnlockedAt: { [privateKey]: privateValue } },
    },
  };
  const raw = JSON.stringify(payload);
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  let diagnosticMessage = '';
  await assert.rejects(store.load(), (error: Error & { quarantineCopied?: boolean }) => {
    diagnosticMessage = error.message;
    return error.name === 'UnreadableUserStateError' &&
      error.quarantineCopied === true &&
      diagnosticMessage === 'Saved local user state uses an unsupported format. [field: state.preferences.achievementUnlockedAt.<value>; type: string]' &&
      !diagnosticMessage.includes(privateKey) &&
      !diagnosticMessage.includes(privateValue) &&
      !diagnosticMessage.includes(raw);
  });

  await assert.rejects(store.save(state, 'account-a'), (error: Error) => (
    error.message === diagnosticMessage &&
    !error.message.includes(privateKey) &&
    !error.message.includes(privateValue) &&
    !error.message.includes(raw)
  ));
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);

  const quarantineOnly = memoryBackend({ [USER_STATE_QUARANTINE_KEY]: raw });
  const reloadedStore = createUserStateStore(quarantineOnly.backend);
  await assert.rejects(reloadedStore.load(), (error: Error & { quarantineCopied?: boolean }) => (
    error.name === 'UnreadableUserStateError' &&
    error.quarantineCopied === true &&
    error.message === diagnosticMessage
  ));
  await assert.rejects(reloadedStore.save(state, 'account-a'), (error: Error) => error.message === diagnosticMessage);
  assert.strictEqual(quarantineOnly.values.has(USER_STATE_KEY), false);
  assert.strictEqual(quarantineOnly.values.get(USER_STATE_QUARANTINE_KEY), raw);
});

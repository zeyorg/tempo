import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  diagnoseUserState,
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

test('diagnostic reads only and returns fixed categories without private data', async () => {
  const secret = 'private-identifier-and-value';
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: secret, state: { ...state, plannedReps: [{ id: secret }] } }),
    [USER_STATE_QUARANTINE_KEY]: secret,
    [ACCOUNT_RESET_PENDING_KEY]: secret,
  });
  const before = [...values];
  const result = await diagnoseUserState(backend);
  assert.deepStrictEqual(result, { primaryPresent: true, quarantinePresent: true, resetMarkerPresent: true, failures: ['stored-state', 'state.plannedReps'], failedFields: ['plannedReps[0]'], unknownTopLevelKeys: 0, failedSession: null });
  assert.deepStrictEqual([...values], before);
  assert.ok(!JSON.stringify(result).includes(secret));
});

test('diagnostic distinguishes base and session reference failures and malformed quarantine', async () => {
  const { backend, values } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: null, state: { ...state, onboardingComplete: 3, sessions: [{ planReference: { id: 'secret' } }] } }),
  });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failures, ['stored-state', 'state.sessions.planReference', 'state.base']);
  values.delete(USER_STATE_KEY);
  values.set(USER_STATE_QUARANTINE_KEY, '{private');
  assert.deepStrictEqual(await diagnoseUserState(backend), { primaryPresent: false, quarantinePresent: true, resetMarkerPresent: false, failures: ['malformed-json'], failedFields: [], unknownTopLevelKeys: 0, failedSession: null });
});

test('diagnostic identifies envelope failure without exposing owner', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: { secret: 'private' }, state }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failures, ['stored-state', 'envelope.ownerId']);
});

test('diagnostic baseline matching the app empty state passes validation', async () => {
  const baseline = { sessions: [], shutdownNotes: [], onboardingComplete: false };
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ version: 2, ownerId: null, state: baseline }) });
  assert.deepStrictEqual((await createUserStateStore(backend).load())?.state, baseline);
  assert.deepStrictEqual((await diagnoseUserState(backend)).failedFields, []);
});

test('diagnostic identifies an invalid sessions field', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: 42 }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failedFields, ['sessions']);
});

test('diagnostic identifies the first invalid array element', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: [null] }] }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failedFields, ['sessions[0]']);
});

test('diagnostic counts unknown keys without revealing their names', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, privateUnknownKey: true }) });
  const result = await diagnoseUserState(backend);
  assert.strictEqual(result.unknownTopLevelKeys, 1);
  assert.deepStrictEqual(result.failedFields, []);
  assert.ok(!JSON.stringify(result).includes('privateUnknownKey'));
});

test('diagnostic never reveals invalid field values', async () => {
  const sentinel = 'private-sentinel-value';
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: sentinel }) });
  const result = await diagnoseUserState(backend);
  assert.deepStrictEqual(result.failedFields, ['sessions']);
  assert.ok(!JSON.stringify(result).includes(sentinel));
});

test('diagnostic describes a failing pause using types only', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{}, { pauses: [{ type: 'urge', startTime: 1, durationSeconds: 2, pausedAtElapsedSeconds: null }] }] }) });
  const result = await diagnoseUserState(backend);
  assert.deepStrictEqual(result.failedSession, { index: 1, type: 'object', pauses: { type: 'array', failingEntryCount: 1, failingEntries: [{ index: 0, type: 'string', knownType: true, startTime: 'number', durationSeconds: 'number', pausedAtElapsedSeconds: 'null' }] } });
});

test('diagnostic describes a failing parked thought using types only', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ parkedThoughts: [{ text: 5, capturedAtSeconds: 1 }] }] }) });
  const result = await diagnoseUserState(backend);
  assert.deepStrictEqual(result.failedSession, { index: 0, type: 'object', parkedThoughts: { type: 'array', failingEntryCount: 1, failingEntries: [{ index: 0, text: 'number', capturedAtSeconds: 'number' }] } });
});

test('diagnostic reports no failed session for valid data', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: [{ type: 'valid', startTime: 1, durationSeconds: 2 }], parkedThoughts: [{ text: 'fake', capturedAtSeconds: 1 }] }] }) });
  assert.strictEqual((await diagnoseUserState(backend)).failedSession, null);
});

test('diagnostic hides sentinel values and unknown keys in failing entries', async () => {
  const sentinel = 'sentinel-private-value';
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: [{ type: sentinel, startTime: sentinel, durationSeconds: 1, category: sentinel, note: sentinel, [sentinel]: sentinel }], parkedThoughts: [{ text: sentinel, capturedAtSeconds: sentinel }] }] }) });
  const before = [...values];
  const result = await diagnoseUserState(backend);
  assert.ok(result.failedSession);
  assert.ok(!JSON.stringify(result).includes(sentinel));
  assert.deepStrictEqual([...values], before);
});

test('diagnostic caps failing entries and counts all invalid entries', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: Array.from({ length: 7 }, () => null), parkedThoughts: 'bad' }] }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failedSession, { index: 0, type: 'object', pauses: { type: 'array', failingEntryCount: 7, failingEntries: Array.from({ length: 5 }, (_, index) => ({ index })) }, parkedThoughts: { type: 'string' } });
});

test('diagnostic aggregates invalid pauses and reveals only approved type labels', async () => {
  const pauses = [
    { type: 'legacy', startTime: 1, durationSeconds: 2 },
    { type: 'legacy', startTime: 1, durationSeconds: 2 },
    { type: 'Private', startTime: 1, durationSeconds: 2 },
    { type: 'secret!value', startTime: 1, durationSeconds: 2 },
    { type: 'private\n', startTime: 1, durationSeconds: 2 },
    { type: 'abcdefghijklmnopqrstu', startTime: 1, durationSeconds: 2 },
    { type: 'urge', startTime: null, durationSeconds: 2 },
    { type: 'valid', startTime: 1, durationSeconds: 2 },
    null,
  ];
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: pauses.slice(0, 3) }, { pauses: pauses.slice(3) }] }) });
  const before = [...values];
  const result = await diagnoseUserState(backend);
  assert.deepStrictEqual(result.invalidPauses, { count: 8, typeLabels: ['legacy', 'redacted'], truncated: false });
  assert.deepStrictEqual([...values], before);
  for (const secret of ['Private', 'secret!value', 'abcdefghijklmnopqrstu', 'private\\n']) assert.ok(!JSON.stringify(result).includes(secret));
});

test('diagnostic caps distinct invalid pause type labels and counts all entries', async () => {
  const types = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'alpha'];
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [{ pauses: types.map(type => ({ type, startTime: 1, durationSeconds: 2 })) }] }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).invalidPauses, { count: 7, typeLabels: types.slice(0, 5), truncated: true });
});

test('diagnostic reports a non-object session without exposing its value', async () => {
  const { backend } = memoryBackend({ [USER_STATE_KEY]: JSON.stringify({ ...state, sessions: [null] }) });
  assert.deepStrictEqual((await diagnoseUserState(backend)).failedSession, { index: 0, type: 'null' });
});

test('legacy ownerless account caches are explicitly quarantined', async () => {
  const { backend } = memoryBackend({
    [USER_STATE_KEY]: JSON.stringify({ version: 1, state }),
  });
  const loaded = await createUserStateStore(backend).load();
  assert.strictEqual(loaded?.ownerId, 'legacy-unknown');
});

test('historical background pauses survive legacy and versioned load, save and reload with an existing quarantine', async () => {
  const pauses = [
    { type: 'background', startTime: 100, durationSeconds: 20, reason: null, extra: { retained: true } },
    { type: 'background', startTime: 200, durationSeconds: 30, reason: 'distraction' },
    { type: 'background', startTime: 300, durationSeconds: 40, reason: 'valid' },
    { type: 'background', startTime: 400, durationSeconds: 50 },
  ];
  const historical = { ...state, sessions: [{ pauses, outcome: 'completed' }] };
  for (const payload of [historical, { version: 1, state: historical }, { version: 2, ownerId: null, state: historical }]) {
    const raw = JSON.stringify(payload);
    const quarantine = 'existing protected copy';
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw, [USER_STATE_QUARANTINE_KEY]: quarantine });
    const store = createUserStateStore(backend);
    const loaded = await store.load();
    assert.deepStrictEqual(loaded?.state, historical);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    await store.save(loaded!.state, loaded!.ownerId);
    assert.deepStrictEqual((await createUserStateStore(backend).load())?.state, historical);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), quarantine);
  }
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
    { pauses: [{ type: 'unknown', startTime: 1, durationSeconds: 30 }] },
    { pauses: [{ type: 'background', startTime: 1, durationSeconds: 'bad' }] },
    { pauses: [{ type: 'background', startTime: 1, durationSeconds: 30, reason: 'unknown' }] },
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

test('invalid planned records and dated session references are quarantined without weakening legacy records', async () => {
  const invalidStates = [
    { ...state, plannedReps: [{ id: 'plan-a', dayKey: '2026-02-30', goal: 'Write', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1, updatedAt: 1 }] },
    { ...state, plannedReps: [{ id: 'plan-b', dayKey: '2026-10-27', time: '24:00', goal: 'Write', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1, updatedAt: 1 }] },
    { ...state, plannedReps: [
      { id: 'duplicate', dayKey: '2026-10-27', goal: 'Write', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1, updatedAt: 1 },
      { id: 'duplicate', dayKey: '2026-10-28', goal: 'Other', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1, updatedAt: 2 },
    ] },
    { ...state, sessions: [{ scheduledRepId: 'legacy-id', planReference: { kind: 'recurring', sourceId: 'schedule-a', occurrenceDayKey: '2026-02-30' } }] },
    { ...state, sessions: [{ planReference: { kind: 'weekly', sourceId: 'schedule-a', occurrenceDayKey: '2026-10-27' } }] },
  ];
  for (const invalidState of invalidStates) {
    const raw = JSON.stringify({ version: 2, state: invalidState, ownerId: 'account-a' });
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

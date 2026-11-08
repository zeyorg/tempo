import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  diagnoseUserState,
  USER_STATE_QUARANTINE_KEY,
  USER_STATE_ARCHIVE_KEY,
  USER_STATE_KEY,
  UnreadableUserStateError,
  UnconfirmedAccountDeletionError,
  UserStateCacheConflictError,
} from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import { profileToState, rowToSession } from '../src/supabase/mapper';
import { mergeState } from '../src/supabase/merge';
import { calculateSessionEfficiency } from '../src/shared/lib/analytics';
import { deriveLiveRepOutcome } from '../src/shared/lib/activeRepLifecycle';
import { buildRecoveredReturnPauses } from '../src/shared/lib/activeRepPersistence';
import { getUrgeCount, getValidPauseCount } from '../src/shared/lib/trainingMetrics';
import { UserState } from '../src/shared/types';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';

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

test('saving for another account keeps the superseded cache byte for byte before replacing it', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  const previous: UserState = { ...state, sessions: [{
    id: 'rep-1', type: 'Focus', mode: 'Intense', depth: 'Deep',
    startTime: 1_700_000_000_000, endTime: 1_700_000_120_000,
    durationSeconds: 120, targetDurationMinutes: 10, goal: 'Read', pauses: [],
  }] };
  await store.save(previous, 'owner-a');
  const previousRaw = values.get(USER_STATE_KEY)!;
  await store.save(state, 'owner-b');
  assert.strictEqual(values.get(USER_STATE_ARCHIVE_KEY), previousRaw);
  assert.strictEqual(JSON.parse(values.get(USER_STATE_KEY)!).ownerId, 'owner-b');
});

test('a failed copy of the superseded cache leaves the cache in place', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'owner-a');
  const before = values.get(USER_STATE_KEY);
  const failing = { ...backend, setItem: async (key: string, value: string) => {
    if (key === USER_STATE_ARCHIVE_KEY) throw new Error('copy write failed');
    values.set(key, value);
  } };
  await assert.rejects(createUserStateStore(failing).save(state, 'owner-b'), /copy write failed/);
  assert.strictEqual(values.get(USER_STATE_KEY), before);
  assert.strictEqual(values.has(USER_STATE_ARCHIVE_KEY), false);
});

test('a save that lands but reports failure is kept when another account replaces it', async () => {
  const { backend, values } = memoryBackend();
  await createUserStateStore(backend).save(state, 'owner-a');
  const landed = { ...state, preferences: { ...state.preferences, focusGoal: 'landed' } } as UserState;
  const reportsFailure = { ...backend, setItem: async (key: string, value: string) => {
    values.set(key, value);
    throw new Error('write result unknown');
  } };
  await assert.rejects(createUserStateStore(reportsFailure).save(landed, 'owner-a'), /write result unknown/);
  const landedRaw = values.get(USER_STATE_KEY)!;
  await createUserStateStore(backend).save(state, 'owner-b');
  assert.strictEqual(values.get(USER_STATE_ARCHIVE_KEY), landedRaw);
});

test('signing in keeps the unowned guest cache as a verified copy before replacing it', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  const guest = { ...state, preferences: { ...state.preferences, focusGoal: 'guest-only' } } as UserState;
  await store.save(guest, null);
  const guestRaw = values.get(USER_STATE_KEY)!;
  await store.save(state, 'owner-a');
  assert.strictEqual(values.get(USER_STATE_ARCHIVE_KEY), guestRaw);
  assert.strictEqual(JSON.parse(values.get(USER_STATE_KEY)!).ownerId, 'owner-a');
});

test('saves for the same account and for guest caches keep no superseded copy', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'owner-a');
  await store.save(state, 'owner-a');
  await store.save(state, null);
  assert.strictEqual(values.has(USER_STATE_ARCHIVE_KEY), false);
});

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

test('a recurring series start day survives a storage round trip and rejects an invalid day key', async () => {
  const rep = {
    id: 'series-start',
    hour: 9,
    minute: 0,
    daysOfWeek: [2],
    durationMinutes: 25,
    enabled: true,
    startsOnDayKey: '2026-10-27',
    weekdayStartsOn: { '2': '2026-11-03' },
  };
  const raw = JSON.stringify({
    version: 2,
    state: { ...state, preferences: { scheduledReps: [rep] } },
    ownerId: 'account-a',
  });
  const { backend } = memoryBackend({ [USER_STATE_KEY]: raw });
  const loaded = await createUserStateStore(backend).load();
  assert.strictEqual(loaded?.state.preferences?.scheduledReps?.[0].startsOnDayKey, '2026-10-27');
  assert.deepStrictEqual(loaded?.state.preferences?.scheduledReps?.[0].weekdayStartsOn, { '2': '2026-11-03' });

  for (const invalidRep of [
    { ...rep, startsOnDayKey: '2026-02-30' },
    { ...rep, weekdayStartsOn: { '7': '2026-11-03' } },
    { ...rep, weekdayStartsOn: { '2': 'not-a-day' } },
  ]) {
    const invalidRaw = JSON.stringify({
      version: 2,
      state: { ...state, preferences: { scheduledReps: [invalidRep] } },
      ownerId: 'account-a',
    });
    const invalid = memoryBackend({ [USER_STATE_KEY]: invalidRaw });
    await assert.rejects(createUserStateStore(invalid.backend).load(), /UnreadableUserStateError/);
    assert.strictEqual(invalid.values.get(USER_STATE_QUARANTINE_KEY), invalidRaw);
  }
});

test('a direct save cannot overwrite an unreadable payload before recovery', async () => {
  const raw = '{';
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);

  await assert.rejects(store.save(state, 'account-a'), /UnreadableUserStateError/);

  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('a save cannot overwrite an unreadable replacement after the owner was established', async () => {
  for (const nextOwner of ['account-a', 'account-b', null] as const) {
    const { backend, values } = memoryBackend();
    const store = createUserStateStore(backend);
    await store.save(state, 'account-a');
    const unreadable = '{"version":2,"state":';
    values.set(USER_STATE_KEY, unreadable);
    await assert.rejects(store.save(state, nextOwner), /UnreadableUserStateError/);
    assert.strictEqual(values.get(USER_STATE_KEY), unreadable);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), unreadable);
  }
});

test('a signed-in save preserves malformed bytes appearing during its final cache check', async () => {
  const { backend, values } = memoryBackend();
  let armed = false;
  let reads = 0;
  const unreadable = '{"version":2,"state":';
  const racing = { ...backend, getItem: async (key: string) => {
    if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, unreadable);
    return backend.getItem(key);
  } };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  armed = true;
  await assert.rejects(store.save(state, 'account-b'), /UnreadableUserStateError/);
  assert.strictEqual(values.get(USER_STATE_KEY), unreadable);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), unreadable);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_ARCHIVE_KEY)!), { version: 2, state, ownerId: 'account-b' });
});

test('a signed-in save refuses a legacy cache that replaces the primary between checks', async () => {
  const { backend, values } = memoryBackend();
  let armed = false;
  let reads = 0;
  const legacyRaw = JSON.stringify({ ...state, preferences: { focusGoal: 'legacy data' } });
  const racing = { ...backend, getItem: async (key: string) => {
    if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, legacyRaw);
    return backend.getItem(key);
  } };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  armed = true;
  await assert.rejects(store.save(state, 'account-b'), /cache changed/);
  assert.strictEqual(values.get(USER_STATE_KEY), legacyRaw);
});

test('a detected cache conflict is a distinct error type the app can treat as terminal', async () => {
  const { backend, values } = memoryBackend();
  let armed = false;
  let reads = 0;
  const legacyRaw = JSON.stringify({ ...state, preferences: { focusGoal: 'legacy data' } });
  const racing = { ...backend, getItem: async (key: string) => {
    if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, legacyRaw);
    return backend.getItem(key);
  } };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  armed = true;
  const error = await store.save(state, 'account-b').then(() => null, (caught: unknown) => caught);
  assert.ok(error instanceof UserStateCacheConflictError);
  assert.strictEqual(values.get(USER_STATE_KEY), legacyRaw);
});

test('retry after a detected primary replacement cannot overwrite that replacement', async () => {
  const { backend, values } = memoryBackend();
  const replacement = JSON.stringify({ version: 2, state: { ...state, preferences: { focusGoal: 'other writer' } }, ownerId: 'account-a' });
  let armed = false;
  let reads = 0;
  const racing = { ...backend, getItem: async (key: string) => {
    if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, replacement);
    return backend.getItem(key);
  } };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  armed = true;
  await assert.rejects(barrier.run(() => store.save(state, 'account-a')), /cache changed/);
  await assert.rejects(barrier.retry(), /cache changed/);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_ARCHIVE_KEY)!), { version: 2, state, ownerId: 'account-a' });
  await assert.rejects(store.prepareAccountReset(state), /cache changed/);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  let clearedRep = false;
  await assert.rejects(store.clearForRecovery(async () => { clearedRep = true; }), /cache changed/);
  assert.strictEqual(clearedRep, false);
  await assert.rejects(store.completeAccountDeletion(state, 'del-test-operation'), /cache changed/);
  assert.strictEqual(values.get(USER_STATE_KEY), replacement);
});

test('a conflict retries a failed attempted-copy write without changing the replacement', async () => {
  const { backend, values } = memoryBackend();
  const replacement = JSON.stringify({ version: 2, state: { ...state, preferences: { focusGoal: 'other writer' } }, ownerId: 'account-a' });
  let armed = false;
  let reads = 0;
  let failCopy = true;
  const racing = {
    ...backend,
    getItem: async (key: string) => {
      if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, replacement);
      return backend.getItem(key);
    },
    setItem: async (key: string, value: string) => {
      if (armed && key === USER_STATE_ARCHIVE_KEY && failCopy) throw new Error('copy unavailable');
      return backend.setItem(key, value);
    },
  };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  armed = true;
  await assert.rejects(store.save(state, 'account-a'), /pending copy could not be confirmed/);
  failCopy = false;
  await assert.rejects(store.save(state, 'account-a'), /cache changed/);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_ARCHIVE_KEY)!), { version: 2, state, ownerId: 'account-a' });
  assert.strictEqual(values.get(USER_STATE_KEY), replacement);
});

test('a conflict copy that lands before an error is reused on retry', async () => {
  const { backend, values } = memoryBackend();
  const replacement = JSON.stringify({ version: 2, state: { ...state, preferences: { focusGoal: 'other writer' } }, ownerId: 'account-a' });
  let armed = false;
  let reads = 0;
  let failAfterWrite = true;
  const racing = {
    ...backend,
    getItem: async (key: string) => {
      if (armed && key === USER_STATE_KEY && ++reads === 2) values.set(key, replacement);
      return backend.getItem(key);
    },
    setItem: async (key: string, value: string) => {
      await backend.setItem(key, value);
      if (armed && key === USER_STATE_ARCHIVE_KEY && failAfterWrite) throw new Error('outcome unknown');
    },
  };
  const store = createUserStateStore(racing);
  await store.save(state, 'account-a');
  armed = true;
  await assert.rejects(store.save(state, 'account-a'), /pending copy could not be confirmed/);
  failAfterWrite = false;
  await assert.rejects(store.save(state, 'account-a'), /cache changed/);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_ARCHIVE_KEY)!), { version: 2, state, ownerId: 'account-a' });
  assert.strictEqual(values.has(`${USER_STATE_ARCHIVE_KEY}:preserved:1`), false);
  assert.strictEqual(values.get(USER_STATE_KEY), replacement);
});

test('archive review reads only matching explicit owners without changing stored bytes', async () => {
  const own = JSON.stringify({ version: 2, state, ownerId: 'account-a' });
  const other = JSON.stringify({ version: 2, state, ownerId: 'account-b' });
  const guest = JSON.stringify({ version: 2, state, ownerId: null });
  const future = JSON.stringify({ version: 999, state, ownerId: 'account-a' });
  const { backend, values } = memoryBackend({
    [USER_STATE_ARCHIVE_KEY]: other,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:2`]: own,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:3`]: guest,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:4`]: future,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:5`]: '{',
  });
  const before = new Map(values);
  const store = createUserStateStore(backend);
  const review = await store.listOwnedArchives('account-a', () => true);
  assert.deepStrictEqual(review, [{ key: `${USER_STATE_ARCHIVE_KEY}:preserved:2`, state }]);
  assert.deepStrictEqual(values, before);
});

test('archive review discards results when account authority changes during a read', async () => {
  const raw = JSON.stringify({ version: 2, state, ownerId: 'account-a' });
  const { backend, values } = memoryBackend({ [USER_STATE_ARCHIVE_KEY]: raw });
  let current = true;
  const racing = { ...backend, getItem: async (key: string) => {
    const result = await backend.getItem(key);
    if (key === USER_STATE_ARCHIVE_KEY) current = false;
    return result;
  } };
  await assert.rejects(createUserStateStore(racing).listOwnedArchives('account-a', () => current), /account changed/i);
  assert.strictEqual(values.get(USER_STATE_ARCHIVE_KEY), raw);
});

test('archive review fails closed when storage cannot read a copy', async () => {
  const raw = JSON.stringify({ version: 2, state, ownerId: 'account-a' });
  const { backend, values } = memoryBackend({ [USER_STATE_ARCHIVE_KEY]: raw });
  const failing = { ...backend, getItem: async (key: string) => {
    if (key === USER_STATE_ARCHIVE_KEY) throw new Error('storage unavailable');
    return backend.getItem(key);
  } };
  await assert.rejects(createUserStateStore(failing).listOwnedArchives('account-a', () => true), /storage unavailable/);
  assert.strictEqual(values.get(USER_STATE_ARCHIVE_KEY), raw);
});

test('archive review rejects absent or unknown account authority', async () => {
  const { backend } = memoryBackend();
  const store = createUserStateStore(backend);
  await assert.rejects(store.listOwnedArchives('', () => true), /account changed/i);
  await assert.rejects(store.listOwnedArchives('legacy-unknown', () => true), /account changed/i);
  await assert.rejects(store.listOwnedArchives('account-a', () => false), /account changed/i);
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

test('an interrupted sign-out keeps the signed-in cache as a verified copy before its reset replaces it', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  const primaryBeforeReplay = values.get(USER_STATE_KEY);
  await store.prepareAccountReset({ ...state, sessions: [] });

  await createUserStateStore(backend).load();
  const copies = await store.listOwnedArchives('account-a', () => true);
  assert.strictEqual(copies.length, 1);
  assert.deepStrictEqual(copies[0].state, state);
  assert.notStrictEqual(values.get(USER_STATE_KEY), primaryBeforeReplay);
});

test('an interrupted sign-out replay stops before replacing the cache when its archive cannot be verified', async () => {
  const { backend, values } = memoryBackend();
  const store = createUserStateStore(backend);
  await store.save(state, 'account-a');
  const primaryBeforeReplay = values.get(USER_STATE_KEY);
  await store.prepareAccountReset({ ...state, sessions: [] });
  const failingArchive = { ...backend, setItem: async (key: string, value: string) => {
    if (key.startsWith(USER_STATE_ARCHIVE_KEY)) throw new Error('archive write failed');
    return backend.setItem(key, value);
  } };

  await assert.rejects(createUserStateStore(failingArchive).load());
  assert.strictEqual(values.get(USER_STATE_KEY), primaryBeforeReplay);
  assert.ok(values.has(ACCOUNT_RESET_PENDING_KEY));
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

for (const removalFails of [false, true]) {
  test(`cancelled reset with missing primary detects preserved quarantine when marker removal ${removalFails ? 'fails' : 'succeeds'}`, async () => {
    const quarantineKey = `${USER_STATE_QUARANTINE_KEY}:preserved:2`;
    const bytes = 'unreadable old state';
    const { backend, values } = memoryBackend({ [quarantineKey]: bytes });
    const markerStore = createUserStateStore({
      ...backend,
      removeItem: async (key: string) => {
        if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('disk busy');
        await backend.removeItem(key);
      },
    });
    await markerStore.prepareAccountReset(state);
    await markerStore.cancelAccountReset();
    assert.ok(values.has(ACCOUNT_RESET_PENDING_KEY), 'cancelled marker must exist before loading');
    const loadingBackend = removalFails ? {
      ...backend,
      removeItem: async (key: string) => {
        if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('disk busy');
        await backend.removeItem(key);
      },
    } : backend;
    const reloaded = createUserStateStore(loadingBackend);
    await assert.rejects(reloaded.load(), (error: Error) =>
      error.constructor === UnreadableUserStateError &&
      (error as UnreadableUserStateError).quarantineCopied === true,
    );
    await assert.rejects(reloaded.save(state, 'account-a'), UnreadableUserStateError);
    assert.strictEqual(values.get(quarantineKey), bytes);
    assert.strictEqual(values.has(USER_STATE_KEY), false);
    assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), removalFails);
  });
}

test('cancelled reset with no primary or quarantine allows an empty load', async () => {
  const { backend } = memoryBackend();
  const pending = createUserStateStore({ ...backend, removeItem: async () => { throw new Error('disk busy'); } });
  await pending.prepareAccountReset(state);
  await pending.cancelAccountReset();
  assert.strictEqual(await createUserStateStore(backend).load(), null);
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
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
  const backup = values.get(LEGACY_BACKUP_KEY);

  await store.completeAccountDeletion(fresh, 'del-test-operation');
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
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
  await store.completeAccountDeletion(fresh, 'del-test-operation');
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
    await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
    await store.completeAccountDeletion(fresh, 'del-test-operation');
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
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
  await store.completeAccountDeletion(fresh, 'del-test-operation');
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.deepStrictEqual(await createUserStateStore(backend).load(), { state: fresh, ownerId: null });
});

test('an unconfirmed deletion marker never deletes a recovery copy on restart', async () => {
  const raw = JSON.stringify({ version: 2, ownerId: 'account-a', state });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw, [USER_STATE_QUARANTINE_KEY]: raw });
  const store = createUserStateStore(backend);
  const fresh = { ...state, onboardingComplete: false };
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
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

for (const failure of ['write', 'readback'] as const) {
  test(`same-store hydration stays closed while normalization ${failure} failure persists`, async () => {
    const raw = rawStateWithLegacyOptionalNulls();
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    let fail = true;
    let wrote = false;
    const store = createUserStateStore({
      ...backend,
      setItem: async (key, value) => {
        if (fail && failure === 'write' && key === USER_STATE_QUARANTINE_KEY) throw new Error('backup write failed');
        await backend.setItem(key, value);
        if (key === USER_STATE_QUARANTINE_KEY) wrote = true;
      },
      getItem: async key => {
        if (fail && failure === 'readback' && key === USER_STATE_QUARANTINE_KEY && wrote) throw new Error('backup readback failed');
        return backend.getItem(key);
      },
    });
    const barrier = createPersistenceBarrier();
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
    assert.strictEqual(barrier.hasLoadSucceeded(), false);
    await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    if (failure === 'readback') assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
    fail = false;
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'loaded');
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
    const restarted = createUserStateStore(backend);
    const loaded = await restarted.load();
    assert.ok(loaded);
    await restarted.save(loaded.state, loaded.ownerId);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  });
}

test('same-store hydration retries and verifies the normalization backup before reopening', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  let fail = true;
  const store = createUserStateStore({
    ...backend,
    setItem: async (key, value) => {
      if (fail && key === USER_STATE_QUARANTINE_KEY) throw new Error('backup unavailable');
      await backend.setItem(key, value);
    },
  });
  const barrier = createPersistenceBarrier();
  assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
  assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
  await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  fail = false;
  const loaded = await hydrateUserStateForApp(() => store.load(), barrier);
  assert.strictEqual(loaded.status, 'loaded');
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(barrier.hasLoadSucceeded(), true);
  await store.save(state, 'account-a');
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

for (const status of ['pending', 'cancelled'] as const) {
  test(`normalization backup retries while a ${status} reset marker remains`, async () => {
    const raw = rawStateWithLegacyOptionalNulls();
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    const marker = status === 'pending'
      ? JSON.stringify({ version: 1, status, freshState: state, deletesAccount: false })
      : JSON.stringify({ version: 1, status });
    let fail = true;
    const store = createUserStateStore({
      ...backend,
      setItem: async (key, value) => {
        if (fail && key === USER_STATE_QUARANTINE_KEY) throw new Error('backup unavailable');
        await backend.setItem(key, value);
      },
    });
    if (status === 'pending') values.set(ACCOUNT_RESET_PENDING_KEY, marker);
    await assert.rejects(store.load(), UnreadableUserStateError);
    if (status === 'cancelled') values.set(ACCOUNT_RESET_PENDING_KEY, marker);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    fail = false;
    const loaded = await store.load();
    assert.ok(loaded);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
    assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
    assert.strictEqual(status === 'pending' ? JSON.parse(values.get(USER_STATE_KEY)!).state.onboardingComplete : values.get(USER_STATE_KEY), status === 'pending' ? state.onboardingComplete : raw);
  });
}

for (const key of [ACCOUNT_RESET_PENDING_KEY, USER_STATE_KEY]) {
  test(`normalization retry stays closed if final ${key} verification read fails`, async () => {
    const raw = rawStateWithLegacyOptionalNulls();
    const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
    let failBackup = true;
    let failVerification = true;
    let backupWritten = false;
    const store = createUserStateStore({
      ...backend,
      setItem: async (requested, value) => {
        if (requested === USER_STATE_QUARANTINE_KEY && failBackup) throw new Error('backup unavailable');
        await backend.setItem(requested, value);
        if (requested === USER_STATE_QUARANTINE_KEY) backupWritten = true;
      },
      getItem: async requested => {
        if (failVerification && backupWritten && requested === key) throw new Error('verification read unavailable');
        return backend.getItem(requested);
      },
    });
    const barrier = createPersistenceBarrier();
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
    failBackup = false;
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
    assert.strictEqual(barrier.hasLoadSucceeded(), false);
    assert.strictEqual(values.get(USER_STATE_KEY), raw);
    assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
    failVerification = false;
    assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'loaded');
  });
}

test('normalization retry prioritizes a deletion marker arriving during backup verification', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: state, deletesAccount: true, deletionConfirmed: true, deletedOwnerId: 'account-a' });
  let fail = true;
  const store = createUserStateStore({
    ...backend,
    setItem: async (key, value) => {
      if (key === USER_STATE_QUARANTINE_KEY && fail) throw new Error('backup unavailable');
      await backend.setItem(key, value);
      if (key === USER_STATE_QUARANTINE_KEY) values.set(ACCOUNT_RESET_PENDING_KEY, marker);
    },
  });
  await assert.rejects(store.load(), UnreadableUserStateError);
  fail = false;
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), marker);
});

test('normalization retry refuses a primary replacement during backup verification', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const replacement = JSON.stringify({ version: 2, state, ownerId: 'account-b' });
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  let fail = true;
  const store = createUserStateStore({
    ...backend,
    setItem: async (key, value) => {
      if (key === USER_STATE_QUARANTINE_KEY && fail) throw new Error('backup unavailable');
      await backend.setItem(key, value);
      if (key === USER_STATE_QUARANTINE_KEY) values.set(USER_STATE_KEY, replacement);
    },
  });
  await assert.rejects(store.load(), UnreadableUserStateError);
  fail = false;
  const barrier = createPersistenceBarrier();
  assert.strictEqual((await hydrateUserStateForApp(() => store.load(), barrier)).status, 'unreadable');
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  assert.strictEqual(values.get(USER_STATE_KEY), replacement);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
  await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
});

test('genuinely unreadable state remains latched if the primary is replaced', async () => {
  const raw = '{unreadable';
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore(backend);
  await assert.rejects(store.load(), UnreadableUserStateError);
  values.set(USER_STATE_KEY, JSON.stringify({ version: 2, state, ownerId: 'account-b' }));
  await assert.rejects(store.load(), UnreadableUserStateError);
  await assert.rejects(store.save(state, 'account-a'), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), raw);
});

test('latched unreadable state does not complete a pending reset and deletion marker takes priority', async () => {
  const raw = rawStateWithLegacyOptionalNulls();
  const { backend, values } = memoryBackend({ [USER_STATE_KEY]: raw });
  const store = createUserStateStore({
    ...backend,
    setItem: async (key, value) => {
      if (key === USER_STATE_QUARANTINE_KEY) throw new Error('backup write failed');
      await backend.setItem(key, value);
    },
  });
  await assert.rejects(store.load(), UnreadableUserStateError);
  const pending = JSON.stringify({ version: 1, status: 'pending', freshState: state, deletesAccount: false });
  values.set(ACCOUNT_RESET_PENDING_KEY, pending);
  await assert.rejects(store.load(), UnreadableUserStateError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), pending);
  values.set(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({ version: 1, status: 'pending', freshState: state, deletesAccount: true }));
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
  const confirmed = JSON.stringify({ version: 1, status: 'pending', freshState: state, deletesAccount: true, deletionConfirmed: true, deletedOwnerId: 'account-a' });
  values.set(ACCOUNT_RESET_PENDING_KEY, confirmed);
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), confirmed);
  assert.strictEqual(values.get(USER_STATE_KEY), raw);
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

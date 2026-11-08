import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  UnconfirmedAccountDeletionError,
  USER_STATE_ARCHIVE_KEY,
  USER_STATE_KEY,
  USER_STATE_QUARANTINE_KEY,
} from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';
import type { UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const OPERATION = 'del-restart-operation';
const fresh = { sessions: [], onboardingComplete: false } as never;
const stateA = { sessions: [], onboardingComplete: true, preferences: { focusGoal: 'account-a' } } as UserState;
const stateB = { sessions: [], onboardingComplete: true, preferences: { focusGoal: 'account-b' } } as UserState;
const a = JSON.stringify({ version: 2, ownerId: 'account-a', state: stateA });
const b = JSON.stringify({ version: 2, ownerId: 'account-b', state: stateB });
const freshRaw = JSON.stringify({ version: 2, state: fresh, ownerId: null });
const attributableArchive = `${USER_STATE_ARCHIVE_KEY}:preserved:1`;
const otherArchive = `${USER_STATE_ARCHIVE_KEY}:preserved:2`;
const unreadableArchive = `${USER_STATE_ARCHIVE_KEY}:preserved:3`;
const quarantine = '{"version":2,"ownerId":"account-a","state":{"sessions":"damaged"}}';

function marker(confirmed: boolean) {
  return JSON.stringify({
    version: 1,
    status: 'pending',
    freshState: fresh,
    deletesAccount: true,
    deletedOwnerId: 'account-a',
    operationId: OPERATION,
    ...(confirmed ? { deletionConfirmed: true } : {}),
  });
}

function fixture(initial: Record<string, string>) {
  const values = new Map(Object.entries(initial));
  let failRemoveKey: string | null = null;
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => {
      if (key === failRemoveKey) throw new Error('synthetic disk busy');
      values.delete(key);
    },
    getAllKeys: async () => [...values.keys()],
  };
  return {
    values,
    backend,
    failRemoveOn(key: string) { failRemoveKey = key; },
    clearFailure() { failRemoveKey = null; },
  };
}

function bytes(values: Map<string, string>) {
  return Object.fromEntries([...values.entries()].sort(([left], [right]) => left.localeCompare(right)));
}

function baseCopies() {
  return {
    [attributableArchive]: a,
    [otherArchive]: b,
    [unreadableArchive]: '{ not json',
    [USER_STATE_QUARANTINE_KEY]: quarantine,
    [LEGACY_BACKUP_KEY]: 'legacy-copy',
  };
}

test('restart finishes a confirmed deletion and removes only attributable copies', async () => {
  const initial = { [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker(true), ...baseCopies() };
  const { values, backend } = fixture(initial);
  const repClears: Array<{ ownerId: string; marker: Record<string, unknown> }> = [];
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async (ownerId, confirmedMarker) => {
      repClears.push({ ownerId, marker: JSON.parse(confirmedMarker) });
    },
  });

  assert.deepStrictEqual(await store.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.get(USER_STATE_KEY), freshRaw);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.has(attributableArchive), false, 'attributable readable copy removed');
  for (const key of [otherArchive, unreadableArchive, USER_STATE_QUARANTINE_KEY, LEGACY_BACKUP_KEY]) {
    assert.strictEqual(values.get(key), initial[key as keyof typeof initial], key);
  }
  assert.deepStrictEqual(repClears, [{
    ownerId: 'account-a',
    marker: { ...JSON.parse(marker(true)), deletionConfirmed: true },
  }]);
});

test('restart recovers a crash after the fresh state was written but before the marker removal', async () => {
  const initial = {
    [USER_STATE_KEY]: freshRaw,
    [ACCOUNT_RESET_PENDING_KEY]: marker(true),
    [attributableArchive]: a,
    [otherArchive]: b,
    [USER_STATE_QUARANTINE_KEY]: quarantine,
  };
  const { values, backend } = fixture(initial);
  let repClears = 0;
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async (ownerId, confirmedMarker) => {
      assert.strictEqual(ownerId, 'account-a');
      assert.strictEqual(JSON.parse(confirmedMarker).operationId, OPERATION);
      repClears += 1;
    },
  });

  assert.deepStrictEqual(await store.load(), { state: fresh, ownerId: null });
  assert.strictEqual(repClears, 1, 'the rep clear is retried');
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.has(attributableArchive), false);
  assert.strictEqual(values.get(otherArchive), b);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), quarantine);
});

test('restart retries an interrupted attributable-copy removal without touching other bytes', async () => {
  const initial = { [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker(true), ...baseCopies() };
  const { values, backend, failRemoveOn, clearFailure } = fixture(initial);
  failRemoveOn(attributableArchive);
  const first = createUserStateStore(backend, { clearActiveRepForDeletion: async () => {} });
  await assert.rejects(first.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), marker(true));
  assert.strictEqual(values.get(attributableArchive), a);

  clearFailure();
  const second = createUserStateStore(backend, { clearActiveRepForDeletion: async () => {} });
  assert.deepStrictEqual(await second.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.get(USER_STATE_KEY), freshRaw);
  assert.strictEqual(values.has(attributableArchive), false);
  assert.strictEqual(values.get(otherArchive), b);
  assert.strictEqual(values.get(unreadableArchive), '{ not json');
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), quarantine);
  assert.strictEqual(values.get(LEGACY_BACKUP_KEY), 'legacy-copy');
});

test('restart retries a failed rep clear before replacing the primary', async () => {
  const initial = { [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker(true), ...baseCopies() };
  const { values, backend } = fixture(initial);
  let fail = true;
  const first = createUserStateStore(backend, {
    clearActiveRepForDeletion: async () => {
      if (fail) throw new Error('synthetic rep store busy');
    },
  });
  await assert.rejects(first.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), a, 'the primary is not replaced before the rep clear');
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), marker(true));
  assert.strictEqual(values.get(attributableArchive), a, 'archive cleanup waits behind the failed rep clear');

  fail = false;
  const second = createUserStateStore(backend, { clearActiveRepForDeletion: async () => {} });
  assert.deepStrictEqual(await second.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.has(attributableArchive), false);
  assert.strictEqual(values.get(otherArchive), b);
});

test('restart retries a failed secondary-copy cleanup before replacing the primary', async () => {
  const initial = { [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker(true) };
  const { values, backend } = fixture(initial);
  let fail = true;
  const first = createUserStateStore(backend, {
    clearSecondaryCopiesForDeletion: async () => {
      if (fail) throw new Error('synthetic secondary cleanup busy');
    },
  });
  await assert.rejects(first.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), marker(true));

  fail = false;
  const second = createUserStateStore(backend, { clearSecondaryCopiesForDeletion: async () => {} });
  assert.deepStrictEqual(await second.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('a confirmed marker never replaces a replacement owner on restart', async () => {
  const initial = { [USER_STATE_KEY]: b, [ACCOUNT_RESET_PENDING_KEY]: marker(true), [attributableArchive]: a };
  const { values, backend } = fixture(initial);
  const before = bytes(values);
  let repClears = 0;
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async () => { repClears += 1; },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
  assert.strictEqual(repClears, 0, 'no cleanup runs for another owner');
});

test('an unconfirmed marker preserves every byte on restart and never runs cleanup', async () => {
  const initial = { [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker(false), ...baseCopies() };
  const { values, backend } = fixture(initial);
  const before = bytes(values);
  let repClears = 0;
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async () => { repClears += 1; },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
  assert.strictEqual(repClears, 0);
});

test('a confirmed marker over a mismatched fresh state is not treated as completed', async () => {
  const otherFreshRaw = JSON.stringify({ version: 2, ownerId: null, state: { sessions: [], onboardingComplete: true } });
  const initial = { [USER_STATE_KEY]: otherFreshRaw, [ACCOUNT_RESET_PENDING_KEY]: marker(true) };
  const { values, backend } = fixture(initial);
  const before = bytes(values);
  await assert.rejects(createUserStateStore(backend).load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
});

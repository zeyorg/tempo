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

const OPERATION = 'del-operation-primary';
const OTHER_OPERATION = 'del-operation-other';
const fresh = { sessions: [], onboardingComplete: false } as never;
const stateA = { sessions: [], onboardingComplete: true, preferences: { focusGoal: 'account-a' } } as UserState;
const stateB = { sessions: [], onboardingComplete: true, preferences: { focusGoal: 'account-b' } } as UserState;
const a = JSON.stringify({ version: 2, ownerId: 'account-a', state: stateA });
const b = JSON.stringify({ version: 2, ownerId: 'account-b', state: stateB });
const unowned = JSON.stringify({ version: 2, ownerId: null, state: { sessions: [], onboardingComplete: true } });
const malformed = '{ "version": 2, "ownerId": "account-a", "state": { "sessions": "damaged" } }';
const unsupported = JSON.stringify({ version: 99, ownerId: 'account-a', state: stateA });

function fixture(initial: Record<string, string>) {
  const values = new Map(Object.entries(initial));
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
  return { values, backend };
}

function deletionMarker(operationId: string, ownerId = 'account-a', extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    version: 1,
    status: 'pending',
    freshState: fresh,
    deletesAccount: true,
    deletedOwnerId: ownerId,
    operationId,
    ...extra,
  });
}

function bytes(values: Map<string, string>) {
  return Object.fromEntries([...values.entries()].sort(([left], [right]) => left.localeCompare(right)));
}

test('prepare requires an owner-bound operation id and records it exactly', async () => {
  for (const options of [
    { deletesAccount: true, deletedOwnerId: 'account-a' },
    { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'short' },
    { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'bad id with spaces' },
    { deletesAccount: true, operationId: OPERATION },
    { deletesAccount: true, deletedOwnerId: '', operationId: OPERATION },
  ]) {
    const { values, backend } = fixture({ [USER_STATE_KEY]: a });
    const store = createUserStateStore(backend);
    await assert.rejects(store.prepareAccountReset(fresh, options), UnconfirmedAccountDeletionError);
    assert.deepStrictEqual(bytes(values), bytes(new Map([[USER_STATE_KEY, a]])));
  }

  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  await createUserStateStore(backend).prepareAccountReset(fresh, {
    deletesAccount: true,
    deletedOwnerId: 'account-a',
    operationId: OPERATION,
  });
  const marker = JSON.parse(values.get(ACCOUNT_RESET_PENDING_KEY)!);
  assert.strictEqual(marker.operationId, OPERATION);
  assert.strictEqual(marker.deletedOwnerId, 'account-a');
  assert.strictEqual(marker.deletionConfirmed, undefined);
});

test('a delayed completion for another operation preserves every byte', async () => {
  const marker = deletionMarker(OPERATION);
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  const before = bytes(values);
  await assert.rejects(createUserStateStore(backend).completeAccountDeletion(fresh, OTHER_OPERATION), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
});

test('a delayed cancel for another operation preserves every byte', async () => {
  const marker = deletionMarker(OPERATION);
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  const before = bytes(values);
  await assert.rejects(createUserStateStore(backend).cancelAccountReset(OTHER_OPERATION), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
  await assert.rejects(createUserStateStore(backend).cancelAccountReset(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
});

test('the matching operation can cancel its own unconfirmed marker', async () => {
  const marker = deletionMarker(OPERATION);
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  await createUserStateStore(backend).cancelAccountReset(OPERATION);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.get(USER_STATE_KEY), a);
});

test('confirmed completion removes only attributable archives and preserves exact other bytes', async () => {
  const initial = {
    [USER_STATE_KEY]: a,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:1`]: a,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:2`]: b,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:3`]: unowned,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:4`]: malformed,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:5`]: unsupported,
    [USER_STATE_QUARANTINE_KEY]: a,
    [LEGACY_BACKUP_KEY]: 'legacy-unknown-copy',
  };
  const { values, backend } = fixture(initial);
  const store = createUserStateStore(backend);
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await store.completeAccountDeletion(fresh, OPERATION);

  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_KEY)!), { version: 2, state: fresh, ownerId: null });
  assert.strictEqual(values.has(`${USER_STATE_ARCHIVE_KEY}:preserved:1`), false, 'matching readable copy removed');
  for (const key of [`${USER_STATE_ARCHIVE_KEY}:preserved:2`, `${USER_STATE_ARCHIVE_KEY}:preserved:3`,
    `${USER_STATE_ARCHIVE_KEY}:preserved:4`, `${USER_STATE_ARCHIVE_KEY}:preserved:5`,
    USER_STATE_QUARANTINE_KEY, LEGACY_BACKUP_KEY]) {
    assert.strictEqual(values.get(key), initial[key as keyof typeof initial], key);
  }
});

test('confirmed completion clears the rep through the exact confirmed marker', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  const calls: Array<{ ownerId: string; marker: Record<string, unknown> }> = [];
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async (ownerId, marker) => {
      calls.push({ ownerId, marker: JSON.parse(marker) });
      assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), marker);
    },
  });
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await store.completeAccountDeletion(fresh, OPERATION);

  assert.deepStrictEqual(calls.map(call => call.ownerId), ['account-a']);
  assert.strictEqual(calls[0].marker.operationId, OPERATION);
  assert.strictEqual(calls[0].marker.deletionConfirmed, true);
  assert.strictEqual(calls[0].marker.deletedOwnerId, 'account-a');
});

test('a replacement marker from a newer operation survives every delayed step', async () => {
  const marker = deletionMarker(OPERATION);
  const replacement = deletionMarker(OTHER_OPERATION);
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  const store = createUserStateStore(backend);

  // Replace the marker after the owner check starts, before the operation check.
  let reads = 0;
  const racing = createUserStateStore({
    ...backend,
    getItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++reads === 2) values.set(key, replacement);
      return values.get(key) ?? null;
    },
  });
  await assert.rejects(racing.completeAccountDeletion(fresh, OPERATION), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);

  const before = bytes(values);
  await assert.rejects(store.cancelAccountReset(OPERATION), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
});

test('a replacement owner primary survives a delayed completion and cancel', async () => {
  const marker = deletionMarker(OPERATION);
  const { values, backend } = fixture({ [USER_STATE_KEY]: b, [ACCOUNT_RESET_PENDING_KEY]: marker });
  const store = createUserStateStore(backend);
  const before = bytes(values);

  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
  assert.strictEqual(values.get(USER_STATE_KEY), b);

  // Cancelling this operation is non-destructive and lets the newer owner's
  // sign-in proceed. The replacement owner's primary is untouched.
  await store.cancelAccountReset(OPERATION);
  assert.strictEqual(values.get(USER_STATE_KEY), b);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('discarding removes only this pending unconfirmed operation marker', async () => {
  const marker = deletionMarker(OPERATION);
  const { values, backend } = fixture({
    [USER_STATE_KEY]: b,
    [ACCOUNT_RESET_PENDING_KEY]: marker,
    [`${USER_STATE_ARCHIVE_KEY}:preserved:1`]: a,
  });
  const store = createUserStateStore(backend);
  const before = bytes(values);
  await store.discardAccountDeletionMarker(OTHER_OPERATION);
  assert.deepStrictEqual(bytes(values), before);
  await store.discardAccountDeletionMarker(OPERATION);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(values.get(USER_STATE_KEY), b);
  assert.strictEqual(values.get(`${USER_STATE_ARCHIVE_KEY}:preserved:1`), a);
});

test('discarding refuses a confirmed or replacement marker', async () => {
  for (const marker of [
    deletionMarker(OPERATION, 'account-a', { deletionConfirmed: true }),
    deletionMarker(OTHER_OPERATION),
  ]) {
    const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
    const before = bytes(values);
    await createUserStateStore(backend).discardAccountDeletionMarker(OPERATION);
    assert.deepStrictEqual(bytes(values), before);
  }
});

test('a legacy marker without an operation id cannot be completed or cancelled by a new operation', async () => {
  const legacy = JSON.stringify({
    version: 1,
    status: 'pending',
    freshState: fresh,
    deletesAccount: true,
    deletedOwnerId: 'account-a',
  });
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: legacy });
  const before = bytes(values);
  const store = createUserStateStore(backend);
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION), UnconfirmedAccountDeletionError);
  await assert.rejects(store.cancelAccountReset(OPERATION), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
  await assert.rejects(createUserStateStore(backend).load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(bytes(values), before);
});

test('a malformed operation id makes the marker unreadable and blocks every action', async () => {
  const marker = JSON.stringify({
    version: 1,
    status: 'pending',
    freshState: fresh,
    deletesAccount: true,
    deletedOwnerId: 'account-a',
    operationId: 'bad operation id',
  });
  const { values, backend } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  const before = bytes(values);
  const store = createUserStateStore(backend);
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION), UnconfirmedAccountDeletionError);
  await assert.rejects(store.cancelAccountReset(OPERATION), UnconfirmedAccountDeletionError);
  await store.discardAccountDeletionMarker(OPERATION);
  assert.deepStrictEqual(bytes(values), before);
});

test('confirmed completion runs secondary-copy cleanup under the confirmed marker', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  const calls: Array<{ ownerId: string; marker: Record<string, unknown> }> = [];
  const store = createUserStateStore(backend, {
    clearSecondaryCopiesForDeletion: async (ownerId, confirmedMarker) => {
      calls.push({ ownerId, marker: JSON.parse(confirmedMarker) });
      assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), confirmedMarker);
    },
  });
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await store.completeAccountDeletion(fresh, OPERATION);
  assert.deepStrictEqual(calls.map(call => call.ownerId), ['account-a']);
  assert.strictEqual(calls[0].marker.operationId, OPERATION);
  assert.strictEqual(calls[0].marker.deletionConfirmed, true);
});

test('a failed secondary-copy cleanup keeps the confirmed marker for a retry', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  let fail = true;
  const store = createUserStateStore(backend, {
    clearSecondaryCopiesForDeletion: async () => {
      if (fail) throw new Error('synthetic secondary cleanup busy');
    },
  });
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION));
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(JSON.parse(values.get(ACCOUNT_RESET_PENDING_KEY)!).deletionConfirmed, true);

  fail = false;
  const restarted = createUserStateStore(backend, { clearSecondaryCopiesForDeletion: async () => {} });
  assert.deepStrictEqual(await restarted.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('a failed confirmed-marker write keeps the original marker and the primary', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  const store = createUserStateStore({
    ...backend,
    setItem: async (key: string, value: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY && value.includes('"deletionConfirmed":true')) {
        throw new Error('synthetic marker write failure');
      }
      values.set(key, value);
    },
  });
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  const before = bytes(values);
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION));
  assert.deepStrictEqual(bytes(values), before);
});

test('a failed archive removal keeps the confirmed marker and preserves the primary', async () => {
  const attributableKey = `${USER_STATE_ARCHIVE_KEY}:preserved:1`;
  const otherKey = `${USER_STATE_ARCHIVE_KEY}:preserved:2`;
  const initial = { [USER_STATE_KEY]: a, [attributableKey]: a, [otherKey]: b };
  const values = new Map(Object.entries(initial));
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => {
      if (key === attributableKey) throw new Error('synthetic disk busy');
      values.delete(key);
    },
    getAllKeys: async () => [...values.keys()],
  };
  const store = createUserStateStore(backend);
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION));
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(values.get(attributableKey), a);
  assert.strictEqual(values.get(otherKey), b);
  assert.strictEqual(JSON.parse(values.get(ACCOUNT_RESET_PENDING_KEY)!).deletionConfirmed, true);
});

test('a failed rep clear keeps the confirmed marker and preserves the primary for a retry', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  let fail = true;
  const store = createUserStateStore(backend, {
    clearActiveRepForDeletion: async () => {
      if (fail) throw new Error('synthetic rep store busy');
    },
  });
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await assert.rejects(store.completeAccountDeletion(fresh, OPERATION));
  assert.strictEqual(values.get(USER_STATE_KEY), a);
  assert.strictEqual(JSON.parse(values.get(ACCOUNT_RESET_PENDING_KEY)!).deletionConfirmed, true);

  // Restart retries the same confirmed operation and finishes exactly once.
  fail = false;
  const restarted = createUserStateStore(backend, { clearActiveRepForDeletion: async () => {} });
  assert.deepStrictEqual(await restarted.load(), { state: fresh, ownerId: null });
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('a replacement marker written before cancel is preserved', async () => {
  const marker = deletionMarker(OPERATION);
  const replacement = deletionMarker(OTHER_OPERATION);
  const { values } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  let reads = 0;
  const store = createUserStateStore({
    getItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++reads === 2) {
        values.set(key, replacement);
        return replacement;
      }
      return values.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  });
  await assert.rejects(store.cancelAccountReset(OPERATION), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('a replacement marker written after the cancel is preserved and not removed', async () => {
  const marker = deletionMarker(OPERATION);
  const replacement = deletionMarker(OTHER_OPERATION);
  const { values } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  let reads = 0;
  let removed = false;
  const store = createUserStateStore({
    getItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++reads === 3) {
        values.set(key, replacement);
        return replacement;
      }
      return values.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    removeItem: async (key: string) => { removed = true; values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  });
  await store.cancelAccountReset(OPERATION);
  assert.strictEqual(removed, false);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('a cancel write failure removes only the marker it read', async () => {
  const marker = deletionMarker(OPERATION);
  const replacement = deletionMarker(OTHER_OPERATION);
  const { values } = fixture({ [USER_STATE_KEY]: a, [ACCOUNT_RESET_PENDING_KEY]: marker });
  let reads = 0;
  let removed = false;
  const racing = createUserStateStore({
    getItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++reads === 3) {
        values.set(key, replacement);
        return replacement;
      }
      return values.get(key) ?? null;
    },
    setItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('synthetic write failure');
      values.set(key, key);
    },
    removeItem: async (key: string) => { removed = true; values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  });
  await assert.rejects(racing.cancelAccountReset(OPERATION));
  assert.strictEqual(removed, false);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);

  reads = 0;
  removed = false;
  const direct = createUserStateStore({
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('synthetic write failure');
      values.set(key, key);
    },
    removeItem: async (key: string) => { removed = true; values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  });
  values.set(ACCOUNT_RESET_PENDING_KEY, marker);
  await direct.cancelAccountReset(OPERATION);
  assert.strictEqual(removed, true);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
});

test('a confirmed negative allows a new operation without reusing the old marker', async () => {
  const { values, backend } = fixture({ [USER_STATE_KEY]: a });
  const store = createUserStateStore(backend);
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OPERATION });
  await store.cancelAccountReset(OPERATION);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);

  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: OTHER_OPERATION });
  assert.strictEqual(JSON.parse(values.get(ACCOUNT_RESET_PENDING_KEY)!).operationId, OTHER_OPERATION);
  await store.completeAccountDeletion(fresh, OTHER_OPERATION);
  assert.strictEqual(values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.deepStrictEqual(JSON.parse(values.get(USER_STATE_KEY)!), { version: 2, state: fresh, ownerId: null });
});

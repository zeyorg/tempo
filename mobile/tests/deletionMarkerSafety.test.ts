import { ACCOUNT_RESET_PENDING_KEY, createUserStateStore, UnconfirmedAccountDeletionError, USER_STATE_KEY } from '../src/storage/userStateStore';
import { LEGACY_BACKUP_KEY } from '../src/storage/legacyBackupStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const fresh = { sessions: [], onboardingComplete: false } as never;
const primary = JSON.stringify({ version: 2, ownerId: 'account-b', state: { sessions: [], onboardingComplete: true } });
function fixture(marker: string) {
  const initial = { [USER_STATE_KEY]: primary, [ACCOUNT_RESET_PENDING_KEY]: marker, [LEGACY_BACKUP_KEY]: 'backup', tempo_user_state_quarantine: 'recovery', tempo_active_rep: 'rep' };
  const values = new Map(Object.entries(initial));
  const store = createUserStateStore({ getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); }, removeItem: async key => { values.delete(key); }, getAllKeys: async () => [...values.keys()] });
  return { initial, values, store };
}

test('truncated reset marker preserves all stored data', async () => {
  const { initial, values, store } = fixture('{"version":1,"status":"pending","deletesAccount":');
  await assert.rejects(store.load());
  await assert.rejects(store.save(fresh));
  await assert.rejects(store.clearForRecovery());
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('contradictory cancelled deletion marker preserves all stored data', async () => {
  const { initial, values, store } = fixture(JSON.stringify({ version: 1, status: 'cancelled', deletesAccount: true }));
  await assert.rejects(store.load());
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('confirmed deletion cannot replace a different owner on restart', async () => {
  const { initial, values, store } = fixture(JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-a', deletionConfirmed: true }));
  await assert.rejects(store.load());
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('failed confirmed deletion cleanup does not return an unpersisted fresh state', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values } = fixture(marker);
  const before = new Map(values);
  const store = createUserStateStore({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      if (key === USER_STATE_KEY) throw new Error('synthetic write failure');
      values.set(key, value);
    },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(values, before);
});

test('confirmed deletion owner read failure routes to support without changing data', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values } = fixture(marker);
  const before = new Map(values);
  const store = createUserStateStore({
    getItem: async key => {
      if (key === USER_STATE_KEY) throw new Error('synthetic read failure');
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(values, before);
});

test('confirmed cleanup refuses replacement if the deletion marker changes before its save', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values } = fixture(marker);
  const replacement = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: false });
  let markerReads = 0;
  const store = createUserStateStore({
    getItem: async key => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++markerReads === 2) values.set(key, replacement);
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), primary);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('confirmed cleanup preserves a replacement deletion marker for the same owner', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const replacement = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: true }, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values } = fixture(marker);
  let markerReads = 0;
  const store = createUserStateStore({
    getItem: async key => {
      if (key === ACCOUNT_RESET_PENDING_KEY && ++markerReads === 2) values.set(key, replacement);
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), primary);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('confirmed cleanup does not remove a marker replaced after the primary write', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const replacement = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: true }, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values } = fixture(marker);
  const store = createUserStateStore({
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
      if (key === USER_STATE_KEY) values.set(ACCOUNT_RESET_PENDING_KEY, replacement);
    },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.load(), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('ordinary save preserves data while confirmed deletion cleanup is pending', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values, store } = fixture(marker);
  const before = new Map(values);
  await assert.rejects(store.save(fresh, 'account-b'), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(values, before);
});

test('ordinary reset completion preserves data while confirmed deletion cleanup is pending', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values, store } = fixture(marker);
  const before = new Map(values);
  await assert.rejects(store.completeAccountReset(fresh), UnconfirmedAccountDeletionError);
  assert.deepStrictEqual(values, before);
});

test('recovery reset preserves data while confirmed deletion cleanup is pending', async () => {
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', deletionConfirmed: true });
  const { values, store } = fixture(marker);
  const before = new Map(values);
  let repCleared = false;
  await assert.rejects(store.clearForRecovery(async () => { repCleared = true; }));
  assert.strictEqual(repCleared, false);
  assert.deepStrictEqual(values, before);
});

test('a different store cannot prepare over an unconfirmed deletion', async () => {
  const { initial, values, store } = fixture(JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-a' }));
  await assert.rejects(store.prepareAccountReset(fresh));
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('a different store cannot cancel an unconfirmed deletion', async () => {
  const { initial, values, store } = fixture(JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-a' }));
  await assert.rejects(store.cancelAccountReset());
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('the preparing store cannot cancel an unconfirmed deletion marker without its operation', async () => {
  const { values, store } = fixture('temporary');
  values.delete(ACCOUNT_RESET_PENDING_KEY);
  await store.prepareAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-b', operationId: 'del-account-b-1' });
  const before = new Map(values);
  await assert.rejects(store.cancelAccountReset());
  assert.deepStrictEqual(values, before);
});

test('deletion completion cannot replace a different owner', async () => {
  const op = 'del-account-a-1';
  const { initial, values, store } = fixture(JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-a', operationId: op }));
  await assert.rejects(store.completeAccountDeletion(fresh, op));
  assert.deepStrictEqual(Object.fromEntries(values), initial);
});

test('deletion completion preserves a replacement marker during owner verification', async () => {
  const op = 'del-account-b-1';
  const marker = JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: true, deletedOwnerId: 'account-b', operationId: op });
  const replacement = JSON.stringify({ version: 1, status: 'pending', freshState: { sessions: [], onboardingComplete: true }, deletesAccount: true, deletedOwnerId: 'account-b', operationId: op });
  const { values } = fixture(marker);
  let replaced = false;
  const store = createUserStateStore({
    getItem: async key => {
      if (key === USER_STATE_KEY && !replaced) {
        replaced = true;
        values.set(ACCOUNT_RESET_PENDING_KEY, replacement);
      }
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async key => { values.delete(key); },
  });
  await assert.rejects(store.completeAccountDeletion(fresh, op), UnconfirmedAccountDeletionError);
  assert.strictEqual(values.get(USER_STATE_KEY), primary);
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), replacement);
});

test('deletion completion requires an account deletion marker and preserves all bytes otherwise', async () => {
  for (const marker of [null, JSON.stringify({ version: 1, status: 'cancelled' }), JSON.stringify({ version: 1, status: 'pending', freshState: fresh, deletesAccount: false })]) {
    const { values, store } = fixture(marker ?? 'temporary');
    if (marker === null) values.delete(ACCOUNT_RESET_PENDING_KEY);
    const before = new Map(values);
    await assert.rejects(store.completeAccountDeletion(fresh, 'del-any-operation'));
    assert.deepStrictEqual(values, before);
  }
});

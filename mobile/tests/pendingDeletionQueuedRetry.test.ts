import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { ACCOUNT_RESET_PENDING_KEY, createUserStateStore, UnconfirmedAccountDeletionError, USER_STATE_KEY } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

async function queuedRetry(removeMarker: boolean) {
  const values = new Map<string, string>();
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createUserStateStore(backend);
  const stale = { sessions: [], onboardingComplete: true, fixture: 'stale' } as never;
  const replacement = { sessions: [], onboardingComplete: false, fixture: 'replacement' } as never;
  await store.save(stale, 'owner-a');
  await store.load();
  const barrier = createPersistenceBarrier(error => error instanceof UnconfirmedAccountDeletionError);
  assert.equal(barrier.hasTerminalError(), false);
  barrier.markLoadSucceeded();
  await store.prepareAccountReset(replacement, { deletesAccount: true, deletedOwnerId: 'owner-a', operationId: 'del-test-operation' });
  const oldBytes = values.get(USER_STATE_KEY);
  await assert.rejects(barrier.run(() => store.save(stale, 'owner-a')), UnconfirmedAccountDeletionError);
  assert.equal(barrier.hasTerminalError(), true);
  assert.equal(barrier.hasPending(), true);
  assert.equal(values.get(USER_STATE_KEY), oldBytes);
  if (removeMarker) {
    // Simulate a separate actor installing replacement bytes and removing the marker.
    values.set(USER_STATE_KEY, JSON.stringify({ version: 2, state: replacement, ownerId: null }));
    values.delete(ACCOUNT_RESET_PENDING_KEY);
    await assert.rejects(barrier.retry(), UnconfirmedAccountDeletionError);
    await assert.rejects(barrier.run(() => store.save(stale, 'owner-a')), UnconfirmedAccountDeletionError);
    await assert.rejects(barrier.runExact(() => store.save(stale, 'owner-a')), UnconfirmedAccountDeletionError);
    assert.equal(JSON.parse(values.get(USER_STATE_KEY)!).state.fixture, 'replacement');
    assert.equal(barrier.hasPending(), true);
  } else {
    await assert.rejects(barrier.retry(), UnconfirmedAccountDeletionError);
    assert.equal(values.get(USER_STATE_KEY), oldBytes);
    assert.equal(barrier.hasPending(), true);
  }
}

test('queued pre-deletion save cannot overwrite replacement after marker removal', async () => {
  await queuedRetry(true);
});

test('queued pre-deletion save remains blocked while the marker remains', async () => {
  await queuedRetry(false);
});

test('a deletion error rejects already queued callers without executing their operations', async () => {
  const barrier = createPersistenceBarrier(error => error instanceof UnconfirmedAccountDeletionError);
  barrier.markLoadSucceeded();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let laterRan = false;
  const first = barrier.runExact(async () => { await gate; throw new UnconfirmedAccountDeletionError(); });
  const second = barrier.runExact(() => { laterRan = true; });
  const firstRejected = assert.rejects(first, UnconfirmedAccountDeletionError);
  const secondRejected = assert.rejects(second, UnconfirmedAccountDeletionError);
  release();
  await Promise.race([
    Promise.all([firstRejected, secondRejected]),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('queued caller did not settle')), 500)),
  ]);
  assert.strictEqual(laterRan, false);
  assert.strictEqual(barrier.hasPending(), true);
});

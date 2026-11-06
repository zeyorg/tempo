import { retryPendingReminderCancellation } from '../src/shared/lib/reminderRetry';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const preferences = { notificationsEnabled: true };

function recordReconciles() {
  const calls: unknown[][] = [];
  const reconcile = async (preferences: unknown, sessions: unknown) => {
    calls.push([preferences, sessions]);
  };
  return { calls, reconcile };
}

test('a pending reminder cancellation is not retried before saved state has loaded', async () => {
  let reads = 0;
  const { calls, reconcile } = recordReconciles();
  await retryPendingReminderCancellation({
    stateLoaded: false,
    preferences,
    sessions: [],
    readPending: async () => {
      reads += 1;
      return true;
    },
    reconcile,
  });
  assert.strictEqual(reads, 0);
  assert.deepStrictEqual(calls, []);
});

test('a pending reminder cancellation is not retried after a failed load, which falls back to empty state', async () => {
  const { calls, reconcile } = recordReconciles();
  await retryPendingReminderCancellation({
    stateLoaded: false,
    preferences: undefined,
    sessions: [],
    readPending: async () => true,
    reconcile,
  });
  assert.deepStrictEqual(calls, []);
});

test('a pending cancellation is retried for a signed-out or deleted account with no preferences, so its stale reminders are cancelled', async () => {
  const { calls, reconcile } = recordReconciles();
  await retryPendingReminderCancellation({
    stateLoaded: true,
    preferences: undefined,
    sessions: [],
    readPending: async () => true,
    reconcile,
  });
  assert.deepStrictEqual(calls, [[undefined, []]]);
});

test('a pending reminder cancellation is retried once saved state and preferences are loaded', async () => {
  const sessions: unknown[] = [];
  const { calls, reconcile } = recordReconciles();
  await retryPendingReminderCancellation({
    stateLoaded: true,
    preferences,
    sessions: sessions as never[],
    readPending: async () => true,
    reconcile,
  });
  assert.deepStrictEqual(calls, [[preferences, sessions]]);
});

function deferredPending() {
  let release!: (pending: boolean) => void;
  const promise = new Promise<boolean>(resolve => { release = resolve; });
  return { readPending: () => promise, release };
}

test('a foreground retry uses the current disabled intent and sessions after a pending read', async () => {
  const pending = deferredPending();
  const { calls, reconcile } = recordReconciles();
  let current = { preferences, sessions: [] as never[] };
  const retry = retryPendingReminderCancellation({
    stateLoaded: true, preferences, sessions: [], ...pending, reconcile,
    getCurrent: () => current,
  });
  current = { preferences: { notificationsEnabled: false }, sessions: [{ id: 'new' }] as never[] };
  pending.release(true);
  await retry;
  assert.deepStrictEqual(calls, [[current.preferences, current.sessions]]);
});

test('a foreground retry is discarded after an account switch during a pending read', async () => {
  const pending = deferredPending();
  const { calls, reconcile } = recordReconciles();
  let owner = 'first';
  const retry = retryPendingReminderCancellation({
    stateLoaded: true, preferences, sessions: [], ...pending, reconcile,
    getCurrent: () => owner === 'first' ? { preferences, sessions: [] } : null,
  });
  owner = 'second';
  pending.release(true);
  await retry;
  assert.deepStrictEqual(calls, []);
});

test('a foreground retry with unchanged identity reconciles after a pending read', async () => {
  const pending = deferredPending();
  const { calls, reconcile } = recordReconciles();
  const retry = retryPendingReminderCancellation({
    stateLoaded: true, preferences, sessions: [], ...pending, reconcile,
    getCurrent: () => ({ preferences, sessions: [] }),
  });
  pending.release(true);
  await retry;
  assert.deepStrictEqual(calls, [[preferences, []]]);
});

test('reminders are left alone when no cancellation is pending', async () => {
  const { calls, reconcile } = recordReconciles();
  await retryPendingReminderCancellation({
    stateLoaded: true,
    preferences,
    sessions: [],
    readPending: async () => false,
    reconcile,
  });
  assert.deepStrictEqual(calls, []);
});

test('a foreground retry forwards the live-state callback so reconciliation can re-read state', async () => {
  const pending = deferredPending();
  const received: unknown[][] = [];
  const reconcile = async (...args: unknown[]) => {
    received.push(args);
  };
  const live = { preferences, sessions: [] as never[] };
  const getCurrent = () => live;
  const retry = retryPendingReminderCancellation({
    stateLoaded: true, preferences, sessions: [], ...pending, reconcile, getCurrent,
  });
  pending.release(true);
  await retry;
  assert.strictEqual(received.length, 1);
  assert.strictEqual(received[0][2], getCurrent);
  assert.strictEqual((received[0][2] as () => unknown)(), live);
});

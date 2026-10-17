import { retryPendingReminderCancellation } from '../src/shared/lib/reminderRetry';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const preferences = { notificationsEnabled: true };

function recordReconciles() {
  const calls: unknown[][] = [];
  const reconcile = async (...args: unknown[]) => {
    calls.push(args);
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

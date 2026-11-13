import { createReminderReconciliationQueue, retryPendingReminderCancellation } from '../src/shared/lib/reminderRetry';
import type { UserPreferences } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');



const preferences = { notificationsEnabled: true } as UserPreferences;

function recordReconciles() {
  const calls: unknown[][] = [];
  const reconcile = async (...args: unknown[]) => {
    calls.push(args);
  };
  return { calls, reconcile };
}

test('a pending reminder cancellation is not retried before saved state has loaded', async () => {
  let reads = 0;
  const ownerId: string | null = null;
  const { calls, reconcile } = recordReconciles();
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: false,
    ownerId,
    getCurrentOwnerId: () => ownerId,
    readPending: async () => {
      reads += 1;
      return true;
    },
    reconcile,
  });
  assert.strictEqual(beforeLoadRetried, false);
  assert.strictEqual(reads, 0);
  assert.deepStrictEqual(calls, []);
});

test('a pending reminder cancellation is not retried after a failed load, which falls back to empty state', async () => {
  const ownerId: string | null = null;
  const { calls, reconcile } = recordReconciles();
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: false,
    ownerId,
    getCurrentOwnerId: () => ownerId,
    readPending: async () => true,
    reconcile,
  });
  assert.strictEqual(beforeLoadRetried, false);
  assert.deepStrictEqual(calls, []);
});

test('a pending cancellation is retried for a signed-out or deleted account so its stale reminders are cancelled', async () => {
  const ownerId: string | null = null;
  const { calls, reconcile } = recordReconciles();
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: true,
    ownerId,
    getCurrentOwnerId: () => ownerId,
    readPending: async () => true,
    reconcile,
  });
  assert.strictEqual(beforeLoadRetried, true);
  assert.deepStrictEqual(calls, [[null]]);
});

test('the saved-state retry reconciles a signed-out account without preferences', async () => {
  const { calls, reconcile } = recordReconciles();
  const getCurrent = () => ({ preferences: undefined, sessions: [] });
  await retryPendingReminderCancellation({
    stateLoaded: true,
    preferences: undefined,
    sessions: [],
    readPending: async () => true,
    reconcile,
    getCurrent,
  });
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0].slice(0, 2), [undefined, []]);
  assert.strictEqual(calls[0][2], getCurrent);
});

test('a pending reminder cancellation is retried once saved state and its owner are loaded', async () => {
  const ownerId = 'account-a';
  const { calls, reconcile } = recordReconciles();
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: true,
    ownerId,
    getCurrentOwnerId: () => ownerId,
    readPending: async () => true,
    reconcile,
  });
  assert.strictEqual(beforeLoadRetried, true);
  assert.deepStrictEqual(calls, [['account-a']]);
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
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0].slice(0, 2), [current.preferences, current.sessions]);
  assert.strictEqual(typeof calls[0][2], 'function');
  assert.deepStrictEqual((calls[0][2] as () => typeof current)(), current);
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
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0].slice(0, 2), [preferences, []]);
  assert.strictEqual(typeof calls[0][2], 'function');
  assert.deepStrictEqual((calls[0][2] as () => unknown)(), { preferences, sessions: [] });
});

test('reminders are left alone when no cancellation is pending', async () => {
  const ownerId = 'account-a';
  const { calls, reconcile } = recordReconciles();
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: true,
    ownerId,
    getCurrentOwnerId: () => ownerId,
    readPending: async () => false,
    reconcile,
  });
  assert.strictEqual(beforeLoadRetried, false);
  assert.deepStrictEqual(calls, []);
});

test('a pending cancellation retry is skipped when the account changes during the marker read', async () => {
  let currentOwner = 'account-a';
  const calls: string[] = [];
  const beforeLoadRetried = await retryPendingReminderCancellation({
    stateLoaded: true,
    ownerId: 'account-a',
    getCurrentOwnerId: () => currentOwner,
    readPending: async () => {
      currentOwner = 'account-b';
      return true;
    },
    reconcile: async () => {
      calls.push(currentOwner);
    },
  });
  assert.strictEqual(beforeLoadRetried, false);
  assert.deepStrictEqual(calls, []);
});

test('reminder reconciliation is serialized and queued work reads the current owner state', async () => {
  let current = {
    ownerId: 'account-a',
    state: { id: 'account-a' },
    ready: true,
    boundary: false,
  };
  let releaseFirst!: () => void;
  let markFirstStarted!: () => void;
  const firstStarted = new Promise<void>(resolve => { markFirstStarted = resolve; });
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const calls: string[] = [];
  const outcomes: boolean[] = [];
  let active = 0;
  let maxActive = 0;

  const queue = createReminderReconciliationQueue({
    getCurrent: () => current,
    reconcile: async (state: { id: string }, ownerId: string) => {
      calls.push(`${ownerId}:${state.id}`);
      active += 1;
      maxActive = Math.max(maxActive, active);
      if (ownerId === 'account-a') {
        markFirstStarted();
        await firstGate;
      }
      active -= 1;
      return true;
    },
    record: async (outcome: boolean) => { outcomes.push(outcome); },
  });

  const first = queue('account-a');
  await firstStarted;
  current = { ownerId: 'account-b', state: { id: 'account-b' }, ready: true, boundary: false };
  const second = queue('account-b');
  releaseFirst();

  assert.strictEqual(await first, false);
  assert.strictEqual(await second, true);
  assert.deepStrictEqual(calls, ['account-a:account-a', 'account-b:account-b']);
  assert.strictEqual(maxActive, 1);
  assert.deepStrictEqual(outcomes, [true]);
});

test('reminder reconciliation reruns with the latest same-owner state before recording success', async () => {
  let current = {
    ownerId: 'account-a',
    state: { id: 'before-preference-edit' },
    ready: true,
    boundary: false,
  };
  let releaseFirst!: () => void;
  let signalFirstStarted!: () => void;
  const firstStarted = new Promise<void>(resolve => { signalFirstStarted = resolve; });
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const calls: string[] = [];
  const outcomes: boolean[] = [];
  const queue = createReminderReconciliationQueue({
    getCurrent: () => current,
    reconcile: async (state: { id: string }, ownerId: string) => {
      calls.push(`${ownerId}:${state.id}`);
      if (state.id === 'before-preference-edit') {
        signalFirstStarted();
        await firstGate;
      }
      return true;
    },
    record: async outcome => { outcomes.push(outcome); },
  });

  const reconciliation = queue('account-a');
  await firstStarted;
  current = {
    ownerId: 'account-a',
    state: { id: 'latest-preference-edit' },
    ready: true,
    boundary: false,
  };
  releaseFirst();

  assert.strictEqual(await reconciliation, true);
  assert.deepStrictEqual(calls, ['account-a:before-preference-edit', 'account-a:latest-preference-edit']);
  assert.deepStrictEqual(outcomes, [true], 'success is recorded only after the latest state reconciles');
});

test('persistent reminder-state churn is bounded and records a pending retry instead of success', async () => {
  let current = { ownerId: 'account-a', state: { revision: 0 }, ready: true, boundary: false };
  let attempts = 0;
  const outcomes: boolean[] = [];
  const queue = createReminderReconciliationQueue({
    getCurrent: () => current,
    reconcile: async () => {
      attempts += 1;
      current = { ...current, state: { revision: attempts } };
      return true;
    },
    record: async outcome => { outcomes.push(outcome); },
  });

  assert.strictEqual(await queue('account-a'), false);
  assert.strictEqual(attempts, 3, 'the bounded queue does not spin under ongoing edits');
  assert.deepStrictEqual(outcomes, [false], 'the retry marker stays pending after the stale passes');
});

test('a failed reminder cancellation is never recorded as successful', async () => {
  const outcomes: boolean[] = [];
  const queue = createReminderReconciliationQueue({
    getCurrent: () => ({ ownerId: 'account-a', state: { id: 'current' }, ready: true, boundary: false }),
    reconcile: async () => false,
    record: async outcome => { outcomes.push(outcome); },
  });

  assert.strictEqual(await queue('account-a'), false);
  assert.deepStrictEqual(outcomes, [false]);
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

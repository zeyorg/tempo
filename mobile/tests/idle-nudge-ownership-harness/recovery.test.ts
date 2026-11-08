import assert from 'assert';
import { createIdleWrapUpNudgeCoordinator } from '../../src/shared/lib/notifications';

// TEM-328 recovery harness. The four "safety:" cases in ownership.test.ts model
// a native layer whose cancellation NEVER succeeds; no JS layer can remove a
// request the OS refuses to remove, so those stay RED by design. These cases
// model the recoverable failures instead: the request has a reserved identity
// before the OS call, and a durable device-local ledger lets a later launch try
// again after the rep record that owned it is gone.

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const ledger = require('../../src/shared/lib/pendingNativeCancels');

type Durable = { record: { screen: 'timer' | 'rate'; idleNudgeId: string | null } | null };

const DUE_IN_MS = 60_000;
const NOW = 1_000_000;
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

function createNative() {
  const pending = new Set<string>();
  const cancelAttempts: string[] = [];
  let failCancels = false;
  let holdResolutions = false;
  const held: Array<() => void> = [];
  return {
    pending,
    cancelAttempts,
    now: () => NOW,
    failCancellations: (on: boolean) => { failCancels = on; },
    holdScheduleResolutions: (on: boolean) => { holdResolutions = on; },
    releaseScheduleResolutions: () => { for (const release of held.splice(0)) release(); },
    schedule: (delaySeconds: number, notificationId?: string): Promise<string | null> => {
      const id = notificationId ?? `idle-${pending.size + 1}`;
      void delaySeconds;
      pending.add(id);
      if (!holdResolutions) return Promise.resolve(id);
      return new Promise<string | null>(resolve => held.push(() => resolve(id)));
    },
    cancel: async (id: string | null): Promise<boolean> => {
      if (id === null) return true;
      cancelAttempts.push(id);
      if (failCancels) return false;
      pending.delete(id);
      return true;
    },
  };
}

function memoryLedger() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); },
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
}

function mountTimer(
  native: ReturnType<typeof createNative>,
  store: ReturnType<typeof memoryLedger>,
  durable: Durable,
  initialId: string | null,
  createId: () => string,
) {
  return createIdleWrapUpNudgeCoordinator({
    initialId,
    createId,
    recordPending: (id: string, dueAtMs: number) => ledger.recordPendingNudgeCancel(store, id, dueAtMs),
    schedule: native.schedule,
    cancel: native.cancel,
    now: native.now,
    onIdChange: id => { durable.record = { screen: 'timer', idleNudgeId: id }; },
  });
}

test('recovery: finish during an unresolved schedule leaves no pending nudge', async () => {
  const native = createNative();
  const store = memoryLedger();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, store, durable, null, () => 'idle-1');

  native.holdScheduleResolutions(true);
  await timer.setMounted(true);
  const due = timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  assert.deepStrictEqual(durable.record, { screen: 'timer', idleNudgeId: 'idle-1' }, 'precondition: identity is durable before the OS call');
  assert.strictEqual(native.pending.has('idle-1'), true, 'precondition: the OS accepted the request');

  // AppRoot's finish writer rates the rep and drops the nudge id.
  durable.record = { screen: 'rate', idleNudgeId: null };
  const unmount = timer.setMounted(false);
  native.releaseScheduleResolutions();
  await Promise.all([due, unmount]);
  await settle();
  assert.deepStrictEqual(native.cancelAttempts, ['idle-1']);
  assert.strictEqual(native.pending.has('idle-1'), false);
});

test('recovery: a launch sweep removes a discarded rep nudge after its cancel failed', async () => {
  const native = createNative();
  const store = memoryLedger();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  const timer = mountTimer(native, store, durable, null, () => 'idle-1');

  await timer.setMounted(true);
  await timer.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  assert.strictEqual(native.pending.has('idle-1'), true, 'precondition: the nudge is live');
  assert.ok(store.data.has('tempo_pending_nudge_cancel:idle-1'), 'precondition: the ledger names the request');

  // Discard clears the only in-app reference, and cancellation fails.
  native.failCancellations(true);
  durable.record = null;
  await timer.setMounted(false);
  await settle();
  assert.strictEqual(native.pending.has('idle-1'), true, 'precondition: the failed cancel left it live');

  // Relaunch: the rep record is gone, so only the ledger can recover it.
  native.failCancellations(false);
  await ledger.sweepPendingNudgeCancels(store, native.cancel, native.now());
  assert.strictEqual(native.pending.has('idle-1'), false, 'the launch sweep must remove the abandoned nudge');
});

test('recovery: a sweep that still fails never claims the nudge was removed', async () => {
  const native = createNative();
  const store = memoryLedger();
  await ledger.recordPendingNudgeCancel(store, 'idle-1', NOW);
  native.pending.add('idle-1');
  native.failCancellations(true);

  await ledger.sweepPendingNudgeCancels(store, native.cancel, NOW);
  assert.strictEqual(native.pending.has('idle-1'), true, 'nothing may claim a request the OS still holds');
  assert.ok(store.data.has('tempo_pending_nudge_cancel:idle-1'), 'the retry record survives for the next launch');

  // Expiry is the only outcome that drops the record; it never reports success.
  await ledger.sweepPendingNudgeCancels(store, native.cancel, NOW + ledger.NUDGE_CANCEL_EXPIRY_MS + 1);
  assert.strictEqual(store.data.has('tempo_pending_nudge_cancel:idle-1'), false);
});

test('recovery: an ending rep cancels only its own reserved identity', async () => {
  const native = createNative();
  const store = memoryLedger();
  const durable: Durable = { record: { screen: 'timer', idleNudgeId: null } };
  let next = 0;
  const oldRep = mountTimer(native, store, durable, null, () => `idle-${++next}`);

  native.holdScheduleResolutions(true);
  await oldRep.setMounted(true);
  const oldDue = oldRep.setDesiredDueAt(native.now() + DUE_IN_MS);
  await settle();
  durable.record = null;
  const oldUnmount = oldRep.setMounted(false);

  native.holdScheduleResolutions(false);
  const newRep = mountTimer(native, store, durable, null, () => `idle-${++next}`);
  await newRep.setMounted(true);
  await newRep.setDesiredDueAt(native.now() + DUE_IN_MS);
  assert.strictEqual(native.pending.has('idle-2'), true, 'precondition: the newer rep owns idle-2');

  native.releaseScheduleResolutions();
  await Promise.all([oldDue, oldUnmount]);
  await settle();
  assert.strictEqual(native.pending.has('idle-1'), false, 'the stale rep cancelled its own request');
  assert.strictEqual(native.pending.has('idle-2'), true, 'the newer rep must survive the stale cancellation');
});

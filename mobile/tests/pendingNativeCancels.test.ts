import assert from 'assert';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
const { createIdleWrapUpNudgeCoordinator } = require('../src/shared/lib/notifications');

function backend() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => { data.set(key, value); },
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
}

async function lateSchedule(success: boolean) {
  const store = backend();
  const ledger = require('../src/shared/lib/pendingNativeCancels');
  let release!: (id: string) => void;
  const scheduled = new Promise<string>(resolve => { release = resolve; });
  const events: string[] = [];
  const coordinator = createIdleWrapUpNudgeCoordinator({
    initialId: null, now: () => 1000, schedule: () => scheduled,
    cancel: async (id: string) => {
      events.push('cancel');
      assert.ok(store.data.has(`tempo_pending_nudge_cancel:${id}`));
      return success;
    },
    recordOrphan: async (id: string, dueAt: number) => {
      events.push('record');
      await ledger.recordPendingNudgeCancel(store, id, dueAt);
    },
    confirmCancelled: async (id: string) => {
      events.push('confirm');
      await ledger.confirmNudgeCancelled(store, id);
    },
    onIdChange: () => {},
  });
  await coordinator.setMounted(true);
  const schedule = coordinator.setDesiredDueAt(2000);
  await Promise.resolve();
  const unmount = coordinator.setMounted(false);
  release('late');
  await Promise.all([schedule, unmount]);
  return { store, events };
}

test('late schedule records before successful cancel and retains the record', async () => {
  const { store, events } = await lateSchedule(true);
  assert.deepStrictEqual(events, ['record', 'cancel', 'confirm']);
  assert.strictEqual(store.data.size, 1);
});

test('late schedule retains record when cancellation fails', async () => {
  const { store, events } = await lateSchedule(false);
  assert.strictEqual(events[0], 'record');
  assert.ok(events.includes('cancel'));
  assert.ok(!events.includes('confirm'));
  assert.deepStrictEqual(JSON.parse(store.data.get('tempo_pending_nudge_cancel:late')!), { id: 'late', dueAtMs: 2000 });
});

test('ledger verifies read-back before reporting a record', async () => {
  const { recordPendingNudgeCancel } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  await assert.rejects(() => recordPendingNudgeCancel({ ...store, getItem: async () => null }, 'lost', 2000));
});

test('sweep retries unexpired records and expires only after 24 hours', async () => {
  const { recordPendingNudgeCancel, sweepPendingNudgeCancels } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  const now = 100_000_000;
  await recordPendingNudgeCancel(store, 'success', now - 86_400_000 + 1);
  await recordPendingNudgeCancel(store, 'failed', now);
  await recordPendingNudgeCancel(store, 'expired', now - 86_400_000 - 1);
  store.data.set('unrelated', 'keep');
  const called: string[] = [];
  await sweepPendingNudgeCancels(store, async (id: string) => { called.push(id); return id === 'success'; }, now);
  await sweepPendingNudgeCancels(store, async (id: string) => { called.push(id); throw new Error('failed'); }, now);
  assert.deepStrictEqual(called.sort(), ['failed', 'failed', 'success', 'success']);
  assert.deepStrictEqual([...store.data.keys()].sort(), ['tempo_pending_nudge_cancel:failed', 'tempo_pending_nudge_cancel:success', 'unrelated']);
});

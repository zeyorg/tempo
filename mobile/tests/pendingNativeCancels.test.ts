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
    initialId: null, now: () => 1000,
    createId: () => 'late',
    recordPending: async (id: string, dueAt: number) => {
      events.push('record');
      await ledger.recordPendingNudgeCancel(store, id, dueAt);
    },
    schedule: () => { events.push('schedule'); return scheduled; },
    cancel: async (id: string) => {
      events.push('cancel');
      assert.ok(store.data.has(`tempo_pending_nudge_cancel:${id}`));
      return success;
    },
    onIdChange: () => {},
  });
  await coordinator.setMounted(true);
  const schedule = coordinator.setDesiredDueAt(2000);
  for (let i = 0; i < 8 && !events.includes('schedule'); i++) await Promise.resolve();
  const unmount = coordinator.setMounted(false);
  release('late');
  await Promise.all([schedule, unmount]);
  return { store, events };
}

test('pre-schedule identity records before the native call and retains the record', async () => {
  const { store, events } = await lateSchedule(true);
  assert.deepStrictEqual(events, ['record', 'schedule', 'cancel']);
  assert.strictEqual(store.data.size, 1);
});

test('a failed cancellation retains the pre-schedule record', async () => {
  const { store, events } = await lateSchedule(false);
  assert.deepStrictEqual(events, ['record', 'schedule', 'cancel', 'cancel']);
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

test('concurrent replacement attempts each keep one durable entry', async () => {
  const { recordPendingNudgeCancel, sweepPendingNudgeCancels } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  await Promise.all([
    recordPendingNudgeCancel(store, 'first', 1_000),
    recordPendingNudgeCancel(store, 'second', 2_000),
  ]);
  assert.deepStrictEqual([...store.data.keys()].sort(), [
    'tempo_pending_nudge_cancel:first',
    'tempo_pending_nudge_cancel:second',
  ]);
  const called: string[] = [];
  await sweepPendingNudgeCancels(store, async (id: string) => { called.push(id); return true; }, 2_000);
  assert.deepStrictEqual(called.sort(), ['first', 'second']);
});

test('sweep never cancels an ID a current or in-flight rep still owns', async () => {
  const { recordPendingNudgeCancel, sweepPendingNudgeCancels } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  const now = 100_000_000;
  await recordPendingNudgeCancel(store, 'current', now);
  await recordPendingNudgeCancel(store, 'orphan', now);
  const called: string[] = [];
  await sweepPendingNudgeCancels(store, async (id: string) => { called.push(id); return true; }, now, ['current']);
  assert.deepStrictEqual(called, ['orphan']);
  assert.ok(store.data.has('tempo_pending_nudge_cancel:current'));
});

test('recurring cancellation records retry without the idle-nudge 24-hour expiry', async () => {
  const { recordPendingRecurringCancel, sweepPendingRecurringCancels } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  await recordPendingRecurringCancel(store, 'old-recurring');
  // The sweep has no clock: a record cannot age out. Only a confirmed native
  // cancellation removes it, matching TEM-327's working policy.
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.strictEqual(await sweepPendingRecurringCancels(store, async () => false), false);
    assert.strictEqual(store.data.get('tempo_pending_recurring_cancel:old-recurring'), 'old-recurring');
  }
  assert.strictEqual(await sweepPendingRecurringCancels(store, async () => true), true);
  assert.strictEqual(store.data.size, 0);
});

test('a recurring retry record survives a fresh module instance and is swept after restart', async () => {
  const store = backend();
  const ledgerPath = require.resolve('../src/shared/lib/pendingNativeCancels');
  const saved = require.cache[ledgerPath];
  const original = require('../src/shared/lib/pendingNativeCancels');
  await original.recordPendingRecurringCancel(store, 'restart-id');
  try {
    // Simulate a process restart: drop the module and load it again against the
    // same durable bytes. No in-memory state may be needed to recover.
    delete require.cache[ledgerPath];
    const restarted = require(ledgerPath);
    const cancelled: string[] = [];
    assert.strictEqual(await restarted.sweepPendingRecurringCancels(store, async (id: string) => {
      cancelled.push(id);
      return true;
    }), true);
    assert.deepStrictEqual(cancelled, ['restart-id']);
    assert.strictEqual(store.data.size, 0);
  } finally {
    delete require.cache[ledgerPath];
    if (saved) require.cache[ledgerPath] = saved;
  }
});

test('clearing confirmed ids leaves another stuck id queued', async () => {
  const { recordPendingRecurringCancel, clearPendingRecurringCancels } = require('../src/shared/lib/pendingNativeCancels');
  const store = backend();
  await recordPendingRecurringCancel(store, 'confirmed');
  await recordPendingRecurringCancel(store, 'still-stuck');
  await clearPendingRecurringCancels(store, (id: string) => id === 'confirmed');
  assert.deepStrictEqual([...store.data.keys()], ['tempo_pending_recurring_cancel:still-stuck']);
});

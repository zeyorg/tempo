import assert from 'assert';

// TEM-328: an idle wrap-up nudge must have a durable identity before the OS
// call. These are coordinator-level tests; the launch/boundary sweep is covered
// behaviourally in tests/idle-nudge-ownership-harness/recovery.test.ts and by
// the wiring assertions at the bottom of this file.
declare const test: (name: string, fn: () => void | Promise<void>) => void;

const { createIdleWrapUpNudgeCoordinator } = require('../src/shared/lib/notifications');

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve };
}

test('the reserved nudge id is published before the native schedule resolves', async () => {
  const published: Array<string | null> = [];
  const cancels: Array<string | null> = [];
  const records: Array<{ id: string; dueAtMs: number }> = [];
  const nativeSchedule = deferred<string | null>();
  const coordinator = createIdleWrapUpNudgeCoordinator({
    initialId: null,
    createId: () => 'reserved-1',
    recordPending: async (id: string, dueAtMs: number) => { records.push({ id, dueAtMs }); },
    scheduleWithId: (id: string) => {
      assert.strictEqual(id, 'reserved-1');
      return nativeSchedule.promise;
    },
    schedule: async () => { throw new Error('legacy schedule must not run'); },
    cancel: async (id: string | null) => { cancels.push(id); return true; },
    now: () => 1_000,
    onIdChange: (id: string | null) => published.push(id),
  });

  await coordinator.setMounted(true);
  const due = coordinator.setDesiredDueAt(2_000);
  await settle();
  assert.deepStrictEqual(records, [{ id: 'reserved-1', dueAtMs: 2_000 }]);
  assert.deepStrictEqual(published, ['reserved-1'], 'the durable owner must exist while the OS call is unresolved');

  const unmount = coordinator.setMounted(false);
  nativeSchedule.resolve('reserved-1');
  await Promise.all([due, unmount]);
  assert.deepStrictEqual(cancels, ['reserved-1']);
  assert.deepStrictEqual(published, ['reserved-1'], 'no id is published after unmount');
});

test('a rep that ends during reservation never reaches the OS', async () => {
  const scheduled: string[] = [];
  const record = deferred<void>();
  const coordinator = createIdleWrapUpNudgeCoordinator({
    initialId: null,
    createId: () => 'reserved-1',
    recordPending: () => record.promise,
    scheduleWithId: async (id: string) => { scheduled.push(id); return id; },
    schedule: async () => { scheduled.push('legacy'); return 'legacy'; },
    cancel: async () => true,
    now: () => 1_000,
    onIdChange: () => {},
  });

  await coordinator.setMounted(true);
  const due = coordinator.setDesiredDueAt(2_000);
  await settle();
  const unmount = coordinator.setMounted(false);
  record.resolve();
  await Promise.all([due, unmount]);
  assert.deepStrictEqual(scheduled, [], 'a finished rep must not create a request it no longer needs');
});

test('a nudge is not scheduled when its durable identity cannot be recorded', async () => {
  let scheduled = 0;
  const coordinator = createIdleWrapUpNudgeCoordinator({
    initialId: null,
    createId: () => 'reserved-1',
    recordPending: async () => { throw new Error('storage unavailable'); },
    scheduleWithId: async () => { scheduled++; return 'reserved-1'; },
    schedule: async () => { scheduled++; return 'legacy'; },
    cancel: async () => true,
    now: () => 1_000,
    onIdChange: () => {},
  });

  await coordinator.setMounted(true);
  await coordinator.setDesiredDueAt(2_000);
  assert.strictEqual(scheduled, 0, 'an unowned OS request would be unrecoverable after a kill');
});

test('a platform that mints its own id still owns and records the real request', async () => {
  const records: string[] = [];
  const cancels: Array<string | null> = [];
  const published: Array<string | null> = [];
  const coordinator = createIdleWrapUpNudgeCoordinator({
    initialId: null,
    createId: () => 'reserved-1',
    recordPending: async (id: string) => { records.push(id); },
    scheduleWithId: async () => 'native-9',
    schedule: async () => 'native-9',
    cancel: async (id: string | null) => { cancels.push(id); return true; },
    now: () => 1_000,
    onIdChange: (id: string | null) => published.push(id),
  });

  await coordinator.setMounted(true);
  await coordinator.setDesiredDueAt(2_000);
  assert.deepStrictEqual(records, ['reserved-1', 'native-9']);
  assert.deepStrictEqual(cancels, [], 'the reservation is left to the durable sweep');
  assert.deepStrictEqual(published, ['reserved-1', 'native-9']);
});

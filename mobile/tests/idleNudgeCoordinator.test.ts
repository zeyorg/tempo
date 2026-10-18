import assert from 'assert';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const { createIdleWrapUpNudgeCoordinator } = require('../src/shared/lib/notifications');

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => { resolve = yes; });
  return { promise, resolve: (value: T) => resolve(value) };
}

function createScheduler() {
  let now = 1_000_000;
  let nextId = 0;
  const active = new Set<string>();
  const scheduled: Array<{ delay: number; result: ReturnType<typeof deferred<string | null>> }> = [];
  const cancellations: Array<{ id: string; result: ReturnType<typeof deferred<boolean>> }> = [];
  let scheduleDeferred = false;
  let cancelDeferred = false;
  let cancelShouldFail = false;

  return {
    active,
    scheduled,
    cancellations,
    now: () => now,
    advance: (milliseconds: number) => { now += milliseconds; },
    deferSchedules: (value: boolean) => { scheduleDeferred = value; },
    deferCancellations: (value: boolean) => { cancelDeferred = value; },
    failCancellation: (value: boolean) => { cancelShouldFail = value; },
    schedule: (delay: number) => {
      const result = deferred<string | null>();
      scheduled.push({ delay, result });
      const id = `nudge-${++nextId}`;
      if (scheduleDeferred) return result.promise.then(resolvedId => {
        if (resolvedId) active.add(resolvedId);
        return resolvedId;
      });
      active.add(id);
      result.resolve(id);
      return Promise.resolve(id);
    },
    cancel: (id: string | null) => {
      if (id === null) return Promise.resolve(true);
      const result = deferred<boolean>();
      cancellations.push({ id, result });
      if (cancelDeferred) return result.promise.then(success => {
        if (success) active.delete(id);
        return success;
      });
      const success = !cancelShouldFail;
      if (success) active.delete(id);
      result.resolve(success);
      return Promise.resolve(success);
    },
    resolveSchedule: (index: number, id?: string | null) => {
      const call = scheduled[index];
      assert.ok(call, `schedule call ${index} exists`);
      const generated = id ?? `resolved-${index + 1}`;
      if (id === null) call.result.resolve(null);
      else call.result.resolve(generated);
      return generated;
    },
    resolveCancel: (index: number, success: boolean) => {
      const call = cancellations[index];
      assert.ok(call, `cancellation call ${index} exists`);
      call.result.resolve(success);
    },
  };
}

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function makeController(scheduler: ReturnType<typeof createScheduler>, initialId: string | null = null) {
  const changes: Array<string | null> = [];
  const controller = createIdleWrapUpNudgeCoordinator({
    initialId,
    schedule: scheduler.schedule,
    cancel: scheduler.cancel,
    now: scheduler.now,
    onIdChange: (id: string | null) => changes.push(id),
  });
  return { controller, changes };
}

test('idle nudge coordinator waits for cancellation and computes the deadline after the wait', async () => {
  const scheduler = createScheduler();
  scheduler.active.add('old');
  scheduler.deferCancellations(true);
  const { controller } = makeController(scheduler, 'old');
  await controller.setMounted(true);

  const first = controller.setDesiredDueAt(scheduler.now() + 20_000);
  await settle();
  assert.deepStrictEqual(scheduler.cancellations.map(call => call.id), ['old']);
  const second = controller.setDesiredDueAt(scheduler.now() + 25_000);
  const third = controller.setDesiredDueAt(scheduler.now() + 30_000);
  assert.strictEqual(scheduler.scheduled.length, 0, 'a replacement cannot start while cancellation is unresolved');

  scheduler.advance(5_000);
  scheduler.resolveCancel(0, true);
  await Promise.all([first, second, third]);
  assert.deepStrictEqual(scheduler.scheduled.map(call => call.delay), [25]);
  assert.strictEqual(scheduler.active.size, 1);
});

test('idle nudge coordinator retains a failed cancellation and never creates a duplicate', async () => {
  const scheduler = createScheduler();
  scheduler.active.add('old');
  scheduler.failCancellation(true);
  const { controller, changes } = makeController(scheduler, 'old');
  await controller.setMounted(true);

  await controller.setDesiredDueAt(scheduler.now() + 40_000);
  assert.deepStrictEqual([...scheduler.active], ['old']);
  assert.strictEqual(scheduler.scheduled.length, 0);
  assert.ok(!changes.includes(null), 'failed cancellation must not relinquish the old request ID');

  scheduler.failCancellation(false);
  await controller.setDesiredDueAt(scheduler.now() + 50_000);
  assert.strictEqual(scheduler.scheduled.length, 1);
  assert.strictEqual(scheduler.active.size, 1);
});

test('idle nudge coordinator cancels a superseded in-flight schedule before replacing it', async () => {
  const scheduler = createScheduler();
  scheduler.deferSchedules(true);
  const { controller, changes } = makeController(scheduler);
  await controller.setMounted(true);

  const first = controller.setDesiredDueAt(scheduler.now() + 60_000);
  await settle();
  assert.strictEqual(scheduler.scheduled.length, 1);
  const second = controller.setDesiredDueAt(scheduler.now() + 90_000);
  assert.strictEqual(scheduler.scheduled.length, 1, 'a correction during scheduling is serialized');

  scheduler.deferSchedules(false);
  scheduler.resolveSchedule(0, 'superseded');
  await Promise.all([first, second]);
  assert.deepStrictEqual(scheduler.cancellations.map(call => call.id), ['superseded']);
  assert.deepStrictEqual(scheduler.scheduled.map(call => call.delay), [60, 90]);
  assert.deepStrictEqual([...scheduler.active], ['nudge-2']);
  assert.ok(!changes.includes('superseded'), 'superseded request IDs are never published');
});

test('idle nudge coordinator handles past deadlines, pause/resume, and unmount without stale publication', async () => {
  const scheduler = createScheduler();
  const { controller, changes } = makeController(scheduler);
  await controller.setMounted(true);

  await controller.setDesiredDueAt(scheduler.now());
  assert.strictEqual(scheduler.scheduled.length, 0, 'a deadline that has arrived is not scheduled');

  await controller.setDesiredDueAt(scheduler.now() + 10_000);
  assert.deepStrictEqual(scheduler.scheduled.map(call => call.delay), [10]);
  const activeId = [...scheduler.active][0];
  await controller.setDesiredDueAt(null);
  assert.deepStrictEqual([...scheduler.active], []);
  await controller.setDesiredDueAt(scheduler.now() + 5_000);
  assert.deepStrictEqual(scheduler.scheduled.map(call => call.delay), [10, 5]);

  scheduler.deferCancellations(true);
  const unmount = controller.setMounted(false);
  await settle();
  const lastCancellation = scheduler.cancellations.at(-1);
  assert.strictEqual(lastCancellation?.id, 'nudge-2');
  scheduler.resolveCancel(scheduler.cancellations.length - 1, true);
  await unmount;
  assert.deepStrictEqual([...scheduler.active], []);
  assert.ok(changes.includes(activeId), 'active nudge ownership is reported while mounted');
});

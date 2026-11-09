import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { createRepSaveHarness } from './repSaveHarness';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('a failed rep write remains pending until retry completes its caller', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let attempts = 0;
  let completed = false;
  let rejected = false;
  let failures = 0;
  const result = barrier.runExact(() => {
    if (++attempts === 1) throw new Error('temporary storage failure');
  }, () => { failures++; });
  const settled = result.then(value => { completed = value; }, () => { rejected = true; });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.strictEqual(failures, 1, 'the caller must be notified while the failed write is retained');
  assert.strictEqual(rejected, false, 'the completion must remain pending while the failed write is retained');
  assert.strictEqual(completed, false);
  assert.strictEqual(await barrier.retry(), true);
  await settled;
  assert.strictEqual(completed, true);
  assert.strictEqual(attempts, 2);
});

test('a retained rep queued behind a failed write waits until the queue retries successfully', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let earlierAttempts = 0;
  const earlier = barrier.runExact(() => {
    if (++earlierAttempts < 3) throw new Error('earlier write failed');
  });
  await assert.rejects(earlier, /earlier write failed/);
  let writes = 0;
  const rep = barrier.runExact(() => { writes++; }, () => {});
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(writes, 0);
  assert.equal(await barrier.retry(), true);
  assert.equal(await rep, true);
  assert.equal(writes, 1);
});

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('a retained save that succeeds on retry completes once and clears recovery once', async () => {
  const harness = createRepSaveHarness({ writes: ['transient', 'ok'] });
  const pending = harness.save();
  await settle();
  assert.equal(harness.calls.alerts.length, 1, 'the transient failure is shown while the save is retained');
  assert.equal(harness.calls.sessionCleared, 0);
  assert.equal(await harness.barrier.retry(), true);
  assert.equal(await pending, undefined);
  assert.equal(harness.calls.alerts.length, 1);
  assert.equal(harness.calls.saveAttempts, 2);
  assert.equal(harness.calls.persisted.length, 1);
  assert.deepEqual(harness.calls.activeRepWrites, [null]);
  assert.equal(harness.calls.sessionCleared, 1);
  assert.equal(harness.calls.navigations, 1);
  assert.equal(harness.barrier.hasPending(), false);
});

test('repeated transient retry failures raise one notice and keep the save pending until it settles', async () => {
  const harness = createRepSaveHarness({ writes: ['transient', 'transient', 'transient', 'ok'] });
  const pending = harness.save();
  await settle();
  assert.equal(harness.calls.alerts.length, 1);
  await assert.rejects(harness.barrier.retry(), /transient write failure/);
  await assert.rejects(harness.barrier.retry(), /transient write failure/);
  assert.equal(harness.calls.alerts.length, 1, 'a second failed retry must not re-alert');
  assert.equal(harness.barrier.hasPending(), true, 'the save stays pending while it retries');
  assert.equal(harness.calls.sessionCleared, 0);
  assert.equal(await harness.barrier.retry(), true);
  assert.equal(await pending, undefined);
  assert.equal(harness.calls.alerts.length, 1);
  assert.equal(harness.calls.sessionCleared, 1);
  assert.equal(harness.calls.navigations, 1);
});

for (const deletion of ['rep', 'history'] as const) {
  test(`a retained rep save does not undo a newer ${deletion} deletion on retry`, async () => {
    const harness = createRepSaveHarness({ writes: ['transient', 'ok'] });
    const pending = harness.save();
    await settle();
    // Inject the latest account state, as reconciliation can do while storage retries.
    if (deletion === 'rep') harness.userState().sessionTombstones = [{ id: 'rep-1', deletedAt: 2000 }];
    else harness.userState().sessionHistoryResetAt = 2000;
    await harness.barrier.retry();
    assert.strictEqual(await pending, false);
    assert.strictEqual(harness.calls.saveAttempts, 1, 'do not dispatch a second write for the deleted rep');
    assert.deepStrictEqual(harness.calls.persisted, []);
    assert.deepStrictEqual(harness.userState().sessions, []);
    assert.deepStrictEqual(harness.calls.activeRepWrites, [], 'keep recovery available instead of claiming completion');
    assert.strictEqual(harness.calls.sessionCleared, 0);
    assert.strictEqual(harness.calls.navigations, 0);
  });
}

test('a merge conflict returns false once, shows one notice, and publishes nothing', async () => {
  const harness = createRepSaveHarness({ conflict: true });
  const result = await harness.save();
  assert.equal(result, false);
  assert.equal(harness.calls.alerts.length, 1);
  assert.equal(harness.calls.saveAttempts, 0);
  assert.deepEqual(harness.calls.activeRepWrites, []);
  assert.equal(harness.calls.sessionCleared, 0);
  assert.equal(harness.calls.navigations, 0);
  assert.equal(harness.userState().sessions.length, 1, 'the conflicting session stays untouched');
});

test('a durable save that stops publishing returns saved-stopped, not false', async () => {
  let guardChecks = 0;
  const harness = createRepSaveHarness({
    integration: {
      ratingOperationGuard: () => guardChecks++ < 1,
    },
  });
  const result = await harness.save();
  assert.equal(result, 'saved-stopped');
  assert.equal(harness.calls.saveAttempts, 1);
  assert.equal(harness.calls.persisted.length, 1);
  assert.equal(harness.calls.alerts.length, 0);
  assert.equal(harness.calls.sessionCleared, 0);
});

import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

test('a failed startup read blocks every guarded write until a later read succeeds', async () => {
  const barrier = createPersistenceBarrier();
  const persisted: string[] = [];

  try {
    await Promise.reject(new Error('temporary AsyncStorage read failure'));
    barrier.markLoadSucceeded();
  } catch {
    // AppRoot keeps the barrier closed when its startup read rejects.
  }
  const blocked = await barrier.run(() => {
    persisted.push('empty fallback');
  });

  assert.strictEqual(blocked, false);
  assert.deepStrictEqual(persisted, [] as string[]);

  barrier.markLoadSucceeded();
  const saved = await barrier.run(() => {
    persisted.push('loaded state');
  });

  assert.strictEqual(saved, true);
  assert.deepStrictEqual(persisted, ['loaded state']);
});

test('a failed write remains pending and succeeds on an explicit retry', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let attempts = 0;
  const operation = async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('temporary write failure');
  };

  await assert.rejects(() => barrier.run(operation), /temporary write failure/);
  assert.strictEqual(barrier.hasPending(), true);
  assert.strictEqual(await barrier.retry(), true);
  assert.strictEqual(attempts, 2);
  assert.strictEqual(barrier.hasPending(), false);
});

test('newer queued state supersedes an older unsaved operation', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const persisted: string[] = [];
  let release: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });

  const blocker = barrier.runExact(async () => {
    await gate;
    persisted.push('blocker');
  });
  const older = barrier.run(() => {
    persisted.push('old');
  });
  const newer = barrier.run(() => {
    persisted.push('new');
  });
  release!();
  await Promise.all([blocker, older, newer]);

  assert.deepStrictEqual(persisted, ['blocker', 'new']);
});

test('an exact write is acknowledged only after its own operation succeeds', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const persisted: string[] = [];
  let release: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });

  const blocker = barrier.run(async () => {
    await gate;
    persisted.push('before');
  });
  const exact = barrier.runExact(() => {
    persisted.push('completed-session');
  });
  const later = barrier.run(() => {
    persisted.push('later-autosave');
  });

  let exactAcknowledged = false;
  void exact.then(() => { exactAcknowledged = true; });
  await Promise.resolve();
  assert.strictEqual(exactAcknowledged, false);
  release!();
  await Promise.all([blocker, exact, later]);

  assert.deepStrictEqual(persisted, ['before', 'completed-session', 'later-autosave']);
  assert.strictEqual(exactAcknowledged, true);
});

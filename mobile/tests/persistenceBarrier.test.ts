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

test('an immediate retry joins a synchronous write failure before a later retry succeeds', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let attempts = 0;
  const write = barrier.runExact(() => {
    attempts += 1;
    if (attempts === 1) throw new Error('synchronous failure');
  });
  const failure = assert.rejects(write, /synchronous failure/);
  const retry = assert.rejects(barrier.retry(), /synchronous failure/);
  await Promise.all([failure, retry]);
  assert.strictEqual(attempts, 1);
  assert.strictEqual(await barrier.retry(), true);
  assert.strictEqual(attempts, 2);
});

test('a reentrant retry waits for its operation and can be observed without awaiting it', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let retry!: Promise<boolean>;
  const write = barrier.runExact(async () => {
    retry = barrier.retry();
    await gate;
  });
  await Promise.resolve();
  let retrySettled = false;
  void retry.then(() => { retrySettled = true; });
  await Promise.resolve();
  assert.strictEqual(retrySettled, false);
  release();
  assert.strictEqual(await write, true);
  assert.strictEqual(await retry, true);
});

test('retry waits for an in-flight failure and preserves queued writes', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let attempts = 0;
  const saved: string[] = [];
  const first = barrier.runExact(async () => {
    attempts += 1;
    if (attempts === 1) {
      await gate;
      throw new Error('write failed');
    }
    saved.push('first');
  });
  const firstFailure = assert.rejects(first, /write failed/);
  const second = barrier.runExact(() => { saved.push('second'); });
  let settled = false;
  const retry = barrier.retry();
  const retryResult = retry.then(() => { settled = true; return null; }, error => { settled = true; return error; });
  await Promise.resolve();
  assert.strictEqual(settled, false);
  release();
  await firstFailure;
  assert.match((await retryResult).message, /write failed/);
  assert.strictEqual(barrier.hasPending(), true);
  assert.deepStrictEqual(saved, []);
  assert.strictEqual(await barrier.retry(), true);
  assert.strictEqual(await second, true);
  assert.deepStrictEqual(saved, ['first', 'second']);
  assert.strictEqual(barrier.hasPending(), false);
});

test('concurrent retries wait for all queued writes to succeed', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let releaseFirst!: () => void;
  let releaseSecond!: () => void;
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const secondGate = new Promise<void>(resolve => { releaseSecond = resolve; });
  const saved: string[] = [];
  const first = barrier.run(async () => { await firstGate; saved.push('first'); });
  const second = barrier.runExact(async () => { await secondGate; saved.push('second'); });
  let settled = false;
  const retries = Promise.all([barrier.retry(), barrier.retry()]);
  void retries.then(() => { settled = true; });
  releaseFirst();
  await first;
  await Promise.resolve();
  assert.strictEqual(settled, false);
  assert.deepStrictEqual(saved, ['first']);
  releaseSecond();
  assert.strictEqual(await second, true);
  assert.deepStrictEqual(await retries, [true, true]);
  assert.deepStrictEqual(saved, ['first', 'second']);
  assert.strictEqual(barrier.hasPending(), false);
  assert.strictEqual(await barrier.retry(), false);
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

test('a retained completion rejects on terminal retry and blocks new submissions', async () => {
  class TerminalError extends Error {}
  const barrier = createPersistenceBarrier(error => error instanceof TerminalError);
  barrier.markLoadSucceeded();
  let attempts = 0;
  let notify!: () => void;
  const failed = new Promise<void>(resolve => { notify = resolve; });
  const result = barrier.runExact(() => {
    attempts++;
    if (attempts === 1) throw new Error('ambiguous write');
    throw new TerminalError('terminal');
  }, notify);
  const rejected = assert.rejects(result, /terminal/);
  await failed;
  await assert.rejects(barrier.retry(), /terminal/);
  await rejected;
  await assert.rejects(barrier.runExact(() => { attempts++; }), /terminal/);
  assert.strictEqual(attempts, 2);
});

test('each failed retry of a retained completion notifies its caller again', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let attempts = 0;
  const noticesAtAttempt: number[] = [];
  const result = barrier.runExact(() => {
    attempts++;
    if (attempts <= 2) throw new Error(`transient ${attempts}`);
  }, () => { noticesAtAttempt.push(attempts); });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepStrictEqual(noticesAtAttempt, [1]);
  await assert.rejects(barrier.retry(), /transient 2/);
  assert.deepStrictEqual(noticesAtAttempt, [1, 2]);
  assert.strictEqual(await barrier.retry(), true);
  assert.strictEqual(await result, true);
  assert.strictEqual(attempts, 3);
});

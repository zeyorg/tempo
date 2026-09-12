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
  assert.deepStrictEqual(persisted, []);

  barrier.markLoadSucceeded();
  const saved = await barrier.run(() => {
    persisted.push('loaded state');
  });

  assert.strictEqual(saved, true);
  assert.deepStrictEqual(persisted, ['loaded state']);
});

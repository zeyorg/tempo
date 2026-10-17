import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('hasLoadSucceeded is false until the load is marked successful, so a failed load never counts as loaded', () => {
  const barrier = createPersistenceBarrier();
  assert.strictEqual(barrier.hasLoadSucceeded(), false);
  barrier.markLoadSucceeded();
  assert.strictEqual(barrier.hasLoadSucceeded(), true);
});

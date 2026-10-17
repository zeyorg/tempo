import { runQueued } from './run-tests.cjs';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const silent = { log: () => {}, error: () => {} };

test('a test that never settles fails by name, and the tests after it still run', async () => {
  const result = await runQueued(
    [
      { name: 'hangs', fn: () => new Promise<void>(() => {}) },
      { name: 'passes', fn: () => {} },
    ],
    { timeoutMs: 50, log: silent },
  );
  assert.deepStrictEqual(result.failed, ['hangs']);
  assert.deepStrictEqual(result.passed, ['passes']);
  assert.strictEqual(result.total, 2);
});

test('a test that throws fails by name without stopping the run', async () => {
  const result = await runQueued(
    [
      { name: 'throws', fn: () => { throw new Error('boom'); } },
      { name: 'passes', fn: () => {} },
    ],
    { timeoutMs: 50, log: silent },
  );
  assert.deepStrictEqual(result.failed, ['throws']);
  assert.deepStrictEqual(result.passed, ['passes']);
});

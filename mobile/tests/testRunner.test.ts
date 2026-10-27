import { isTestRunSuccessful, runQueued } from './run-tests.cjs';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const silent = { log: () => {}, error: () => {} };

test('the runner rejects an empty suite and only passes when every discovered test passes', () => {
  assert.strictEqual(isTestRunSuccessful({ passed: [], failed: [], total: 0 }), false);
  assert.strictEqual(isTestRunSuccessful({ passed: ['one'], failed: [], total: 1 }), true);
  assert.strictEqual(isTestRunSuccessful({ passed: ['one'], failed: ['two'], total: 2 }), false);
  assert.strictEqual(isTestRunSuccessful({ passed: [], failed: ['one'], total: 1 }), false);
  assert.strictEqual(isTestRunSuccessful({ passed: ['one'], failed: [], total: 2 }), false);
});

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

// Read at load, before any test changes the zone, so this is the host's own offset.
const hostOffsetMinutes = new Date('2026-10-27T00:00:00Z').getTimezoneOffset();

test('a test that changes the time zone does not leak it into the tests after it', async () => {
  const offsets: number[] = [];
  const result = await runQueued(
    [
      { name: 'changes the zone', fn: () => { process.env.TZ = 'Etc/GMT+12'; delete process.env.TZ; } },
      { name: 'reads the zone', fn: () => { offsets.push(new Date('2026-10-27T00:00:00Z').getTimezoneOffset()); } },
    ],
    { timeoutMs: 50, log: silent },
  );
  assert.deepStrictEqual(result.failed, []);
  assert.deepStrictEqual(offsets, [hostOffsetMinutes]);
});

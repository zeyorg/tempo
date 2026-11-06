import fs from 'fs';
import path from 'path';
import ts from 'typescript';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('persistence retry continues after two failures and stops on success', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const schedulePersistenceRetry = ');
  const end = source.indexOf('  // F-058', start);
  assert.ok(start >= 0 && end > start);
  const code = ts.transpileModule(source.slice(start, end) + '\nreturn schedulePersistenceRetry;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const timers: Array<{ callback: () => void; delay: number }> = [];
  let attempts = 0;
  let pending = true;
  const refs = {
    persistenceRetryTimerRef: { current: null },
    persistenceRetryCountRef: { current: 0 },
    persistenceRetryMountedRef: { current: true },
    ownerIdRef: { current: 'a' },
    activeRepGenerationRef: { current: 0 },
    persistenceBarrierRef: { current: { hasPending: () => pending, hasTerminalError: () => false, retry: async () => { attempts += 1; if (attempts < 3) throw new Error('failed'); pending = false; return true; } } },
    showActiveRepWriteFailure: () => {},
    useCallback: (fn: unknown) => fn,
    setTimeout: (callback: () => void, delay: number) => { const timer = { callback, delay }; timers.push(timer); return timer; },
    console: { warn: () => {} },
  };
  const schedule = new Function(...Object.keys(refs), code)(...Object.values(refs)) as () => void;
  schedule();
  for (let i = 0; i < 3; i += 1) {
    assert.ok(timers.length, `retry ${i + 1} must be scheduled`);
    timers.shift()!.callback();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.strictEqual(attempts, 3);
  assert.strictEqual(pending, false);
  assert.strictEqual(timers.length, 0);
});


function makeRetryHarness() {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const schedulePersistenceRetry = ');
  const end = source.indexOf('  // F-058', start);
  const code = ts.transpileModule(source.slice(start, end) + '\nreturn schedulePersistenceRetry;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const timers: Array<{ callback: () => void; delay: number }> = [];
  let attempts = 0;
  const refs = {
    persistenceRetryTimerRef: { current: null },
    persistenceRetryCountRef: { current: 0 },
    persistenceRetryMountedRef: { current: true },
    ownerIdRef: { current: 'a' },
    activeRepGenerationRef: { current: 0 },
    persistenceBarrierRef: { current: { hasPending: () => true, hasTerminalError: () => false, retry: async () => { attempts += 1; throw new Error('failed'); } } },
    showActiveRepWriteFailure: () => {},
    useCallback: (fn: unknown) => fn,
    setTimeout: (callback: () => void, delay: number) => { const timer = { callback, delay }; timers.push(timer); return timer; },
    console: { warn: () => {} },
  };
  const schedule = new Function(...Object.keys(refs), code)(...Object.values(refs)) as () => void;
  return { refs, timers, schedule, attempts: () => attempts };
}

test('persistent failures use capped backoff with at most one timer', async () => {
  const h = makeRetryHarness();
  const delays = [];
  h.schedule();
  h.schedule();
  for (let i = 0; i < 8; i += 1) {
    assert.strictEqual(h.timers.length, 1);
    const timer = h.timers.shift()!;
    delays.push(timer.delay);
    timer.callback();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepStrictEqual(delays, [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
});

test('owner generation change invalidates the old timer before a new retry', async () => {
  const h = makeRetryHarness();
  h.schedule();
  h.refs.ownerIdRef.current = 'b';
  h.refs.activeRepGenerationRef.current += 1;
  h.timers.shift()!.callback();
  assert.strictEqual(h.attempts(), 0);
  assert.strictEqual(h.timers.length, 1);
  h.timers.shift()!.callback();
  await new Promise(resolve => setImmediate(resolve));
  assert.strictEqual(h.attempts(), 1);
});

test('unmount prevents retry and rescheduling after an in-flight failure', async () => {
  const h = makeRetryHarness();
  h.schedule();
  h.timers.shift()!.callback();
  h.refs.persistenceRetryMountedRef.current = false;
  await new Promise(resolve => setImmediate(resolve));
  assert.strictEqual(h.timers.length, 0);
  h.schedule();
  assert.strictEqual(h.timers.length, 0);
});

test('queued ordinary writes do not write after the cache owner changes', async () => {
  const { createPersistenceBarrier } = await import('../src/shared/lib/persistenceBarrier');
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const persistUserState = ');
  const end = source.indexOf('  const schedulePersistenceRetry = ', start);
  const code = ts.transpileModule(source.slice(start, end) + '\nreturn persistUserState;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ownerIdRef = { current: 'a' };
  const userStateRef = { current: { value: 'initial' } };
  let writes = 0;
  const persist = new Function('useCallback', 'persistenceBarrierRef', 'ownerIdRef', 'userStateRef', 'saveUserState', code)(
    (fn: unknown) => fn, { current: barrier }, ownerIdRef, userStateRef,
    async () => { writes += 1; throw new Error('storage failure'); },
  ) as (owner: string) => Promise<boolean>;
  await assert.rejects(persist('a'));
  ownerIdRef.current = 'b';
  await barrier.retry();
  assert.strictEqual(writes, 1);
  assert.strictEqual(barrier.hasPending(), false);
});

test('queued ordinary writes keep their cache owner across an authentication change that leaves the owner unchanged', async () => {
  const { createPersistenceBarrier } = await import('../src/shared/lib/persistenceBarrier');
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const persistUserState = ');
  const end = source.indexOf('  const schedulePersistenceRetry = ', start);
  const code = ts.transpileModule(source.slice(start, end) + '\nreturn persistUserState;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ownerIdRef = { current: 'a' };
  const revenueCatAccountGenerationRef = { current: 0 };
  const userStateRef = { current: { value: 'initial' } };
  const owners: string[] = [];
  const persist = new Function('useCallback', 'persistenceBarrierRef', 'ownerIdRef', 'userStateRef', 'saveUserState', code)(
    (fn: unknown) => fn, { current: barrier }, ownerIdRef, userStateRef,
    async (_state: object, owner: string) => { owners.push(owner); if (owners.length === 1) throw new Error('storage failure'); },
  ) as (owner: string) => Promise<boolean>;
  await assert.rejects(persist('a'));
  // A sign-in attempt to another account and its rollback move the auth generation twice. The cache owner
  // never changes, so the retained edit still belongs to account a and must be saved under account a.
  revenueCatAccountGenerationRef.current += 2;
  assert.strictEqual(await barrier.retry(), true);
  assert.deepStrictEqual(owners, ['a', 'a']);
  assert.strictEqual(barrier.hasPending(), false);
});


test('failed boundary cleanup preserves newest queued state for the same authenticated owner', async () => {
  const { createPersistenceBarrier } = await import('../src/shared/lib/persistenceBarrier');
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('  const persistUserState = ');
  const end = source.indexOf('  const schedulePersistenceRetry = ', start);
  const code = ts.transpileModule(source.slice(start, end) + '\nreturn persistUserState;', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ownerIdRef = { current: 'a' };
  const userStateRef = { current: { value: 'old' } };
  let release!: () => void;
  let began!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { began = resolve; });
  const writes: string[] = [];
  const persist = new Function('useCallback', 'persistenceBarrierRef', 'ownerIdRef', 'userStateRef', 'saveUserState', code)(
    (fn: unknown) => fn, { current: barrier }, ownerIdRef, userStateRef,
    async (state: { value: string }) => {
      writes.push(state.value);
      if (writes.length === 1) { began(); await gate; throw new Error('initial failure'); }
    },
  ) as (owner: string) => Promise<boolean>;
  const first = persist('a');
  const failure = assert.rejects(first, /initial failure/);
  await started;
  // Account cleanup failed. The newest edit for the same owner must survive
  // the earlier write failure and persist after storage recovers.
  userStateRef.current = { value: 'newest' };
  const newest = persist('a');
  release();
  await failure;
  await barrier.retry();
  await newest;
  assert.deepStrictEqual(writes, ['old', 'newest', 'newest']);
  assert.strictEqual(barrier.hasPending(), false);
});

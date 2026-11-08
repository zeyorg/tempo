import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

type State = { marker: string; plannedReps: string[] };
function harness(onWrite: (state: State, count: number, env: { current: State; guard: boolean; owner: string }) => void) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  assert.ok(start >= 0 && end > start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const env = { current: { marker: 'initial', plannedReps: [] } as State, guard: true, owner: 'a' };
  const ownerIdRef = { get current() { return env.owner; } };
  const userStateRef = { get current() { return env.current; }, set current(value: State) { env.current = value; } };
  let disk: State | undefined;
  let writes = 0;
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef: { current: 0 },
    ownerIdRef, userStateRef, persistenceBarrierRef: { current: barrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { env.current = update(env.current); },
    saveUserState: async (state: State) => { onWrite(state, ++writes, env); disk = state; },
    schedulePersistenceRetry: () => {}, Alert: { alert: () => {} },
    activeRepGenerationRef: { current: 0 },
    isAccountBoundaryInProgress: () => false,
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  return { env, barrier, persist, disk: () => disk, writes: () => writes };
}

test('invalidated draft during a successful stale write does not leave older same-owner data on disk', async () => {
  const h = harness((_state, count, env) => {
    if (count === 1) {
      env.current = { marker: 'newer unrelated edit', plannedReps: [] };
      env.guard = false;
    }
  });
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), false);
  if (h.barrier.hasPending()) await h.barrier.retry();
  assert.deepStrictEqual(h.disk(), h.env.current);
});

test('exhaustion repair writes latest state after three stale successes', async () => {
  const h = harness((_state, count, env) => {
    if (count <= 3) env.current = { marker: `newer-${count}`, plannedReps: [] };
  });
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), false);
  assert.deepStrictEqual(h.disk(), h.env.current);
  assert.strictEqual(h.writes(), 4);
});

test('draft invalidation after owner switch does not repair into another account', async () => {
  const h = harness((_state, count, env) => {
    if (count === 1) {
      env.owner = 'b';
      env.current = { marker: 'new owner', plannedReps: [] };
      env.guard = false;
    }
  });
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), false);
  assert.strictEqual(h.writes(), 1);
});


test('a plan save fails promptly when an earlier retained write fails again, then retries safely', async () => {
  const h = harness(() => {});
  let attempts = 0;
  let fail = true;
  await assert.rejects(h.barrier.run(async () => {
    attempts += 1;
    if (fail) throw new Error('storage unavailable');
  }), /storage unavailable/);
  const save = h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard);
  const result = await Promise.race([save, new Promise<string>(resolve => setTimeout(() => resolve('unsettled'), 50))]);
  assert.strictEqual(result, false);
  assert.strictEqual(attempts, 2);
  assert.strictEqual(h.barrier.hasPending(), true);
  assert.strictEqual(h.disk(), undefined);
  fail = false;
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), true);
  assert.deepStrictEqual(h.disk(), { marker: 'initial', plannedReps: ['draft'] });
  assert.strictEqual(h.barrier.hasPending(), false);
});


test('blocked plan retry cannot write after owner changes', async () => {
  const h = harness(() => {});
  let fail = true;
  await assert.rejects(h.barrier.run(() => { if (fail) throw new Error('blocked'); }), /blocked/);
  assert.strictEqual(await Promise.race([h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), new Promise<string>(resolve => setTimeout(() => resolve('unsettled'), 50))]), false);
  h.env.owner = 'b';
  h.env.current = { marker: 'new owner', plannedReps: [] };
  fail = false;
  assert.strictEqual(await h.barrier.retry(), true);
  assert.strictEqual(h.disk(), undefined);
  assert.deepStrictEqual(h.env.current, { marker: 'new owner', plannedReps: [] });
});

test('blocked unrelated queue callers retain their original completion semantics', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let fail = true;
  await assert.rejects(barrier.run(() => { if (fail) throw new Error('blocked'); }), /blocked/);
  const writes: string[] = [];
  const exact = barrier.runExact(() => { writes.push('exact'); });
  const normal = barrier.run(() => { writes.push('normal'); });
  let settled = false;
  void exact.then(() => { settled = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.strictEqual(settled, false);
  assert.deepStrictEqual(writes, []);
  fail = false;
  assert.strictEqual(await barrier.retry(), true);
  assert.deepStrictEqual(await Promise.all([exact, normal]), [true, true]);
  assert.deepStrictEqual(writes, ['exact', 'normal']);
});

test('retry after a blocked plan reports failure does not save it without another Save', async () => {
  const h = harness(() => {});
  let fail = true;
  await assert.rejects(h.barrier.run(() => { if (fail) throw new Error('blocked'); }), /blocked/);
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), false);
  fail = false;
  assert.strictEqual(await h.barrier.retry(), true);
  assert.strictEqual(h.disk(), undefined);
  assert.deepStrictEqual(h.env.current.plannedReps, []);
  assert.strictEqual(h.writes(), 0);
});

test('retry after the plan write itself fails does not save it without another Save', async () => {
  let fail = true;
  const h = harness(() => { if (fail) throw new Error('plan write failed'); });
  assert.strictEqual(await h.persist(plans => [...plans, 'draft'], 'a', () => h.env.guard), false);
  fail = false;
  await h.barrier.retry();
  assert.strictEqual(h.disk(), undefined);
  assert.deepStrictEqual(h.env.current.plannedReps, []);
  assert.strictEqual(h.writes(), 1);
});

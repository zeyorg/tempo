import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('exhausted stale successful plan writes cannot leave older state on disk', async () => {
  type State = { marker: string; plannedReps: string[] };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const startMarker = 'const persistPlannedReps = ';
  const start = source.indexOf(startMarker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  assert.ok(start >= 0 && end > start);
  const expression = source.slice(start + startMarker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ownerIdRef = { current: 'a' };
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: [] } };
  let disk: State | null = null;
  let writes = 0;
  let retries = 0;
  let retryScheduled!: () => void;
  const retryReady = new Promise<void>(resolve => { retryScheduled = resolve; });
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef: { current: 0 },
    ownerIdRef, userStateRef,
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    persistenceBarrierRef: { current: barrier },
    saveUserState: async (state: State) => {
      writes += 1;
      disk = state;
      if (writes <= 3) userStateRef.current = { marker: `newer-${writes}`, plannedReps: [] };
    },
    schedulePersistenceRetry: () => { retries += 1; retryScheduled(); },
    activeRepGenerationRef: { current: 0 },
    isAccountBoundaryInProgress: () => false,
    Alert: { alert: () => {} },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  assert.strictEqual(await persist(plans => [...plans, 'draft'], 'a', () => true), false);
  if (barrier.hasPending()) await barrier.retry();
  await retryReady;
  assert.deepStrictEqual(disk, userStateRef.current, 'disk must retain the latest local state after all three writes became stale');
  assert.ok(retries > 0);
});

async function exerciseFailedRepairAfterClose(changeGeneration: boolean) {
  type State = { marker: string; plannedReps: string[] };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  assert.ok(start >= 0 && end > start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: [] } };
  const ownerIdRef = { current: 'a' };
  const activeRepGenerationRef = { current: 0 };
  let draftOpen = true;
  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void;
  const repairStarted = new Promise<void>(resolve => { entered = resolve; });
  let disk: State | undefined;
  const writes: Array<{ state: State; owner: string }> = [];
  let scheduled = 0;
  let alerts = 0;
  let retryScheduled!: () => void;
  const retryReady = new Promise<void>(resolve => { retryScheduled = resolve; });
  const cacheEpochRef = { current: 0 };
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef,
    ownerIdRef, userStateRef, activeRepGenerationRef,
    persistenceBarrierRef: { current: barrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State, owner: string) => {
      writes.push({ state, owner });
      if (writes.length <= 3) {
        disk = state;
        userStateRef.current = { marker: `newer-${writes.length}`, plannedReps: [] };
      } else if (writes.length === 4) {
        entered();
        await paused;
        throw new Error('repair write failed');
      } else {
        disk = state;
      }
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => { scheduled += 1; if (scheduled === 2) retryScheduled(); },
    Alert: { alert: () => { alerts += 1; } },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  const saving = persist(plans => [...plans, 'draft'], 'a', () => draftOpen && activeRepGenerationRef.current === 0);
  await repairStarted;
  draftOpen = false;
  userStateRef.current = { marker: 'latest after close', plannedReps: [] };
  release();
  assert.strictEqual(await saving, false);
  await retryReady;
  assert.strictEqual(alerts, 1, 'exhaustion must be reported before the draft closes');
  assert.strictEqual(scheduled, 2, 'failed repair must schedule another retry even after draft closes');
  assert.strictEqual(barrier.hasPending(), true);
  if (changeGeneration) {
    activeRepGenerationRef.current += 1;
    cacheEpochRef.current += 1; // Simulate account cache replacement.
    userStateRef.current = { marker: 'replacement account', plannedReps: [] };
  }
  await barrier.retry();
  assert.strictEqual(barrier.hasPending(), false);
  if (changeGeneration) {
    assert.strictEqual(writes.length, 4, 'retry must not write a replacement generation under the old owner');
  } else {
    assert.strictEqual(writes.length, 5);
    assert.strictEqual(writes[4].owner, 'a');
    assert.deepStrictEqual(disk, userStateRef.current);
  }
}

test('failed exhaustion repair retries latest state after draft closes', async () => {
  await exerciseFailedRepairAfterClose(false);
});

test('failed exhaustion repair retry rejects a replacement account generation', async () => {
  await exerciseFailedRepairAfterClose(true);
});


test('failed second plan write repairs the prior stale successful write', async () => {
  type State = { marker: string; plannedReps: string[] };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule('const callback = ' + expression + ';', { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: [] } };
  let disk: State = userStateRef.current;
  let writes = 0;
  let scheduled = 0;
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef: { current: 0 },
    ownerIdRef: { current: 'a' }, userStateRef, activeRepGenerationRef: { current: 0 },
    persistenceBarrierRef: { current: barrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State) => {
      writes += 1;
      if (writes === 2) throw new Error('second write failed');
      disk = state;
      if (writes === 1) userStateRef.current = { marker: 'latest', plannedReps: [] };
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => { scheduled += 1; },
    Alert: { alert: () => {} },
  };
  const persist = new Function(...Object.keys(dependencies), output + '\nreturn callback;')(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  assert.strictEqual(await persist(plans => [...plans, 'draft'], 'a', () => true), false);
  if (barrier.hasPending()) await barrier.retry();
  assert.deepStrictEqual(disk, userStateRef.current);
  assert.ok(scheduled > 0);
});

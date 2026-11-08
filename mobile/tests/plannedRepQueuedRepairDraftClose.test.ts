import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

type State = { marker: string; plannedReps: string[] };

async function exerciseQueuedRepair(changeGeneration: boolean) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  assert.ok(start >= 0 && end > start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let release!: () => void;
  const pause = new Promise<void>(resolve => { release = resolve; });
  let repairQueued!: () => void;
  const queued = new Promise<void>(resolve => { repairQueued = resolve; });
  let entries = 0;
  const queuedBarrier = {
    runExact: (operation: () => Promise<void>) => {
      entries += 1;
      const result = barrier.runExact(operation);
      if (entries === 4) repairQueued();
      return result;
    },
  };
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: [] } };
  const ownerIdRef = { current: 'a' };
  const activeRepGenerationRef = { current: 0 };
  let draftOpen = true;
  let disk: State | undefined;
  const writes: Array<{ state: State; owner: string }> = [];
  const cacheEpochRef = { current: 0 };
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef,
    ownerIdRef, userStateRef, activeRepGenerationRef,
    persistenceBarrierRef: { current: queuedBarrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State, owner: string) => {
      writes.push({ state, owner });
      disk = state;
      if (writes.length <= 3) userStateRef.current = { marker: `newer-${writes.length}`, plannedReps: [] };
      if (writes.length === 3) void barrier.runExact(() => pause);
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => {},
    Alert: { alert: () => {} },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  const saving = persist(plans => [...plans, 'draft'], 'a', () => draftOpen && activeRepGenerationRef.current === 0);
  await queued;
  assert.strictEqual(writes.length, 3);
  draftOpen = false;
  if (changeGeneration) {
    activeRepGenerationRef.current += 1;
    cacheEpochRef.current += 1; // Simulate adoption of a different local cache.
    userStateRef.current = { marker: 'replacement account', plannedReps: [] };
  } else {
    userStateRef.current = { marker: 'latest after editor close', plannedReps: [] };
  }
  release();
  assert.strictEqual(await saving, false);
  if (changeGeneration) {
    assert.strictEqual(writes.length, 3, 'a new account generation must not be written under the old owner');
  } else {
    assert.strictEqual(writes.length, 4);
    assert.deepStrictEqual(disk, userStateRef.current);
    assert.strictEqual(writes[3].owner, 'a');
  }
}

test('queued exhaustion repair persists latest same-owner state after editor closes', async () => {
  await exerciseQueuedRepair(false);
});

test('queued exhaustion repair does not write after account generation changes', async () => {
  await exerciseQueuedRepair(true);
});

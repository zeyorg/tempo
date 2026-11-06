import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

async function exerciseBlockedRepair(changeGeneration: boolean) {
  type State = { marker: string; plannedReps: string[] };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let failBlocker!: () => void;
  const blocked = new Promise<void>((_resolve, reject) => { failBlocker = () => reject(new Error('earlier write failed')); });
  let secondQueued!: () => void;
  const queued = new Promise<void>(resolve => { secondQueued = resolve; });
  let entries = 0;
  const wrapped = { runExact: (operation: () => Promise<void>, options?: { rejectOnBlocked?: boolean; discardOnFailure?: boolean }) => {
    const result = barrier.runExact(operation, options);
    if (++entries === 2) secondQueued();
    return result;
  } };
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: [] } };
  const ownerIdRef = { current: 'a' };
  const activeRepGenerationRef = { current: 0 };
  let disk = userStateRef.current;
  let writes = 0;
  let blockerAttempts = 0;
  let allowBlocker = false;
  let retries = 0;
  const cacheEpochRef = { current: 0 };
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef,
    ownerIdRef, activeRepGenerationRef, userStateRef,
    persistenceBarrierRef: { current: wrapped },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State) => {
      writes += 1;
      disk = state;
      if (state.marker === 'initial') {
        userStateRef.current = { marker: 'newer', plannedReps: [] };
        void barrier.runExact(async () => {
          if (++blockerAttempts === 1) await blocked;
          if (!allowBlocker) throw new Error('earlier write still failing');
        }).catch(() => {});
      }
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => { retries += 1; },
    Alert: { alert: () => {} },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  const saving = persist(plans => [...plans, 'draft'], 'a', () => true);
  await queued;
  failBlocker();
  const result = await Promise.race([saving, new Promise<'timeout'>(resolve => setTimeout(() => resolve('timeout'), 50))]);
  const pendingBeforeRetry = barrier.hasPending();
  userStateRef.current = { marker: 'latest', plannedReps: [] };
  if (changeGeneration) {
    activeRepGenerationRef.current += 1;
    cacheEpochRef.current += 1; // A genuine cache replacement invalidates old-owner repair.
  }
  allowBlocker = true;
  await barrier.retry();
  await saving;
  assert.strictEqual(result, false, 'failed save must settle while the earlier failure still blocks repair');
  assert.strictEqual(pendingBeforeRetry, true, 'repair must remain queued');
  if (changeGeneration) {
    assert.strictEqual(writes, 1, 'queued repair must not write after account generation changes');
  } else {
    assert.deepStrictEqual(disk, userStateRef.current, 'retry must repair with the latest state');
  }
  assert.ok(retries > 0, 'the retained failure must be retried');
}

test('a blocked repair does not keep a failed plan save pending', async () => {
  await exerciseBlockedRepair(false);
});

test('a blocked repair cannot write after an account generation change', async () => {
  await exerciseBlockedRepair(true);
});

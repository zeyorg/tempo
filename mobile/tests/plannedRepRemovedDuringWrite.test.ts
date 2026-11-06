import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

type State = { marker: string; plannedReps: string[] };

async function scenario(mode: 'normal' | 'failed-repair' | 'account-boundary') {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const marker = 'const persistPlannedReps = ';
  const start = source.indexOf(marker);
  const end = source.indexOf('  const handleSavePlannedRep', start);
  assert.ok(start >= 0 && end > start);
  const expression = source.slice(start + marker.length, end).trim().replace(/;\s*$/, '');
  const output = ts.transpileModule(`const callback = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ownerIdRef = { current: 'a' };
  const activeRepGenerationRef = { current: 0 };
  const userStateRef: { current: State } = { current: { marker: 'initial', plannedReps: ['plan'] } };
  let release!: () => void;
  const pause = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void;
  const writing = new Promise<void>(resolve => { entered = resolve; });
  let disk: State | undefined;
  const writes: Array<{ state: State; owner: string }> = [];
  let retries = 0;
  let retryScheduled!: () => void;
  const retryReady = new Promise<void>(resolve => { retryScheduled = resolve; });
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef: { current: 0 },
    ownerIdRef, activeRepGenerationRef, userStateRef,
    persistenceBarrierRef: { current: barrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State, owner: string) => {
      writes.push({ state, owner });
      if (writes.length === 1) { entered(); await pause; }
      if (writes.length === 2 && mode !== 'normal') throw new Error('repair failed');
      disk = state;
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => { retries += 1; retryScheduled(); },
    Alert: { alert: () => {} },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  const saving = persist(plans => {
    if (!plans.includes('plan')) throw new Error('plan removed');
    return ['edited'];
  }, 'a', () => activeRepGenerationRef.current === 0);
  await writing;
  userStateRef.current = { marker: 'removed concurrently', plannedReps: [] };
  release();
  assert.strictEqual(await saving, false);
  if (mode !== 'normal') {
    await retryReady;
    assert.strictEqual(retries, 1);
    assert.strictEqual(barrier.hasPending(), true);
    if (mode === 'account-boundary') {
      activeRepGenerationRef.current += 1;
      ownerIdRef.current = 'b';
      userStateRef.current = { marker: 'new owner', plannedReps: ['other'] };
    } else {
      userStateRef.current = { marker: 'newer same owner', plannedReps: [] };
    }
    await barrier.retry();
    assert.strictEqual(barrier.hasPending(), false);
  }
  if (mode === 'account-boundary') {
    assert.strictEqual(writes.length, 2, 'old repair cannot write the new account');
  } else {
    assert.deepStrictEqual(disk, userStateRef.current, 'disk must not resurrect the removed plan');
    assert.strictEqual(writes[writes.length - 1].owner, 'a');
  }
}

test('removing a plan during its stale edit repairs disk when retry rejects', async () => { await scenario('normal'); });
test('failed repair after rejected retry persists latest same-owner state on retry', async () => { await scenario('failed-repair'); });
test('failed repair after rejected retry cannot cross account generations', async () => { await scenario('account-boundary'); });

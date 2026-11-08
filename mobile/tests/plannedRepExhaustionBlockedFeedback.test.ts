import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('exhaustion reports and schedules retry before the queued repair can run', async () => {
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
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const blockerStarted = new Promise<void>(resolve => { started = resolve; });
  const events: string[] = [];
  let disk = userStateRef.current;
  let writes = 0;
  let alerts = 0;
  let retries = 0;
  const dependencies = {
    pendingPlanSavesRef: { current: new Set<Promise<void>>() },
    cacheEpochRef: { current: 0 },
    ownerIdRef: { current: 'a' }, userStateRef, activeRepGenerationRef: { current: 0 },
    persistenceBarrierRef: { current: barrier },
    prepareUserState: (_previous: State, next: State) => next,
    setUserState: (update: (state: State) => State) => { userStateRef.current = update(userStateRef.current); },
    saveUserState: async (state: State) => {
      writes += 1;
      disk = state;
      events.push(`write-${writes}`);
      if (writes <= 3) {
        userStateRef.current = { marker: `newer-${writes}`, plannedReps: [] };
        if (writes === 3) void barrier.runExact(async () => {
          events.push('blocker-start');
          started();
          await blocked;
          events.push('blocker-end');
        });
      }
    },
    isAccountBoundaryInProgress: () => false,
    schedulePersistenceRetry: () => { retries += 1; },
    Alert: { alert: () => { alerts += 1; } },
  };
  const persist = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`)(...Object.values(dependencies)) as (update: (plans: string[]) => string[], owner: string, guard: () => boolean) => Promise<boolean>;
  const saving = persist(plans => [...plans, 'draft'], 'a', () => true);
  await blockerStarted;
  assert.strictEqual(await saving, false);
  try {
    assert.strictEqual(writes, 3);
    assert.strictEqual(alerts, 1, 'the user must be informed while repair is blocked');
    assert.strictEqual(retries, 1, 'retry must be scheduled while repair is blocked');
    assert.strictEqual(barrier.hasPending(), true);
  } finally {
    release();
  }
  await barrier.retry();
  // The running drain owns the queue when retry is called, so wait for its last write.
  for (let i = 0; i < 10 && writes < 4; i += 1) await Promise.resolve();
  assert.deepStrictEqual(events, ['write-1', 'write-2', 'write-3', 'blocker-start', 'blocker-end', 'write-4']);
  assert.deepStrictEqual(disk, userStateRef.current);
});

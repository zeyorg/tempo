import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { createPlannedRep, editPlannedRep, getPlanOccurrenceCompletion } from '../src/shared/lib/plannedReps';
import { completePlanEditorSave } from '../src/shared/lib/planEditor';
import { canStartActiveRepForCurrentOwner } from '../src/shared/lib/activeRepPersistence';
import { getStartRepBlock } from '../src/shared/lib/startRepGate';
import type { SessionData, SessionPlanReference } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

type PlanRecord = string | { id: string; deletedAt?: number; updatedAt?: number; goal?: string };
type PlanState = { owner: string; marker: string; plannedReps: PlanRecord[]; preferences?: { marker: string } };
type PersistPlan = (updatePlannedReps: (current: PlanRecord[]) => PlanRecord[], ownerId: string | null, isCurrent: () => boolean) => Promise<boolean>;
type PlanEditorSave = (fields: { dayKey: string }, existingId: string | null) => Promise<boolean>;
type TestPlanDraft = { key: number; ownerId: string | null; values: { goal: string } };

const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8').replace(/\r\n/g, '\n');
const planEditor = fs.readFileSync(path.join(__dirname, '../src/screens/PlanRepEditor.tsx'), 'utf8').replace(/\r\n/g, '\n');

function compileExpression<T>(expression: string, dependencies: Record<string, unknown>): T {
  const output = ts.transpileModule(`const callback = ${expression};`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const factory = new Function(...Object.keys(dependencies), `${output}\nreturn callback;`);
  return factory(...Object.values(dependencies)) as T;
}

function declarationExpression(startMarker: string, endMarker: string): string {
  const start = appRoot.indexOf(startMarker);
  const end = appRoot.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `could not extract AppRoot expression between ${startMarker} and ${endMarker}`);
  return appRoot.slice(start + startMarker.length, end).trim().replace(/;\s*$/, '');
}

function compileAppRootStateSetter(
  userStateRef: { current: PlanState },
  setUserStateRaw: (action: PlanState | ((previous: PlanState) => PlanState)) => void,
  prepareUserState: (previous: PlanState, next: PlanState) => PlanState,
) {
  const useCallback = <T>(callback: T) => callback;
  const helperStartMarker = 'const setUserStateAndRef = ';
  const helperEndMarker = '  }, []);';
  const helperStart = appRoot.indexOf(helperStartMarker);
  const helperEnd = appRoot.indexOf(helperEndMarker, helperStart) + helperEndMarker.length;
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'could not extract AppRoot ref-aware raw setter');
  const setUserStateAndRef = compileExpression<(next: PlanState) => void>(
    appRoot.slice(helperStart + helperStartMarker.length, helperEnd).trim().replace(/;\s*$/, ''),
    { useCallback, userStateRef, setUserStateRaw },
  );
  const startMarker = 'const setUserState = ';
  const endMarker = '  }, [prepareUserState, setUserStateAndRef]);';
  const start = appRoot.indexOf(startMarker);
  const end = appRoot.indexOf(endMarker, start) + endMarker.length;
  assert.ok(start >= 0 && end > start, 'could not extract AppRoot state setter');
  return compileExpression<(action: (previous: PlanState) => PlanState) => void>(
    appRoot.slice(start + startMarker.length, end).trim().replace(/;\s*$/, ''),
    { useCallback, userStateRef, setUserStateRaw, prepareUserState, setUserStateAndRef },
  );
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test('plan removal captures the owner before confirmation and rejects an account switch', () => {
  const start = appRoot.indexOf('onRemovePlan={rep => {');
  const end = appRoot.indexOf('\n      onStartPlan=', start);
  assert.ok(start >= 0 && end > start);
  const expression = appRoot.slice(start + 'onRemovePlan={'.length, end).trim().replace(/\}$/, '');
  const ownerIdRef = { current: 'account-a' };
  let generation = 1;
  let confirm: (() => void) | undefined;
  const removals: string[] = [];
  const callback = compileExpression<(rep: { id: string }) => void>(expression, {
    ownerIdRef,
    authenticatedOwnerIdRef: { current: 'account-a' },
    Alert: { alert: () => {} },
    capturePlanRepOperationGuard: (owner: string) => {
      const capturedGeneration = generation;
      return () => ownerIdRef.current === owner && generation === capturedGeneration;
    },
    confirmDestructive: (options: { onConfirm: () => void }) => { confirm = options.onConfirm; },
    handleRemovePlannedRep: (_rep: { id: string }, owner: string, isCurrent: () => boolean) => {
      if (isCurrent()) removals.push(owner);
      return Promise.resolve(isCurrent());
    },
  });
  callback({ id: 'same-id' });
  if (!confirm) throw new Error('confirmation must be open');
  ownerIdRef.current = 'account-b';
  generation += 1;
  confirm();
  assert.deepStrictEqual(removals, []);
  callback({ id: 'same-id' });
  if (!confirm) throw new Error('second confirmation must be open');
  confirm();
  assert.deepStrictEqual(removals, ['account-b']);
  callback({ id: 'same-id' });
  if (!confirm) throw new Error('third confirmation must be open');
  generation += 1;
  confirm();
  assert.deepStrictEqual(removals, ['account-b']);
});

function createPlanPersistenceHarness(rejectAccountASave = false, queueReactState = false, initialPlannedReps: PlanRecord[] = []) {
  const stateA: PlanState = { owner: 'account-a', marker: 'A', plannedReps: initialPlannedReps };
  const stateB: PlanState = { owner: 'account-b', marker: 'B', plannedReps: [] };
  const ownerIdRef = { current: 'account-a' as string | null };
  const authenticatedOwnerIdRef = { current: 'account-a' as string | null };
  const authGenerationRef = { current: 1 };
  const operationGenerationRef = { current: 1 };
  const authIdentityResolvedRef = { current: true };
  const planRepDraftRef = { current: { key: 1, ownerId: 'account-a' as string | null } as { key: number; ownerId: string | null } | null };
  const userStateRef = { current: stateA };
  const queuedReactUpdates: Array<PlanState | ((previous: PlanState) => PlanState)> = [];
  let reactState = stateA;
  const prepareUserState = (_previous: PlanState, next: PlanState) => next;
  const setUserStateRaw = (action: PlanState | ((previous: PlanState) => PlanState)) => {
    if (queueReactState) {
      queuedReactUpdates.push(action);
      return;
    }
    reactState = typeof action === 'function' ? action(reactState) : action;
    commits.push(reactState);
  };
  const setUserState = queueReactState
    ? compileAppRootStateSetter(userStateRef, setUserStateRaw, prepareUserState)
    : (update: (previous: PlanState) => PlanState) => {
        reactState = update(userStateRef.current);
        commits.push(reactState);
        userStateRef.current = reactState;
      };
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const saveGate = deferred<void>();
  let signalSaveStarted!: () => void;
  const saveStarted = new Promise<void>(resolve => { signalSaveStarted = resolve; });
  const writes: Array<{ ownerId: string | null; state: PlanState }> = [];
  const commits: PlanState[] = [];
  let persistedRaw: string | null = null;
  let retries = 0;
  let alerts = 0;
  const saveUserState = async (state: PlanState, ownerId: string | null): Promise<void> => {
    if (ownerId === 'account-a') {
      signalSaveStarted();
      await saveGate.promise;
      if (rejectAccountASave) throw new Error('deferred account A write failed');
    }
    writes.push({ ownerId, state });
    persistedRaw = JSON.stringify({ version: 2, ownerId, state });
  };
  const capturePlanRepOperationGuard = compileExpression<(ownerId: string | null, draftKey?: number) => () => boolean>(
    declarationExpression('const capturePlanRepOperationGuard = ', '\n\n  // One-off plans.'),
    {
      loading: false,
      authIdentityResolvedRef,
      ownerIdRef,
      authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef: authGenerationRef,
      activeRepGenerationRef: operationGenerationRef,
      isAccountBoundaryInProgress: () => false,
      planRepDraftRef,
      canStartActiveRepForCurrentOwner,
    },
  );
  const persist = compileExpression<PersistPlan>(
    declarationExpression('const persistPlannedReps = ', '\n\n  const handleSavePlannedRep'),
    {
      pendingPlanSavesRef: { current: new Set<Promise<void>>() },
      activeRepRecoveryStateRef: { current: 'settled' },
      cacheEpochRef: { current: 0 },
      loading: false,
      isAccountBoundaryInProgress: () => false,
      ownerIdRef,
      userStateRef,
      activeRepGenerationRef: operationGenerationRef,
      prepareUserState,
      setUserState,
      persistenceBarrierRef: { current: barrier },
      saveUserState,
      schedulePersistenceRetry: () => { retries += 1; },
      Alert: { alert: () => { alerts += 1; } },
      setUserStateRaw,
    },
  );

  return {
    stateA,
    stateB,
    ownerIdRef,
    authenticatedOwnerIdRef,
    authGenerationRef,
    operationGenerationRef,
    authIdentityResolvedRef,
    planRepDraftRef,
    userStateRef,
    setUserState,
    barrier,
    saveGate,
    saveStarted,
    writes,
    commits,
    get retries() { return retries; },
    get alerts() { return alerts; },
    get reactState() { return reactState; },
    flushReactUpdates: () => {
      for (const update of queuedReactUpdates.splice(0)) {
        reactState = typeof update === 'function' ? update(reactState) : update;
        commits.push(reactState);
      }
    },
    saveUserState,
    loadPersistedState: () => persistedRaw === null ? null : (JSON.parse(persistedRaw) as { state: PlanState }).state,
    capturePlanRepOperationGuard,
    persist,
  };
}

function savedSession(id: string, planReference: SessionPlanReference, scheduledRepId?: string): SessionData {
  const startTime = new Date(2026, 9, 27, 9).getTime();
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 60_000,
    durationSeconds: 60,
    targetDurationMinutes: 25,
    goal: 'Read chapter 4',
    planReference,
    ...(scheduledRepId ? { scheduledRepId } : {}),
  };
}

function getPlanDraftAfterRitualBack(pendingSession: SessionData) {
  const ritualStart = appRoot.indexOf('onStart={ritual =>');
  const backStart = appRoot.indexOf('onBack={() => {', ritualStart);
  const backEnd = appRoot.indexOf('        />', backStart);
  assert.ok(ritualStart >= 0 && backStart > ritualStart && backEnd > backStart);
  const callbackExpression = appRoot
    .slice(backStart + 'onBack={'.length, backEnd)
    .trim()
    .replace(/\}$/, '');
  const planDraftRef: { current: Record<string, unknown> | null } = { current: null };
  let pendingSessionAfterBack: SessionData | null = pendingSession;
  let navigatedTo = '';
  const onBack = compileExpression<() => void>(callbackExpression, {
    pendingSession,
    pendingSessionFromTomorrowsTaskRef: { current: false },
    setPlanDraft: (next: Record<string, unknown>) => { planDraftRef.current = next; },
    setPendingSession: (next: SessionData | null) => { pendingSessionAfterBack = next; },
    navigate: (screen: string) => { navigatedTo = screen; },
  });
  onBack();
  return { planDraft: planDraftRef.current, pendingSession: pendingSessionAfterBack, navigatedTo };
}

test('mismatched authenticated and cache owners reject plan create, update and delete without writes', async () => {
  for (const action of ['create', 'update', 'delete']) {
    const harness = createPlanPersistenceHarness();
    harness.authenticatedOwnerIdRef.current = 'account-b';
    const guard = harness.capturePlanRepOperationGuard('account-a', 1);
    assert.strictEqual(guard(), false, action);
    assert.strictEqual(await harness.persist(() => [action], 'account-a', guard), false, action);
    assert.deepStrictEqual(harness.writes, []);
    assert.deepStrictEqual(harness.commits, []);
    assert.strictEqual(harness.userStateRef.current, harness.stateA);
  }
});

test('plan owner guard preserves signed-out local and legacy behavior', () => {
  const harness = createPlanPersistenceHarness();
  for (const [cache, auth, expected] of [
    ['account-a', 'account-a', true], ['account-a', 'account-b', false],
    ['account-a', null, false], [null, null, true], [null, 'account-b', false],
    ['legacy-unknown', null, true], ['legacy-unknown', 'account-b', false],
  ] as Array<[string | null, string | null, boolean]>) {
    harness.ownerIdRef.current = cache;
    harness.authenticatedOwnerIdRef.current = auth;
    assert.strictEqual(harness.capturePlanRepOperationGuard(cache)(), expected, `${cache}/${auth}`);
  }
});

test('a deferred plan save cannot replace or push account B state after an account switch', async () => {
  const harness = createPlanPersistenceHarness();
  const saving = harness.persist(() => ['plan-a'], 'account-a', harness.capturePlanRepOperationGuard('account-a', 1));
  await harness.saveStarted;

  harness.ownerIdRef.current = 'account-b';
  harness.authenticatedOwnerIdRef.current = 'account-b';
  harness.authGenerationRef.current = 2;
  harness.operationGenerationRef.current = 2;
  harness.planRepDraftRef.current = null;
  harness.userStateRef.current = harness.stateB;
  const persistAccountB = harness.barrier.run(() => harness.saveUserState(harness.stateB, 'account-b'));
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, false);
  assert.strictEqual(await persistAccountB, true);
  assert.strictEqual(harness.userStateRef.current, harness.stateB);
  assert.deepStrictEqual(harness.commits, [], 'stale account A state must not trigger the state/push path');
  assert.strictEqual(harness.writes.at(-1)?.ownerId, 'account-b', 'the serialized cache must finish with B, not the stale A snapshot');
  assert.strictEqual(harness.writes.at(-1)?.state, harness.stateB);
});

test('a deferred plan save rebases a concurrent preference edit and succeeds only after both are durable', async () => {
  const harness = createPlanPersistenceHarness(false, true);
  const saving = harness.persist(current => [...current, 'plan-a'], 'account-a', harness.capturePlanRepOperationGuard('account-a', 1));
  await harness.saveStarted;

  const editedState: PlanState = {
    ...harness.stateA,
    marker: 'A-after-preference-edit',
    preferences: { marker: 'changed-during-save' },
    plannedReps: ['concurrent-plan'],
  };
  harness.setUserState(previous => ({
    ...previous,
    marker: editedState.marker,
    preferences: editedState.preferences,
    plannedReps: editedState.plannedReps,
  }));
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, true);
  const expected: PlanState = { ...editedState, plannedReps: ['concurrent-plan', 'plan-a'] };
  assert.deepStrictEqual(harness.userStateRef.current, expected, 'the accepted plan and unrelated preference both remain in memory');
  assert.deepStrictEqual(harness.loadPersistedState(), expected, 'reload sees the exact merged state after success');
  harness.flushReactUpdates();
  assert.deepStrictEqual(harness.reactState, expected, 'the queued React commit matches the durable state');
  assert.deepStrictEqual(harness.userStateRef.current, expected, 'committing queued React state does not roll back the ref');
});

test('a same-owner cloud tombstone queued during plan persistence defeats Save and survives durable reload', async () => {
  const harness = createPlanPersistenceHarness(false, true);
  const tombstone = { id: 'plan-a', deletedAt: 200, updatedAt: 200 };
  const saving = harness.persist(current => {
    if (current.some(record => typeof record !== 'string' && record.id === tombstone.id && record.deletedAt !== undefined)) {
      throw new Error('This plan was removed before Save completed.');
    }
    return [...current, { id: tombstone.id, goal: 'Write', updatedAt: 100 }];
  }, 'account-a', () => true);
  await harness.saveStarted;

  harness.setUserState(previous => ({
    ...previous,
    marker: 'same-owner cloud merge',
    preferences: { marker: 'latest preference' },
    plannedReps: [...previous.plannedReps.filter(record => typeof record === 'string' || record.id !== tombstone.id), tombstone],
  }));
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, false, 'Save must not claim success for a plan hidden by a queued tombstone');
  harness.flushReactUpdates();
  const expected: PlanState = {
    ...harness.stateA,
    marker: 'same-owner cloud merge',
    preferences: { marker: 'latest preference' },
    plannedReps: [tombstone],
  };
  assert.deepStrictEqual(harness.reactState, expected, 'the committed React state retains both the same-owner preference and deletion');
  assert.deepStrictEqual(harness.userStateRef.current, expected, 'the tombstone stays in the ref after React commits');
  await harness.barrier.run(() => harness.saveUserState(harness.reactState, 'account-a'));
  assert.deepStrictEqual(harness.loadPersistedState(), expected, 'a durable reload cannot resurrect the tombstoned plan');
});

test('editing a plan reports a same-owner cloud tombstone conflict instead of closing as saved', async () => {
  const activePlan = createPlannedRep({
    id: 'plan-a', dayKey: '2026-10-28', goal: 'Original', durationMinutes: 25, mode: 'Moderate', depth: 'Deep',
  }, 100);
  const tombstone = { ...activePlan, updatedAt: 400, deletedAt: 400 };
  const harness = createPlanPersistenceHarness(false, true, [activePlan]);
  const saveEditedPlan = compileExpression<(...args: unknown[]) => Promise<boolean>>(
    declarationExpression('const handleSavePlannedRep = ', '\n\n  const handleRemovePlannedRep'),
    {
      userStateRef: harness.userStateRef,
      createId: () => 'unused',
      nextSemanticEditTime: () => 300,
      createPlannedRep,
      editPlannedRep,
      persistPlannedReps: harness.persist,
    },
  );
  const saving = saveEditedPlan(
    { dayKey: '2026-10-28', goal: 'Updated', durationMinutes: 25, mode: 'Moderate', depth: 'Deep' },
    'plan-a',
    'account-a',
    () => true,
    'plan-a',
  );
  await harness.saveStarted;

  harness.setUserState(previous => ({
    ...previous,
    marker: 'same-owner cloud merge',
    preferences: { marker: 'latest preference' },
    plannedReps: [tombstone],
  }));
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, false, 'an edit cannot claim success after its record is tombstoned');
  harness.flushReactUpdates();
  const expected: PlanState = {
    ...harness.stateA,
    marker: 'same-owner cloud merge',
    preferences: { marker: 'latest preference' },
    plannedReps: [tombstone],
  };
  assert.deepStrictEqual(harness.reactState, expected);
  assert.deepStrictEqual(harness.userStateRef.current, expected, 'the tombstone stays in the ref after React commits');
  await harness.barrier.run(() => harness.saveUserState(harness.reactState, 'account-a'));
  assert.deepStrictEqual(harness.loadPersistedState(), expected, 'the reload keeps the deletion rather than the edited live row');
});

test('a new Plan Rep retry reuses its draft ID and cannot append a duplicate', async () => {
  let generatedIds = 0;
  type NewPlanDraft = {
    key: number;
    rep: null;
    dayKey: string;
    ownerId: string | null;
    returnScreen: string;
    plannedRepId: string;
  };
  const planRepDraftRef: { current: NewPlanDraft | null } = { current: null };
  const ownerIdRef = { current: 'account-a' as string | null };
  const openEditor = compileExpression<(rep: null, dayKey: string, returnScreen: string) => void>(
    declarationExpression('const openPlanRepEditor = ', '\n\n  const ratingOperationGuard'),
    {
      setPlanRepDraft: (next: NewPlanDraft) => { planRepDraftRef.current = next; },
      planRepDraftGenerationRef: { current: 0 },
      ownerIdRef,
      createId: () => `draft-${++generatedIds}`,
      navigate: () => {},
    },
  );
  openEditor(null, '2026-10-28', 'log');
  const draft = planRepDraftRef.current as NewPlanDraft | null;

  let records: Array<{ id: string; goal: string; createdAt: number; updatedAt: number }> = [];
  let rejectFirstWrite = true;
  const attemptedIds: string[][] = [];
  const userStateRef = { current: { plannedReps: records } };
  const saveDraft = compileExpression<(...args: unknown[]) => Promise<boolean>>(
    declarationExpression('const handleSavePlannedRep = ', '\n\n  const handleRemovePlannedRep'),
    {
      userStateRef,
      createId: () => `fallback-${++generatedIds}`,
      nextSemanticEditTime: () => 100,
      isCurrentOperation: () => true,
      createPlannedRep: (input: { id: string; goal: string }, clock: number) => ({ ...input, createdAt: clock, updatedAt: clock }),
      editPlannedRep: (current: typeof records, id: string, fields: { goal: string }, clock: number) => current.map(item => item.id === id ? { ...item, ...fields, updatedAt: clock } : item),
      persistPlannedReps: async (candidate: typeof records | ((current: typeof records) => typeof records)) => {
        const next = typeof candidate === 'function' ? candidate(records) : candidate;
        attemptedIds.push(next.map(item => item.id));
        if (rejectFirstWrite) {
          rejectFirstWrite = false;
          return false;
        }
        records = next;
        userStateRef.current = { plannedReps: records };
        return true;
      },
    },
  );
  const fields = { goal: 'Write the outline', dayKey: '2026-10-28', durationMinutes: 25, mode: 'Moderate', depth: 'Deep' };

  assert.strictEqual(await saveDraft(fields, null, 'account-a', () => true, draft?.plannedRepId), false);
  assert.deepStrictEqual(records, [], 'the failed save leaves its draft available for retry');
  assert.strictEqual(await saveDraft(fields, null, 'account-a', () => true, draft?.plannedRepId), true);
  assert.strictEqual(generatedIds, 1, 'the draft allocates its plan identifier once, before the first save');
  assert.deepStrictEqual(attemptedIds, [['draft-1'], ['draft-1']]);
  assert.deepStrictEqual((records as Array<{ id: string }>).map(item => item.id), ['draft-1']);
});

test('an A-to-B-to-A account generation change rejects a late plan save', async () => {
  const harness = createPlanPersistenceHarness();
  const saving = harness.persist(() => ['plan-a'], 'account-a', harness.capturePlanRepOperationGuard('account-a', 1));
  await harness.saveStarted;

  harness.ownerIdRef.current = 'account-b';
  harness.authenticatedOwnerIdRef.current = 'account-b';
  harness.authGenerationRef.current = 2;
  harness.operationGenerationRef.current = 2;
  harness.planRepDraftRef.current = null;
  harness.ownerIdRef.current = 'account-a';
  harness.authenticatedOwnerIdRef.current = 'account-a';
  harness.authGenerationRef.current = 3;
  harness.operationGenerationRef.current = 3;
  harness.planRepDraftRef.current = { key: 1, ownerId: 'account-a' };
  const latestAState: PlanState = { owner: 'account-a', marker: 'A-new-session', plannedReps: [] };
  harness.userStateRef.current = latestAState;
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, false);
  assert.strictEqual(harness.userStateRef.current, latestAState);
  assert.deepStrictEqual(harness.commits, []);
});

test('a stale plan-save rejection cannot commit account A and still drains queued account B persistence', async () => {
  const harness = createPlanPersistenceHarness(true);
  const saving = harness.persist(() => ['plan-a'], 'account-a', harness.capturePlanRepOperationGuard('account-a', 1));
  await harness.saveStarted;

  harness.ownerIdRef.current = 'account-b';
  harness.authenticatedOwnerIdRef.current = 'account-b';
  harness.authGenerationRef.current = 2;
  harness.operationGenerationRef.current = 2;
  harness.planRepDraftRef.current = null;
  harness.userStateRef.current = harness.stateB;
  const persistAccountB = harness.barrier.run(() => harness.saveUserState(harness.stateB, 'account-b'));
  harness.saveGate.resolve(undefined);

  assert.strictEqual(await saving, false);
  const accountBResult = await Promise.race([
    persistAccountB,
    new Promise<boolean | 'pending'>(resolve => setTimeout(() => resolve('pending'), 0)),
  ]);
  assert.strictEqual(accountBResult, true, 'the rejected stale exact write must not strand B behind the barrier');
  assert.strictEqual(harness.userStateRef.current, harness.stateB);
  assert.deepStrictEqual(harness.commits, []);
  assert.strictEqual(harness.retries, 0);
  assert.strictEqual(harness.alerts, 0);
  assert.strictEqual(harness.writes.at(-1)?.ownerId, 'account-b');
  assert.strictEqual(harness.writes.at(-1)?.state, harness.stateB);
});

function createEditorSaveHarness() {
  const editorStart = appRoot.indexOf("if (screen === 'planRep' && planRepDraft)");
  const callbackStart = appRoot.indexOf('onSave={async (fields, existingId) => {', editorStart);
  const callbackEnd = appRoot.indexOf('          onRemove=', callbackStart);
  assert.ok(editorStart >= 0 && callbackStart > editorStart && callbackEnd > callbackStart);
  const wrappedExpression = appRoot.slice(callbackStart + 'onSave={'.length, callbackEnd).trimEnd();
  assert.ok(wrappedExpression.endsWith('}'));
  const expression = wrappedExpression.slice(0, -1).trim();

  const oldDraft: TestPlanDraft = { key: 1, ownerId: 'account-a', values: { goal: 'A draft' } };
  let currentDraft: TestPlanDraft = oldDraft;
  const planRepDraftRef = { current: currentDraft };
  const ownerIdRef = { current: 'account-a' as string | null };
  const authenticatedOwnerIdRef = { current: 'account-a' as string | null };
  const authIdentityResolvedRef = { current: true };
  const authGenerationRef = { current: 1 };
  const operationGenerationRef = { current: 1 };
  const capturePlanRepOperationGuard = compileExpression<(ownerId: string | null, draftKey?: number) => () => boolean>(
    declarationExpression('const capturePlanRepOperationGuard = ', '\n\n  // One-off plans.'),
    {
      loading: false,
      authIdentityResolvedRef,
      ownerIdRef,
      authenticatedOwnerIdRef,
      revenueCatAccountGenerationRef: authGenerationRef,
      activeRepGenerationRef: operationGenerationRef,
      isAccountBoundaryInProgress: () => false,
      planRepDraftRef,
      canStartActiveRepForCurrentOwner,
    },
  );
  const saveGate = deferred<boolean>();
  let signalSaveStarted!: () => void;
  const saveStarted = new Promise<void>(resolve => { signalSaveStarted = resolve; });
  let closeCount = 0;
  let calendarUpdates = 0;
  const callback = compileExpression<PlanEditorSave>(expression, {
    draft: oldDraft,
    capturePlanRepOperationGuard,
    completePlanEditorSave,
    planRepDraftRef,
    handleSavePlannedRep: async () => {
      signalSaveStarted();
      return saveGate.promise;
    },
    setRepsCalendarState: () => { calendarUpdates += 1; },
    leavePlanEditor: () => { closeCount += 1; },
  });
  return {
    callback,
    oldDraft,
    planRepDraftRef,
    ownerIdRef,
    authenticatedOwnerIdRef,
    authGenerationRef,
    operationGenerationRef,
    saveGate,
    saveStarted,
    get currentDraft() { return currentDraft; },
    set currentDraft(next) {
      currentDraft = next;
      planRepDraftRef.current = next;
    },
    get closeCount() { return closeCount; },
    get calendarUpdates() { return calendarUpdates; },
  };
}

test('a late Save success cannot close or replace a newer Plan Rep editor draft', async () => {
  const harness = createEditorSaveHarness();
  const saving = harness.callback({ dayKey: '2026-10-28' }, null);
  await harness.saveStarted;
  const newerDraft = { key: 2, ownerId: 'account-a', values: { goal: 'B draft' } };
  harness.currentDraft = newerDraft;
  harness.saveGate.resolve(true);

  assert.strictEqual(await saving, false);
  assert.strictEqual(harness.currentDraft, newerDraft);
  assert.strictEqual(harness.closeCount, 0);
  assert.strictEqual(harness.calendarUpdates, 0);
});

test('a late Save failure after an account boundary leaves the replacement draft untouched', async () => {
  const harness = createEditorSaveHarness();
  const saving = harness.callback({ dayKey: '2026-10-28' }, null);
  await harness.saveStarted;
  const accountBDraft = { key: 2, ownerId: 'account-b', values: { goal: 'B draft' } };
  harness.currentDraft = accountBDraft;
  harness.ownerIdRef.current = 'account-b';
  harness.authenticatedOwnerIdRef.current = 'account-b';
  harness.authGenerationRef.current = 2;
  harness.operationGenerationRef.current = 2;
  harness.saveGate.resolve(false);

  assert.strictEqual(await saving, false);
  assert.strictEqual(harness.currentDraft, accountBDraft);
  assert.strictEqual(harness.closeCount, 0);
  assert.strictEqual(harness.calendarUpdates, 0);
});

test('Plan Rep Cancel and category navigation are disabled while Save is pending', () => {
  assert.match(planEditor, /onPress=\{onCancel\} disabled=\{locks\.cancel\}/);
  assert.match(planEditor, /onManage=\{!locks\.manageCategories && onManageCategories \?/);
  assert.match(planEditor, /if \(saving\) return;/);
});

test('Plan Rep category management returns to the same editor with its complete draft and route', () => {
  const editorStart = appRoot.indexOf("if (screen === 'planRep' && planRepDraft)");
  const editorEnd = appRoot.indexOf("if (screen === 'customize')", editorStart);
  const editorRoute = appRoot.slice(editorStart, editorEnd);
  const categoryStart = appRoot.indexOf("if (screen === 'categoryManagement')");
  const categoryEnd = appRoot.indexOf("if (screen === 'shutdown')", categoryStart);
  const categoryRoute = appRoot.slice(categoryStart, categoryEnd);

  assert.ok(editorRoute.includes('initialValues={draft.values}'));
  assert.match(editorRoute, /onManageCategories=\{values => \{[\s\S]*?current\?\.key === draft\.key \? \{ \.\.\.current, values \} : current/);
  assert.ok(editorRoute.includes("setCategoryReturnScreen('planRep')"));
  assert.ok(editorRoute.includes("setScreen('categoryManagement')"));
  const valuesStart = planEditor.indexOf('const values: PlanDraftValues = {');
  const valuesEnd = planEditor.indexOf('// Turning the time on', valuesStart);
  const valuesBlock = planEditor.slice(valuesStart, valuesEnd);
  for (const field of ['goal,', 'dayKey,', 'time,', 'durationMinutes: duration', 'stop,', 'category,', 'predictedEscapeRoute: route', 'reminderEnabled: reminder']) {
    assert.ok(valuesBlock.includes(field), `editor snapshot retains ${field}`);
  }
  assert.ok(categoryRoute.includes('onBack={() => setScreen(categoryReturnScreen)}'));
  assert.ok(categoryRoute.includes('setPlanRepDraft(prev =>')
    && categoryRoute.includes('prev.values.category')
    && categoryRoute.includes('renameMap.get(prev.values.category)!'), 'category rename keeps the selected editor category');
  assert.ok(/catch \{\s*setSaving\(false\);\s*setError\(/.test(planEditor), 'Save errors restore the draft and re-enable Save');

  const manageMarker = 'onManageCategories={';
  const manageStart = editorRoute.indexOf(manageMarker) + manageMarker.length;
  const manageEnd = editorRoute.indexOf('\n          }}', manageStart);
  assert.ok(manageStart >= manageMarker.length && manageEnd > manageStart);
  type CategoryDraft = { key: number; rep: null; dayKey: string; ownerId: string; returnScreen: string; values?: unknown };
  const draft: CategoryDraft = { key: 41, rep: null, dayKey: '2026-10-24', ownerId: 'account-a', returnScreen: 'log' };
  let currentDraft: CategoryDraft | null = draft;
  const planRepDraftRef: { current: CategoryDraft | null } = { current: currentDraft };
  let categoryReturnScreen = 'settings';
  let screen = 'planRep';
  const manageCategories = compileExpression<(values: unknown) => void>(
    `${editorRoute.slice(manageStart, manageEnd)}\n          }`,
    {
      draft,
      planRepDraftRef,
      setPlanRepDraft: (update: (current: typeof draft | null) => typeof draft | null) => {
        currentDraft = update(currentDraft);
        planRepDraftRef.current = currentDraft;
      },
      setCategoryReturnScreen: (next: string) => { categoryReturnScreen = next; },
      setScreen: (next: string) => { screen = next; },
    },
  );
  const values = {
    goal: 'Finish outline',
    dayKey: '2026-10-29',
    time: '09:30',
    durationMinutes: 40,
    stop: 'Deep',
    category: 'Math',
    predictedEscapeRoute: 'Phone',
    reminderEnabled: true,
  };
  manageCategories(values);
  assert.strictEqual(currentDraft.key, draft.key);
  assert.strictEqual(currentDraft.ownerId, draft.ownerId);
  assert.strictEqual(categoryReturnScreen, 'planRep');
  assert.strictEqual(screen, 'categoryManagement');
  assert.deepStrictEqual(currentDraft.values, values);
  const backMarker = 'onBack={';
  const backStart = categoryRoute.indexOf(backMarker) + backMarker.length;
  const backEnd = categoryRoute.indexOf('\n        />', backStart);
  const backExpression = categoryRoute.slice(backStart, backEnd).trim().replace(/\}$/, '');
  const onBack = compileExpression<() => void>(backExpression, {
    categoryReturnScreen,
    setScreen: (next: string) => { screen = next; },
  });
  onBack();
  assert.strictEqual(screen, 'planRep');
});

test('Ritual -> Customize preserves exact past occurrence identity and only arms it after an accepted non-manual start', () => {
  const ritualStart = appRoot.indexOf('onStart={ritual =>');
  const backStart = appRoot.indexOf('onBack={() => {', ritualStart);
  const ritualBack = appRoot.slice(backStart, appRoot.indexOf('        />', backStart));
  const customizeStart = appRoot.indexOf("if (screen === 'customize')");
  const customizeEnd = appRoot.indexOf("if (screen === 'ritual')", customizeStart);
  const customize = appRoot.slice(customizeStart, customizeEnd);
  const customizeStartCallback = customize.slice(
    customize.indexOf('onStart={(goal, type, mode, depth, duration, isManual, manualDurationMins, category) => {'),
    customize.indexOf('onUpgrade=', customize.indexOf('onStart={(goal, type, mode, depth, duration, isManual, manualDurationMins, category) => {')),
  );

  assert.match(ritualBack, /planReference: pendingSession\.planReference/);
  assert.match(ritualBack, /scheduledRepId: pendingSession\.scheduledRepId/);
  assert.match(customizeStartCallback, /const planReference = !isManual \? planDraft\?\.planReference : undefined;/);
  assert.match(customizeStartCallback, /const scheduledRepId = !isManual \? planDraft\?\.scheduledRepId : undefined;/);
  assert.match(customizeStartCallback, /handleStartSession\([\s\S]*?category, scheduledRepId\)/);
  const accepted = customizeStartCallback.indexOf('if (!started) return;');
  const armReference = customizeStartCallback.indexOf('setPendingSession(prev =>');
  assert.ok(accepted >= 0 && armReference > accepted, 'a rejected owner start must not retain planned intent');
  assert.match(customize, /planReference: planDraft\?\.planReference/);
  assert.match(customize, /scheduledRepId: planDraft\?\.scheduledRepId/);
});

test('Customize arms only the accepted planned start, keeps legacy recurring ID, and strips plan identity from manual starts', () => {
  const customizeStart = appRoot.indexOf("if (screen === 'customize')");
  const customizeEnd = appRoot.indexOf("if (screen === 'ritual')", customizeStart);
  const customize = appRoot.slice(customizeStart, customizeEnd);
  const startMarker = 'onStart={(goal, type, mode, depth, duration, isManual, manualDurationMins, category) => {';
  const start = customize.indexOf(startMarker);
  const end = customize.indexOf('\n          }}', start);
  const callbackBody = `${customize.slice(start + 'onStart={'.length, end).trimEnd()}\n          }`;
  assert.ok(start >= 0 && end > start && callbackBody.endsWith('}'));
  const callbackExpression = callbackBody.trim();

  const oneOffReference: SessionPlanReference = {
    kind: 'one-off', sourceId: 'one-off-1', occurrenceDayKey: '2026-10-24',
  };
  const recurringReference: SessionPlanReference = {
    kind: 'recurring', sourceId: 'series-1', occurrenceDayKey: '2026-10-24',
  };
  const runStart = (planDraft: Record<string, unknown>, isManual: boolean, accepted: boolean) => {
    const startArguments: unknown[][] = [];
    const pendingSessionRef: { current: Record<string, unknown> | null } = { current: null };
    let planDraftAfter: Record<string, unknown> | null = planDraft;
    const callback = compileExpression<(goal: string, type: string, mode: string, depth: string, duration: number, isManual: boolean, manualDurationMins?: number, category?: string) => void>(
      callbackExpression,
      {
        planDraft,
        handleStartSession: (...args: unknown[]) => {
          startArguments.push(args);
          if (accepted && !isManual) {
            pendingSessionRef.current = {
              goal: args[0],
              ...(typeof args[11] === 'string' ? { scheduledRepId: args[11] } : {}),
            };
          }
          return accepted;
        },
        setPendingSession: (update: (session: Record<string, unknown> | null) => Record<string, unknown> | null) => {
          pendingSessionRef.current = update(pendingSessionRef.current);
        },
        pendingSessionFromTomorrowsTaskRef: { current: false },
        setPlanDraft: (next: Record<string, unknown> | null) => { planDraftAfter = next; },
      },
    );
    callback('Study', 'Focus', 'Moderate', 'Deep', 25, isManual, undefined, 'Math');
    return { pendingSession: pendingSessionRef.current, planDraftAfter, startArguments };
  };

  const occurrenceCases: Array<{ reference: SessionPlanReference; scheduledRepId?: string }> = [
    { reference: oneOffReference },
    { reference: recurringReference, scheduledRepId: 'series-1' },
  ];
  const drafts = occurrenceCases.map((item, index) => {
    const ritualBack = getPlanDraftAfterRitualBack(savedSession(`pending-${index}`, item.reference, item.scheduledRepId));
    assert.strictEqual(ritualBack.pendingSession, null);
    assert.strictEqual(ritualBack.navigatedTo, 'customize');
    const planDraft = ritualBack.planDraft;
    if (planDraft === null) throw new Error('Ritual Back did not restore the plan draft.');
    assert.deepStrictEqual(planDraft.planReference, item.reference);
    assert.strictEqual(planDraft.scheduledRepId, item.scheduledRepId);
    return planDraft;
  });

  const acceptedOneOff = runStart(drafts[0]!, false, true);
  assert.strictEqual(acceptedOneOff.pendingSession?.planReference, oneOffReference);
  assert.strictEqual(acceptedOneOff.startArguments[0][11], undefined);
  assert.strictEqual(acceptedOneOff.planDraftAfter, null);
  const oneOffSaved = savedSession('saved-one-off', acceptedOneOff.pendingSession?.planReference as SessionPlanReference);
  assert.deepStrictEqual(getPlanOccurrenceCompletion(oneOffReference, [oneOffSaved]), {
    completed: true,
    sessionId: oneOffSaved.id,
  });
  assert.strictEqual(getPlanOccurrenceCompletion({ ...oneOffReference, occurrenceDayKey: '2026-10-25' }, [oneOffSaved]).completed, false);

  const acceptedRecurring = runStart(drafts[1]!, false, true);
  assert.strictEqual(acceptedRecurring.pendingSession?.planReference, recurringReference);
  assert.strictEqual(acceptedRecurring.pendingSession?.scheduledRepId, 'series-1');
  assert.strictEqual(acceptedRecurring.startArguments[0][11], 'series-1');
  const recurringSaved = savedSession(
    'saved-recurring',
    acceptedRecurring.pendingSession?.planReference as SessionPlanReference,
    acceptedRecurring.pendingSession?.scheduledRepId as string,
  );
  assert.deepStrictEqual(getPlanOccurrenceCompletion(recurringReference, [recurringSaved]), {
    completed: true,
    sessionId: recurringSaved.id,
  });
  assert.strictEqual(getPlanOccurrenceCompletion({ ...recurringReference, occurrenceDayKey: '2026-10-25' }, [recurringSaved]).completed, false);

  const acceptedManual = runStart(drafts[0]!, true, true);
  assert.strictEqual(acceptedManual.pendingSession, null);
  assert.strictEqual(acceptedManual.startArguments[0][11], undefined);

  const rejected = runStart(drafts[0]!, false, false);
  assert.strictEqual(rejected.pendingSession, null);
  assert.strictEqual(rejected.planDraftAfter, drafts[0]);
  assert.strictEqual(rejected.startArguments.length, 1);

  const customizeEntryStart = appRoot.indexOf('onCustomizeRep={');
  const customizeEntryEnd = appRoot.indexOf('\n      onRecoveryClick', customizeEntryStart);
  const customizeEntryExpression = appRoot
    .slice(customizeEntryStart + 'onCustomizeRep={'.length, customizeEntryEnd)
    .trim()
    .replace(/\}$/, '');
  let stalePlanDraft: Record<string, unknown> | null = { planReference: oneOffReference };
  let route = 'dashboard';
  const onCustomizeRep = compileExpression<() => void>(customizeEntryExpression, {
    setPlanDraft: (next: Record<string, unknown> | null) => { stalePlanDraft = next; },
    navigate: (next: string) => { route = next; },
  });
  onCustomizeRep();
  assert.strictEqual(stalePlanDraft, null);
  assert.strictEqual(route, 'customize');
});

// TEM-274 editor defect: a Save snapshot is taken from live controls. Any control that stays editable
// while Save is pending can change the form after the snapshot, and the success path then discards it.
test('TEM-274: every Plan Rep control reads the save lock, so nothing can change after a Save snapshot is taken', () => {
  for (const control of ['goal', 'date', 'time', 'duration', 'intensity', 'depth', 'category', 'route', 'reminder', 'cancel', 'manageCategories', 'remove', 'save']) {
    assert.ok(planEditor.includes(`locks.${control}`), `the ${control} control reads the save lock`);
  }
  assert.ok(planEditor.includes('editable={!locks.goal}'), 'the goal field is read-only while saving');
  assert.ok(planEditor.includes('disabled={locks.cancel}'), 'Cancel is disabled while saving');
  assert.ok(planEditor.includes('!locks.manageCategories'), 'the Manage categories link is gated while saving');
  assert.ok(planEditor.includes('disabled={depthShallow || locks.intensity}'), 'the intensity row stays locked while saving');
});

test('TEM-274: starting a Plan Rep save closes any open picker so its value cannot change mid-save', () => {
  const saveStart = planEditor.indexOf('const save = async () => {');
  const saveEnd = planEditor.indexOf('const confirmRemove', saveStart);
  assert.ok(saveStart >= 0 && saveEnd > saveStart);
  const save = planEditor.slice(saveStart, saveEnd);
  assert.ok(save.includes('setPicker(null);'));
  assert.ok(save.includes('setOpenPicker(null);'));
});

test('TEM-274: the shared TextField forwards editable so the goal can be locked during a save', () => {
  const components = fs.readFileSync(path.join(__dirname, '../src/components/index.tsx'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(components, /export function TextField\(\{[\s\S]*?editable = true,/);
  assert.match(components, /<TextInput[\s\S]*?editable=\{editable\}/);
});

test('TEM-274: a Plan Rep Save completes through the draft-identity gate before the editor can close', () => {
  const editorStart = appRoot.indexOf("if (screen === 'planRep' && planRepDraft)");
  const callbackStart = appRoot.indexOf('onSave={async (fields, existingId) => {', editorStart);
  const callbackEnd = appRoot.indexOf('          onRemove=', callbackStart);
  assert.ok(editorStart >= 0 && callbackStart > editorStart && callbackEnd > callbackStart);
  const callback = appRoot.slice(callbackStart, callbackEnd);
  assert.match(callback, /completePlanEditorSave\(\{/);
  assert.ok(callback.includes('isSameDraftOpen: () => planRepDraftRef.current?.key === draft.key'));
  assert.ok(callback.includes('isOperationCurrent: isCurrentOperation'));
});

// TEM-274 data-consistency defect: a rename must reach saved one-off plans, or the calendar cannot
// resolve their color and still shows the old name. Session history is a forward-only snapshot.
test('TEM-274: a category rename migrates saved one-off plans through the same rename map, and never rewrites session history', () => {
  const start = appRoot.indexOf("if (screen === 'categoryManagement')");
  const end = appRoot.indexOf("if (screen === 'shutdown')", start);
  const route = appRoot.slice(start, end);
  assert.match(route, /plannedReps: renameMap\.size > 0 && prev\.plannedReps\s*\?\s*migratePlannedRepCategoryNames\(prev\.plannedReps, renameMap, /);
  assert.doesNotMatch(route, /sessions/);
});


test('planned start returns the tap-time block and only arms accepted plans', () => {
  const auth = { current: 'account-a' as string | null };
  const reference = { kind: 'one-off', sourceId: 'p', occurrenceDayKey: '2026-10-27' };
  let pending: Record<string, unknown> | null = null;
  const handleStartSession = compileExpression<(...args: unknown[]) => boolean>(
    declarationExpression('const handleStartSession = ', '  const handleStartRecommended'),
    {
      loading: false, isAccountBoundaryInProgress: () => false, getStartRepBlock,
      activeRepRecoveryStateRef: { current: 'settled' },
      ownerIdRef: { current: 'account-a' }, authenticatedOwnerIdRef: auth,
      authIdentityResolvedRef: { current: true }, pendingRepStartSourceRef: { current: '' },
      fireHaptic: () => {}, getDailyCapacityRemaining: () => 100, userState: { sessions: [] },
      premium: false, LOW_FOCUS_TANK_THRESHOLD_PERCENT: 10, createId: () => 'session',
      nextSemanticEditTime: () => 1,
      setPendingSession: (value: Record<string, unknown>) => { pending = value; }, setScreen: () => {},
    },
  );
  const start = compileExpression<(entry: unknown) => { started: boolean; block: string | null }>(
    declarationExpression('const handleStartPlan = ', '  const openPlanRepEditor'),
    {
      getPlanStartSetup: () => ({ goal: 'Read', type: 'Focus', mode: 'Moderate', depth: 'Deep', durationMinutes: 25, planReference: reference }),
      handleStartSession,
      setPendingSession: (update: (value: Record<string, unknown> | null) => Record<string, unknown> | null) => { pending = update(pending); },
    },
  );
  auth.current = null;
  assert.deepStrictEqual(start({}), { started: false, block: 'signInRequired' });
  assert.strictEqual(pending, null);
  auth.current = 'account-a';
  assert.deepStrictEqual(start({}), { started: true, block: null });
  assert.strictEqual((pending as Record<string, unknown> | null)?.planReference, reference);
});

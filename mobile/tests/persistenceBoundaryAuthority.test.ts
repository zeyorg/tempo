import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { restoreActiveRepSnapshotForCurrentOwner } from '../src/shared/lib/activeRepPersistence';
import {
  ACCOUNT_RESET_PENDING_KEY,
  USER_STATE_KEY,
  createUserStateStore,
  type CacheOwner,
  type UserStateStorageBackend,
} from '../src/storage/userStateStore';
import type { PlannedRep, UserState } from '../src/shared/types';
import { createCloudSyncAuthorization, isCurrentAuthorizedUser } from '../src/supabase/cloudSyncAuthorization';
import { mergeState } from '../src/supabase/merge';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

// Account-boundary behavior runs through the real AppRoot handler sources, the real persistence
// barrier, and the real user-state store. Only React, native modules, and the network are
// replaced. Assertions read the stored bytes, so a write that lands under the wrong owner or
// after a reset fails the test.

const APP_ROOT_SOURCE = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

function sliceAppRoot(startMarker: string, endMarker: string, exported: string): string {
  const start = APP_ROOT_SOURCE.indexOf(startMarker);
  assert.ok(start >= 0, `AppRoot is missing ${startMarker.trim()}`);
  const end = APP_ROOT_SOURCE.indexOf(endMarker, start + startMarker.length);
  assert.ok(end > start, `AppRoot is missing the end marker after ${startMarker.trim()}`);
  return ts.transpileModule(`${APP_ROOT_SOURCE.slice(start, end)}\nreturn ${exported};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
}

function instantiate<T>(code: string, deps: Record<string, unknown>): T {
  return new Function(...Object.keys(deps), code)(...Object.values(deps)) as T;
}

type Owner = CacheOwner;
type Outcome = { ok: boolean; message: string };
type Reconciliation =
  | { verified: false }
  | { verified: true; userId: string; sameOwner: boolean; remote: UserState };

const identity = (fn: unknown) => fn;
const FRESH_SIGNED_OUT: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: false };
const STATE_A0: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { focusGoal: 'a-saved' } };
const STATE_A1: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { focusGoal: 'a-unsaved-edit' } };
const STATE_B: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { focusGoal: 'b-cloud' } };
const STATE_A_REMOTE: UserState = { sessions: [], shutdownNotes: [], onboardingComplete: true, preferences: { focusGoal: 'a-other-device' } };
const UNCOMMITTED_PLAN: PlannedRep = { id: 'uncommitted', dayKey: '2026-11-07', goal: 'Draft study notes', durationMinutes: 25, mode: 'Moderate', depth: 'Deep', createdAt: 1000, updatedAt: 1000 };

const valueOf = (state: UserState) => state.preferences?.focusGoal ?? 'none';
const envelope = (state: UserState, owner: Owner) => JSON.stringify({ version: 2, state, ownerId: owner });

class MemoryBackend implements UserStateStorageBackend {
  readonly values = new Map<string, string>();
  readonly writes: string[] = [];
  private failingKey: string | null = null;
  private failuresLeft = 0;

  /** The next `times` writes to `key` fail; later writes succeed. */
  failSetsFor(key: string, times: number): void {
    this.failingKey = key;
    this.failuresLeft = times;
  }

  async getAllKeys(): Promise<readonly string[]> { return [...this.values.keys()]; }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.failingKey === key && this.failuresLeft > 0) {
      this.failuresLeft -= 1;
      throw new Error(`storage write failed: ${key}`);
    }
    this.values.set(key, value);
    this.writes.push(key);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
    this.writes.push(`remove:${key}`);
  }
}

function createAccountHarness() {
  const backend = new MemoryBackend();
  const store = createUserStateStore(backend);
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const persistenceBarrierRef = { current: barrier };
  const pendingPlanSavesRef = { current: new Set<Promise<void>>() };
  const cacheEpochRef = { current: 0 };

  const ownerIdRef: { current: Owner } = { current: 'a' };
  const userStateRef: { current: UserState } = { current: STATE_A0 };
  const authenticatedOwnerIdRef: { current: string | null } = { current: 'a' };
  const revenueCatAccountGenerationRef = { current: 0 };
  const activeRepGenerationRef = { current: 0 };
  const boundaryRef = { current: false };
  const signInTokenRef = { current: 0 };
  const authFlowGenerationRef = { current: 0 };
  const cloudSyncAuthorizationRef = { current: createCloudSyncAuthorization() };
  cloudSyncAuthorizationRef.current.verify('a');
  const persistenceRetryTimerRef: { current: unknown } = { current: null };
  const persistenceRetryCountRef = { current: 0 };
  const persistenceRetryMountedRef = { current: true };

  // Scheduled retry timers, in order. Tests fire them explicitly.
  const timers: Array<{ callback: () => void; delay: number }> = [];
  const saveAttempts: Array<{ owner: Owner; value: string; ok: boolean }> = [];
  const alerts: string[] = [];
  const warnings: string[] = [];
  const showActiveRepWriteFailure = (error?: unknown) => { alerts.push(`Storage error: ${String(error ?? '')}`); };
  const disk = { failSaves: 0, pause: null as Promise<void> | null, writesStarted: 0 };
  // The live auth session as Supabase reports it, and the reconciliation the next sign-in returns.
  const session = { userId: 'a' as string | null };
  const reconciliation: { current: Reconciliation } = { current: { verified: false } };
  const signOutOutcome: { current: Outcome } = { current: { ok: true, message: '' } };
  const deleteOutcome: { current: Outcome } = { current: { ok: true, message: '' } };
  let pendingCommit: UserState | null = null;

  // Mirrors the Supabase auth listener: every session change bumps the identity generation.
  const observeAuthSession = (userId: string | null) => {
    session.userId = userId;
    if (authenticatedOwnerIdRef.current !== userId) activeRepGenerationRef.current += 1;
    authenticatedOwnerIdRef.current = userId;
    revenueCatAccountGenerationRef.current += 1;
  };

  const saveUserState = async (state: UserState, owner: Owner) => {
    disk.writesStarted += 1;
    const pause = disk.pause;
    if (pause) await pause;
    const value = valueOf(state);
    if (disk.failSaves > 0) {
      disk.failSaves -= 1;
      saveAttempts.push({ owner, value, ok: false });
      throw new Error('disk');
    }
    await store.save(state, owner);
    saveAttempts.push({ owner, value, ok: true });
  };

  const warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')); };

  const persistUserState = instantiate<(owner: Owner) => Promise<boolean | void>>(
    sliceAppRoot('  const persistUserState = ', '  const schedulePersistenceRetry = ', 'persistUserState'),
    {
      useCallback: identity,
      persistenceBarrierRef,
      ownerIdRef,
      userStateRef,
      revenueCatAccountGenerationRef,
      isAccountBoundaryInProgress: () => boundaryRef.current,
      saveUserState,
      showActiveRepWriteFailure,
    },
  );

  const schedulePersistenceRetry = instantiate<() => void>(
    sliceAppRoot('  const schedulePersistenceRetry = ', '  // F-058', 'schedulePersistenceRetry'),
    {
      useCallback: identity,
      persistenceRetryTimerRef,
      persistenceRetryCountRef,
      persistenceRetryMountedRef,
      showActiveRepWriteFailure,
      ownerIdRef,
      activeRepGenerationRef,
      persistenceBarrierRef,
      setTimeout: (callback: () => void, delay: number) => {
        timers.push({ callback, delay });
        return timers.length;
      },
      console: { warn },
    },
  );

  // A React commit runs the persistence effect for the committed state.
  const setUserStateAndRef = (next: UserState) => {
    userStateRef.current = next;
    pendingCommit = next;
  };
  const flushCommit = () => {
    if (!pendingCommit) return Promise.resolve();
    pendingCommit = null;
    return persistUserState(ownerIdRef.current).catch(() => schedulePersistenceRetry());
  };

  const isCurrentAccountExitOwner = instantiate<(expected: string | null) => Promise<boolean>>(
    sliceAppRoot('  const isCurrentAccountExitOwner = ', '  const restoreActiveRepAfterFailedAccountExit = ', 'isCurrentAccountExitOwner'),
    {
      useCallback: identity,
      ownerIdRef,
      cloudSyncAuthorizationRef,
      isCurrentAuthorizedUser,
      getSyncUserId: async () => session.userId,
    },
  );

  const setActiveRepBoundaryInProgress = (inProgress: boolean) => {
    boundaryRef.current = inProgress;
    activeRepGenerationRef.current += 1;
  };

  const restoreActiveRepAfterFailedAccountExit = instantiate<(
    persisted: unknown,
    activityId: string | null,
    deactivatedAt: string | null,
    restorePush: (id: string, at: string | null) => Promise<void>,
  ) => Promise<boolean>>(
    sliceAppRoot('  const restoreActiveRepAfterFailedAccountExit = ', '  const handleSignOut = ', 'restoreActiveRepAfterFailedAccountExit'),
    {
      useCallback: identity,
      restoreActiveRepSnapshotForCurrentOwner,
      ownerIdRef,
      authenticatedOwnerIdRef,
      getSyncUserId: async () => session.userId,
      observeAuthenticatedOwner: () => {},
      writeActiveRepForCurrentOwner: async () => true,
      setActiveRepBoundaryInProgress,
      schedulePersistenceRetry,
      console: { warn },
    },
  );

  const sharedDeps = {
    useCallback: identity,
    showActiveRepWriteFailure,
    ownerIdRef,
    userStateRef,
    authenticatedOwnerIdRef,
    persistenceBarrierRef,
    pendingPlanSavesRef,
    cacheEpochRef,
    signInTokenRef,
    authFlowGenerationRef,
    cloudSyncAuthorizationRef,
    isAccountBoundaryInProgress: () => boundaryRef.current,
    setActiveRepBoundaryInProgress,
    setUserStateAndRef,
    setUserState: setUserStateAndRef,
    // In React the remote setter updates state and the following commit refreshes the ref.
    setUserStateFromRemote: (next: UserState | ((previous: UserState) => UserState)) => {
      setUserStateAndRef(typeof next === 'function' ? next(userStateRef.current) : next);
    },
    invalidateCloudAuthorization: () => cloudSyncAuthorizationRef.current.invalidate(),
    setCloudSyncStatus: () => {},
    setAccountEmail: () => {},
    setAccountVerified: () => {},
    navigate: () => {},
    schedulePersistenceRetry,
    saveUserState,
    archiveUserStateSnapshot: (state: UserState, owner: Owner) => store.archiveSnapshot(state, owner),
    resetAchievementUnlockTracking: () => {},
    resetAnalyticsIdentity: () => {},
    reconcileNotificationsAfterAccountReplace: () => {},
    // No active rep exists in this harness. Mirror AppRoot's fast path: commit
    // directly without raising the account-boundary flag.
    clearActiveRepForAccountBoundary: async (
      _userId: string | null,
      _force: boolean,
      _known: unknown,
      commit?: () => void,
      prepareCommit?: () => Promise<void>,
    ) => {
      // Production prepares (and durably archives) the adoption before the
      // synchronous owner commit runs; the harness must honor both steps.
      await prepareCommit?.();
      commit?.();
    },
    writeActiveRep: async () => {},
    loadActiveRep: async () => null,
    selectActiveRepSnapshotForRollback: () => null,
    latestActiveRepWriteRef: { current: null },
    activeRepCleanupContextRef: { current: { timerResumeState: undefined, staleRecovery: null } },
    createFreshSignedOutState: () => FRESH_SIGNED_OUT,
    createFreshInstallState: () => FRESH_SIGNED_OUT,
    deactivateLiveActivityPushBeforeSignOut: async () => null,
    restoreLiveActivityPushAfterFailedSignOut: async () => {},
    prepareLocalAccountReset: (fresh: UserState, options?: { deletesAccount?: boolean }) => store.prepareAccountReset(fresh, options),
    cancelLocalAccountReset: () => store.cancelAccountReset(),
    completeLocalAccountReset: (fresh: UserState) => store.completeAccountReset(fresh),
    completeLocalAccountDeletion: (fresh: UserState) => store.completeAccountDeletion(fresh),
    isCurrentAccountExitOwner,
    restoreActiveRepAfterFailedAccountExit,
    Alert: { alert: (title: string, message?: string) => { alerts.push(`${title}: ${message ?? ''}`); } },
    console: { warn },
    supabase: {
      auth: {
        signOut: async () => {},
        getSession: async () => ({ data: { session: session.userId === null ? null : { user: { id: session.userId } } } }),
        getUser: async () => ({ data: { user: session.userId === null ? null : { id: session.userId, is_anonymous: false, email: null } } }),
      },
    },
    authSignOut: async (): Promise<Outcome> => {
      if (!signOutOutcome.current.ok) return { ...signOutOutcome.current };
      observeAuthSession(null);
      return { ok: true, message: '' };
    },
    deleteAccount: async (): Promise<Outcome> => {
      if (!deleteOutcome.current.ok) return { ...deleteOutcome.current };
      observeAuthSession(null);
      return { ok: true, message: '' };
    },
    isAppleAccount: async () => false,
  };

  const handleSignOut = instantiate<() => Promise<void>>(
    sliceAppRoot('  const handleSignOut = ', '  const handleDeleteAccount = ', 'handleSignOut'),
    sharedDeps,
  );
  const handleDeleteAccount = instantiate<() => Promise<void>>(
    sliceAppRoot('  const handleDeleteAccount = ', '  // Deep-link handler', 'handleDeleteAccount'),
    { ...sharedDeps, setTrialWelcomeOwner: async () => {} },
  );
  const rollbackIncompleteSignIn = instantiate<(token: number, expectedUserId?: string) => Promise<boolean>>(
    sliceAppRoot('  const rollbackIncompleteSignIn = ', '  // Cancels any reminders scheduled for the account/state being replaced', 'rollbackIncompleteSignIn'),
    sharedDeps,
  );
  const handleSignedIn = instantiate<(options?: { expectedUserId?: string; navigateOnSuccess?: boolean; authFlowToken?: number }) => Promise<boolean>>(
    sliceAppRoot('  const handleSignedIn = ', '  const handleStandardSignIn = ', 'handleSignedIn'),
    {
      ...sharedDeps,
      rollbackIncompleteSignIn,
      persistUserState,
      fetchAccountReconciliation: async () => reconciliation.current,
      getSyncUserId: async () => session.userId,
      mergeState,
      pushState: async () => {},
      adoptAchievementUnlockTrackingForNewOwner: () => {},
      cancelTrialReminderAfterAccountChange: () => {},
      refreshAnalyticsIdentity: async () => {},
      isPermanentAuthUser: (user: { is_anonymous?: boolean } | null | undefined) => Boolean(user && !user.is_anonymous),
      emailIfPermanent: () => null,
    },
  );

  const persistPlannedReps = instantiate<(update: (plans: unknown[]) => unknown[], owner: Owner, guard: () => boolean) => Promise<boolean>>(
    sliceAppRoot('  const persistPlannedReps = ', '  const handleSavePlannedRep', 'persistPlannedReps'),
    {
      ownerIdRef, userStateRef, activeRepGenerationRef, persistenceBarrierRef,
      pendingPlanSavesRef,
      cacheEpochRef,
      prepareUserState: (_previous: UserState, next: UserState) => next,
      setUserState: (update: (state: UserState) => UserState) => setUserStateAndRef(update(userStateRef.current)),
      saveUserState, isAccountBoundaryInProgress: () => boundaryRef.current,
      schedulePersistenceRetry, Alert: { alert: () => {} }, console: { warn },
      showActiveRepWriteFailure,
    },
  );

  return {
    backend,
    store,
    barrier,
    timers,
    saveAttempts,
    alerts,
    warnings,
    disk,
    session,
    reconciliation,
    signOutOutcome,
    deleteOutcome,
    ownerIdRef,
    userStateRef,
    activeRepGenerationRef,
    persistPlannedReps,
    boundaryRef,
    observeAuthSession,
    handleSignOut,
    handleDeleteAccount,
    handleSignedIn: (options: { expectedUserId?: string }) => handleSignedIn({ ...options, navigateOnSuccess: false }),
    rollbackIncompleteSignIn,
    async seedCache(state: UserState, owner: Owner) {
      await store.save(state, owner);
      ownerIdRef.current = owner;
      userStateRef.current = state;
    },
    /** Commits an edit and runs the persistence effect for it. The write may queue behind a reset, so callers settle rather than await it. */
    async edit(state: UserState) {
      setUserStateAndRef(state);
      void flushCommit();
      await settle();
    },
    /** Commits a state without running the persistence effect, as a React batch would before it commits. */
    commitOnly(state: UserState) {
      setUserStateAndRef(state);
    },
    flushCommit,
    /** Fires scheduled retry timers in order, including timers that the retries schedule themselves. */
    async fireRetryTimers(maxFires = 6) {
      for (let fired = 0; timers.length > 0; fired += 1) {
        assert.ok(fired < maxFires, `retry timers did not settle: ${JSON.stringify({ pending: barrier.hasPending(), retained: barrier.hasRetainedFailure(), owner: ownerIdRef.current, auth: session.userId, attempts: saveAttempts, alerts, warnings })}`);
        timers.shift()!.callback();
        await settle();
      }
    },
  };
}

async function settle() {
  for (let i = 0; i < 8; i += 1) await new Promise(resolve => setImmediate(resolve));
}

type AccountHarness = ReturnType<typeof createAccountHarness>;

async function failNextSaveAndEdit(h: AccountHarness, edit: UserState) {
  h.disk.failSaves = 1;
  await h.edit(edit);
  assert.strictEqual(h.barrier.hasPending(), true, 'the failed edit stays pending for retry');
}

function successfulSaves(h: AccountHarness): string[] {
  return h.saveAttempts.filter(attempt => attempt.ok).map(attempt => `${String(attempt.owner)}:${attempt.value}`);
}

// Barrier contract: the account reset path has explicit priority over queued writes.

test('an account reset is not stranded behind a failing in-flight ordinary write', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let boundary = false;
  const first = barrier.run(async () => { await gate; if (boundary) throw new Error('Account boundary in progress'); });
  const firstFailure = assert.rejects(first, /boundary/);
  boundary = true;
  let reset = false;
  const resetResult = barrier.runAccountReset(async () => { reset = true; });
  release();
  await firstFailure;
  assert.strictEqual(await resetResult, true);
  assert.strictEqual(reset, true, 'reset was stranded behind the failed ordinary write');
  assert.strictEqual(barrier.hasPending(), false);
});

test('an account reset drops queued writes for the replaced cache instead of running them', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ran: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const inFlight = barrier.runExact(async () => { await gate; ran.push('in-flight'); });
  const staleOrdinary = barrier.run(() => { ran.push('stale-ordinary'); });
  const staleExact = barrier.runExact(() => { ran.push('stale-exact'); });
  const reset = barrier.runAccountReset(() => { ran.push('reset'); });
  release();
  assert.strictEqual(await inFlight, true, 'the write already running reports its own result');
  assert.strictEqual(await staleOrdinary, false, 'a superseded ordinary write is not saved');
  assert.strictEqual(await staleExact, false, 'a superseded ordered write is not saved');
  assert.strictEqual(await reset, true);
  assert.deepStrictEqual(ran, ['in-flight', 'reset']);
});

test('a failed account reset stays ahead of later writes and retries before them', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ran: string[] = [];
  let attempts = 0;
  const reset = barrier.runAccountReset(() => {
    attempts += 1;
    if (attempts === 1) throw new Error('reset write failed');
    ran.push('reset');
  });
  await assert.rejects(reset, /reset write failed/);
  assert.strictEqual(barrier.hasPending(), true, 'a failed reset is retained until it succeeds');
  const later = barrier.run(() => { ran.push('later'); });
  assert.strictEqual(await later, true);
  assert.deepStrictEqual(ran, ['reset', 'later'], 'the reset completed before the later write');
  assert.strictEqual(attempts, 2);
});

test('supersedeQueued drops unstarted ordinary writes but keeps a pending reset in front of later writes', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  const ran: string[] = [];
  let resetAttempts = 0;
  const reset = barrier.runAccountReset(() => {
    resetAttempts += 1;
    if (resetAttempts <= 2) throw new Error('reset write failed');
    ran.push('reset');
  });
  await assert.rejects(reset, /reset write failed/);
  const stale = barrier.run(() => { ran.push('stale-ordinary'); });
  assert.strictEqual(barrier.hasPending(), true);
  barrier.supersedeQueued();
  assert.strictEqual(await stale, false, 'the superseded write is never saved');
  assert.strictEqual(barrier.hasPending(), true, 'the pending reset is kept');
  assert.strictEqual(await barrier.retry(), true);
  assert.deepStrictEqual(ran, ['reset']);
  assert.strictEqual(barrier.hasPending(), false);
});

// Real account flows through the AppRoot handler sources.

test('failed sign-in repairs an in-flight uncommitted plan under the retained cache owner', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  let release!: () => void;
  h.disk.pause = new Promise<void>(resolve => { release = resolve; });
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => h.activeRepGenerationRef.current === generation);
  await settle();
  assert.strictEqual(h.barrier.hasPending(), true, 'the plan write is in flight');
  assert.strictEqual(h.disk.writesStarted, 1, 'the plan reached the storage callback');
  h.observeAuthSession('b');
  h.reconciliation.current = { verified: false };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'b' }), false);
  assert.strictEqual(h.ownerIdRef.current, 'a');
  h.disk.pause = null;
  release();
  assert.strictEqual(await saving, false);
  await settle();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'));
});

test('failed reconciliation returning to the cache owner retains its pending edit', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  await failNextSaveAndEdit(h, STATE_A1);

  // A sign-in to account b starts, its verification fails, and the rollback signs the new session out.
  h.observeAuthSession('b');
  h.reconciliation.current = { verified: false };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'b' }), false);
  assert.strictEqual(h.session.userId, null, 'the unverified session was rolled back');
  assert.strictEqual(h.ownerIdRef.current, 'a', 'the cache still belongs to account a');

  await h.fireRetryTimers();
  assert.strictEqual(h.barrier.hasPending(), false);
  assert.deepStrictEqual(successfulSaves(h), ['a:a-unsaved-edit']);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A1, 'a'));
  assert.strictEqual(h.saveAttempts.some(attempt => attempt.owner === 'b'), false, 'nothing was written for account b');
});

for (const action of ['sign-out', 'deletion'] as const) {
  test(`${action} keeps the account intact while an in-flight save is pending`, async () => {
    const h = createAccountHarness();
    await h.seedCache(STATE_A0, 'a');
    let release!: () => void;
    h.disk.pause = new Promise<void>(resolve => { release = resolve; });
    h.disk.failSaves = 1;
    h.commitOnly(STATE_A1);
    const inFlightEdit = h.flushCommit();
    await settle();
    const handler = action === 'sign-out' ? h.handleSignOut() : h.handleDeleteAccount();
    await handler;
    assert.strictEqual(h.ownerIdRef.current, 'a', 'pending changes must keep their account owner');
    assert.strictEqual(h.userStateRef.current, STATE_A1);
    assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'));
    assert.strictEqual(h.backend.values.has(ACCOUNT_RESET_PENDING_KEY), false);
    assert.match(h.alerts[0], action === 'sign-out' ? /^Still saving:/ : /^Account deletion unavailable:/);
    h.disk.pause = null;
    release();
    await inFlightEdit;
    assert.strictEqual(h.barrier.hasPending(), true, 'the failed write is retained');
    await h.fireRetryTimers();
    assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A1, 'a'));
    assert.deepStrictEqual(successfulSaves(h), ['a:a-unsaved-edit']);
    assert.strictEqual(h.barrier.hasPending(), false);
    assert.strictEqual(h.boundaryRef.current, false);
  });
}

test('a rejected sign-out keeps the cache and unsaved edit, and the edit is written on retry', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  await failNextSaveAndEdit(h, STATE_A1);
  h.signOutOutcome.current = { ok: false, message: 'Sign-out failed. Your session was kept.' };

  await h.handleSignOut();

  assert.strictEqual(h.ownerIdRef.current, 'a');
  assert.strictEqual(h.userStateRef.current, STATE_A1, 'the in-memory edit is kept');
  assert.strictEqual(h.boundaryRef.current, false);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'), 'the disk still holds the saved cache');
  assert.strictEqual(h.backend.values.has(ACCOUNT_RESET_PENDING_KEY), false, 'a cancelled reset leaves no pending marker');
  assert.deepStrictEqual(h.alerts, ['Still saving: Keep Tempo open until your changes are saved, then try signing out again. If saving does not finish, contact support@focustempo.app.']);

  await h.fireRetryTimers();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A1, 'a'));
  assert.strictEqual(h.barrier.hasPending(), false);
  await h.handleSignOut();
  assert.strictEqual(h.ownerIdRef.current, 'a', 'a rejected auth sign-out retains its cache');
  assert.deepStrictEqual(h.alerts.slice(-1), ['Sign-out failed: Sign-out failed. Your session was kept.']);
});

test('a failed reset keeps its marker and stays ahead of the fresh-state write that follows it', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  // The reset's cache write fails on the sign-out attempt and on the immediate retry that the next enqueue triggers.
  h.backend.failSetsFor(USER_STATE_KEY, 2);

  await h.handleSignOut();

  assert.strictEqual(h.ownerIdRef.current, null, 'sign-out finished locally');
  assert.strictEqual(h.boundaryRef.current, false, 'the handler did not wait on the failed reset');
  assert.strictEqual(h.backend.values.has(ACCOUNT_RESET_PENDING_KEY), true, 'the marker still makes the reset durable');
  assert.strictEqual(h.barrier.hasPending(), true, 'the reset stays queued for retry');
  await h.edit(FRESH_SIGNED_OUT);
  assert.strictEqual(h.barrier.hasPending(), true, 'the fresh-state write waits behind the reset');

  await h.fireRetryTimers();

  assert.strictEqual(h.backend.values.has(ACCOUNT_RESET_PENDING_KEY), false);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(FRESH_SIGNED_OUT, null));
  const markerCleared = h.backend.writes.indexOf(`remove:${ACCOUNT_RESET_PENDING_KEY}`);
  const firstWriteAfterMarker = h.backend.writes.indexOf(USER_STATE_KEY, markerCleared + 1);
  assert.ok(markerCleared >= 0 && firstWriteAfterMarker > markerCleared, 'the reset completed before any later write');
  assert.strictEqual(h.barrier.hasPending(), false);
});

test('a switch to another account saves the previous account edit under that account first', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  await failNextSaveAndEdit(h, STATE_A1);

  h.observeAuthSession('b');
  h.reconciliation.current = { verified: true, userId: 'b', sameOwner: false, remote: STATE_B };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'b' }), true);
  await settle();

  assert.strictEqual(h.ownerIdRef.current, 'b');
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_B, 'b'));
  assert.strictEqual(h.barrier.hasPending(), false, 'nothing for account a is still queued');
  await h.fireRetryTimers();
  // The retained edit is flushed first, then TEM-324's prepared commit persists
  // the outgoing owner's final state once more before writing the new primary.
  assert.deepStrictEqual(
    successfulSaves(h),
    ['a:a-unsaved-edit', 'a:a-unsaved-edit', 'b:b-cloud'],
    'the edit saved under a before the switch, and only b after it',
  );
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_B, 'b'));
});

test('a switch is cancelled when the current account edit cannot be saved, and the edit stays with its account', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  await failNextSaveAndEdit(h, STATE_A1);
  h.disk.failSaves = 1; // the save that runs before the switch also fails

  h.observeAuthSession('b');
  h.reconciliation.current = { verified: true, userId: 'b', sameOwner: false, remote: STATE_B };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'b' }), false);

  assert.strictEqual(h.session.userId, null, 'the account-b session was rolled back');
  assert.strictEqual(h.ownerIdRef.current, 'a', 'the cache still belongs to account a');
  assert.strictEqual(h.userStateRef.current, STATE_A1, 'the unsaved edit stays in memory');
  assert.strictEqual(h.alerts.length, 1);
  assert.match(h.alerts[0], /^Sign-in incomplete: Sign-in could not save your account data/);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'), 'nothing for account b reached the disk');

  await h.fireRetryTimers();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A1, 'a'), 'the edit is saved under account a on retry');
  assert.deepStrictEqual(successfulSaves(h), ['a:a-unsaved-edit']);
  assert.strictEqual(h.saveAttempts.some(attempt => attempt.owner === 'b'), false, 'account b was never written');
  assert.strictEqual(h.barrier.hasPending(), false);
});

test('a verified same-account sign-in keeps the unsaved edit in the merged cache', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  await failNextSaveAndEdit(h, STATE_A1);

  h.reconciliation.current = { verified: true, userId: 'a', sameOwner: true, remote: STATE_A_REMOTE };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'a' }), true);
  await settle();
  await h.fireRetryTimers();

  const merged = mergeState(STATE_A1, STATE_A_REMOTE);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(merged, 'a'));
  assert.strictEqual(h.barrier.hasPending(), false);
});

// Retained-cache transaction regressions promoted from the seven independent probes.
// These use actual callback sources and storage bytes, not mounted React effects.
function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
function traceExact(h: AccountHarness) {
  const events: string[] = [];
  const original = h.barrier.runExact.bind(h.barrier);
  let count = 0;
  h.barrier.runExact = (operation, options) => {
    const id = ++count;
    events.push(id + ':enqueue');
    return original(async () => {
      events.push(id + ':start');
      await operation();
      events.push(id + ':end');
    }, options);
  };
  return events;
}

test('retained cache repairs after auth changes away and back to the same owner', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const gate = deferred();
  h.disk.pause = gate.promise;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => h.activeRepGenerationRef.current === generation);
  await settle();
  assert.strictEqual(h.disk.writesStarted, 1);
  h.observeAuthSession('b');
  h.observeAuthSession('a');
  h.disk.pause = null;
  gate.release();
  assert.strictEqual(await saving, false);
  await settle();
  assert.strictEqual(h.ownerIdRef.current, 'a');
  assert.strictEqual(h.userStateRef.current, STATE_A0);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'));
});

test('pending plan save blocks sign-out and safely finishes under its original owner', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const gate = deferred();
  h.disk.pause = gate.promise;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => h.activeRepGenerationRef.current === generation);
  await settle();
  assert.strictEqual(h.disk.writesStarted, 1);
  h.signOutOutcome.current = { ok: false, message: 'session retained' };
  await h.handleSignOut();
  assert.strictEqual(h.ownerIdRef.current, 'a');
  assert.strictEqual(h.boundaryRef.current, false);
  assert.strictEqual(h.activeRepGenerationRef.current, generation, 'the guard must not interrupt the pending plan');
  assert.match(h.alerts[0], /^Still saving:/);
  h.disk.pause = null;
  gate.release();
  assert.strictEqual(await saving, true);
  await settle();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope({ ...STATE_A0, plannedReps: [UNCOMMITTED_PLAN] }, 'a'));
});

test('verified real replacement waits for the running plan then leaves only account b on disk', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const gate = deferred();
  h.disk.pause = gate.promise;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => h.activeRepGenerationRef.current === generation);
  await settle();
  h.observeAuthSession('b');
  h.reconciliation.current = { verified: true, userId: 'b', sameOwner: false, remote: STATE_B };
  let settled = false;
  const signingIn = h.handleSignedIn({ expectedUserId: 'b' }).then(result => { settled = true; return result; });
  await settle();
  assert.strictEqual(settled, false);
  assert.strictEqual(h.ownerIdRef.current, 'a');
  h.disk.pause = null;
  gate.release();
  assert.strictEqual(await saving, false);
  assert.strictEqual(await signingIn, true);
  await settle();
  await h.fireRetryTimers();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_B, 'b'));
  assert.strictEqual(h.barrier.hasPending(), false);
  // TEM-324's adoption contract saves the outgoing owner's final state once more
  // inside the prepared commit before the incoming primary is written.
  assert.deepStrictEqual(
    h.saveAttempts.map(a => a.owner),
    ['a', 'a', 'a', 'b'],
    'the stale write is repaired under a before b replaces the cache',
  );
});

test('pending repair survives failed sign-in when the cache is retained', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const trace = traceExact(h);
  const write = deferred();
  const blocker = deferred();
  h.disk.pause = write.promise;
  let draftOpen = true;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => draftOpen && h.activeRepGenerationRef.current === generation);
  await settle();
  const blocked = h.barrier.runExact(() => blocker.promise);
  draftOpen = false;
  h.disk.pause = null;
  write.release();
  assert.strictEqual(await saving, false);
  await settle();
  assert.ok(trace.includes('3:enqueue'), 'the real callback queued its repair');
  assert.ok(!trace.includes('3:start'), 'the repair is still waiting');
  h.observeAuthSession('b');
  h.reconciliation.current = { verified: false };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'b' }), false);
  blocker.release();
  await blocked;
  await settle();
  await h.fireRetryTimers();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A0, 'a'));
});

test('sign-in flush waits for repair of the running uncommitted plan', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const trace = traceExact(h);
  const write = deferred();
  h.disk.pause = write.promise;
  let draftOpen = true;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => draftOpen);
  await settle();
  h.reconciliation.current = { verified: true, userId: 'a', sameOwner: true, remote: STATE_A_REMOTE };
  const signingIn = h.handleSignedIn({ expectedUserId: 'a' });
  await settle();
  assert.ok(!trace.includes('2:enqueue'), 'sign-in waits for the plan callback to enqueue its repair');
  draftOpen = false;
  h.disk.pause = null;
  write.release();
  assert.strictEqual(await saving, false);
  assert.strictEqual(await signingIn, true);
  await settle();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(mergeState(STATE_A0, STATE_A_REMOTE), 'a'));
  assert.ok(trace.includes('2:end'), 'the callback repair ran');
  assert.ok(trace.includes('3:end'), 'the sign-in flush ran');
  assert.ok(trace.indexOf('2:end') < trace.indexOf('3:start'), 'the flush must not acknowledge durability before the plan callback repairs the write');
});

test('auth switch waits for an already-running repair before replacing the cache', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const write = deferred();
  const repair = deferred();
  h.disk.pause = write.promise;
  let draftOpen = true;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => draftOpen && h.activeRepGenerationRef.current === generation);
  await settle();
  draftOpen = false;
  h.disk.pause = repair.promise;
  write.release();
  assert.strictEqual(await saving, false);
  await settle();
  assert.strictEqual(h.disk.writesStarted, 2, 'the repair entered its storage callback');
  assert.strictEqual(h.saveAttempts.length, 1, 'the repair has not finished');
  h.observeAuthSession('b');
  h.reconciliation.current = { verified: true, userId: 'b', sameOwner: false, remote: STATE_B };
  let settled = false;
  const signingIn = h.handleSignedIn({ expectedUserId: 'b' }).then(result => { settled = true; return result; });
  await settle();
  assert.strictEqual(settled, false);
  assert.strictEqual(h.ownerIdRef.current, 'a');
  h.disk.pause = null;
  repair.release();
  assert.strictEqual(await signingIn, true);
  await settle();
  await h.fireRetryTimers();
  assert.deepStrictEqual(h.saveAttempts.map(a => a.owner), ['a', 'a', 'a', 'b']);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_B, 'b'));
});

test('sign-out waits for pending repair before reset and later same-owner reuse', async () => {
  const h = createAccountHarness();
  await h.seedCache(STATE_A0, 'a');
  const trace = traceExact(h);
  const write = deferred();
  const blocker = deferred();
  h.disk.pause = write.promise;
  let draftOpen = true;
  const generation = h.activeRepGenerationRef.current;
  const saving = h.persistPlannedReps(plans => [...plans, UNCOMMITTED_PLAN], 'a', () => draftOpen && h.activeRepGenerationRef.current === generation);
  await settle();
  const blocked = h.barrier.runExact(() => blocker.promise);
  draftOpen = false;
  h.disk.pause = null;
  write.release();
  assert.strictEqual(await saving, false);
  await settle();
  assert.ok(trace.includes('3:enqueue'));
  assert.ok(!trace.includes('3:start'));
  const signingOut = h.handleSignOut();
  await settle();
  assert.strictEqual(h.ownerIdRef.current, 'a', 'the outstanding repair prevents a reset');
  assert.match(h.alerts[0], /^Still saving:/);
  blocker.release();
  await blocked;
  await signingOut;
  await settle();
  await h.fireRetryTimers();
  assert.ok(trace.includes('3:end'), 'the original cache repair finished before the reset');
  assert.strictEqual(h.barrier.hasPending(), false);
  await h.handleSignOut();
  assert.strictEqual(h.ownerIdRef.current, null);
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(FRESH_SIGNED_OUT, null));
  const attemptsBeforeReuse = h.saveAttempts.length;
  h.observeAuthSession('a');
  h.reconciliation.current = { verified: true, userId: 'a', sameOwner: false, remote: STATE_A_REMOTE };
  assert.strictEqual(await h.handleSignedIn({ expectedUserId: 'a' }), true);
  await settle();
  await h.fireRetryTimers();
  assert.strictEqual(h.backend.values.get(USER_STATE_KEY), envelope(STATE_A_REMOTE, 'a'));
  // The outgoing signed-out state is persisted once more by the prepared commit,
  // then the incoming account's state becomes the primary.
  assert.deepStrictEqual(h.saveAttempts.slice(attemptsBeforeReuse).map(a => a.value), ['none', 'a-other-device']);
});

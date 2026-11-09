import assert from 'assert';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';
import { commitOwnerChangeAfterCleanup, createCloudSyncAuthorization } from '../src/supabase/cloudSyncAuthorization';
import { mergeState as mergeSignInState } from '../src/supabase/merge';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { awaitPendingPlanSaves } from '../src/shared/lib/pendingPlanSaves';
import { createRepSaveHarness } from './repSaveHarness';
import { appRootModuleFunction } from './appRootModuleFunctions';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';
import {
  clearActiveRepSnapshotForCurrentOwner,
  isAccountBoundarySessionCurrent,
  isActiveRepOwnedByCurrentUser,
  isActiveRepOwnerCurrentForStorageWrite,
  isActiveRepOwnerKnownAndMatches,
  isActiveRepOperationCurrent,
  restoreActiveRepSnapshotForCurrentOwner,
  shouldPreserveInMemoryActiveRepForAccountBoundary,
} from '../src/shared/lib/activeRepPersistence';
import { createUserStateStore, USER_STATE_KEY, UnconfirmedAccountDeletionError, UnreadableUserStateError } from '../src/storage/userStateStore';

// Runs the real handleSignedIn, clearActiveRepForAccountBoundary and related
// useCallback arrows extracted from AppRoot.tsx. Storage is an in-memory backend
// over the real user-state store. React, native, Supabase and the cloud pull are
// labelled fakes. Every account is fake; nothing touches a network or device.

// Injected by tests/run-tests.cjs at runtime.
declare const test: (name: string, fn: () => unknown) => void;

const mobileRoot = path.resolve(__dirname, '..');
const appRootSource = fs.readFileSync(path.join(mobileRoot, 'src/app/AppRoot.tsx'), 'utf8');
const appRootAst = ts.createSourceFile('AppRoot.tsx', appRootSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function appRootCallback(name: string, scope: Record<string, unknown>): any {
  const matches: ts.ArrowFunction[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.name.getText(appRootAst) === name
      && node.initializer && ts.isCallExpression(node.initializer)
      && node.initializer.expression.getText(appRootAst) === 'useCallback') {
      const callback = node.initializer.arguments[0];
      if (ts.isArrowFunction(callback)) matches.push(callback);
    }
    ts.forEachChild(node, visit);
  };
  visit(appRootAst);
  assert.strictEqual(matches.length, 1, `expected one useCallback arrow for ${name}`);
  const code = ts.transpileModule(`return (${matches[0].getText(appRootAst)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

function appRootAuthListener(scope: Record<string, unknown>): any {
  const matches: ts.ArrowFunction[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(appRootAst) === 'supabase.auth.onAuthStateChange') {
      const callback = node.arguments[0];
      if (ts.isArrowFunction(callback)) matches.push(callback);
    }
    ts.forEachChild(node, visit);
  };
  visit(appRootAst);
  assert.strictEqual(matches.length, 1, 'expected one auth listener');
  const code = ts.transpileModule(`return (${matches[0].getText(appRootAst)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

const USER_A = 'user-a';
const USER_B = 'user-b';
const USER_P = 'user-p';
const EMAIL_A = 'fake-a@example.invalid';
const previousState = {
  sessions: [{ id: 'p-session', startTime: 1, endTime: 2 }],
  shutdownNotes: [],
  onboardingComplete: true,
};
const accountState = {
  sessions: [{ id: 'a-session', startTime: 3, endTime: 4 }],
  shutdownNotes: [],
  onboardingComplete: true,
};
const repP = {
  version: 1,
  ownerId: USER_P,
  screen: 'timer',
  sessionConfig: { id: 'rep-p' },
  repState: 'paused',
  accumulatedMs: 42_000,
  runStartMs: null,
  pauses: [],
  pauseStart: null,
  parkedThoughts: [],
  targetMinutes: 10,
  liveActivityId: null,
  idleNudgeId: null,
  leaveMirrorShown: false,
  leaveStart: null,
  selectedCategory: null,
  savedAt: 1,
};

interface Options {
  previousOwner?: string | null;
  sameOwner?: boolean;
  withRep?: boolean;
  failSave?: boolean;
  failRepWriteOnce?: boolean;
  failRepReadOnce?: boolean;
  duringCleanup?: (h: any) => void;
  repeatCleanupHook?: boolean;
  duringRepWrite?: (h: any) => void;
  duringIncomingPrimaryWrite?: (h: any) => void;
  duringFinalOwnerCheck?: (h: any) => void;
  duringFallbackOwnerCheck?: (h: any) => void;
}

function ref<T>(current: T): { current: T } {
  return { current };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await new Promise(resolve => setImmediate(resolve));
};

function createHarness(options: Options = {}): any {
  const events: string[] = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const storage = new Map<string, string>();
  const storageWrites: Array<{ key: string; value: string }> = [];
  const rep = { bytes: options.withRep === false ? null : (JSON.stringify(repP) as string | null) };
  const live = { owner: USER_A as string | null };
  const memory = { verified: false, email: null as string | null };
  const previousOwner = options.previousOwner === undefined ? USER_P : options.previousOwner;
  let failSaveWrite = options.failSave === true;
  let failNextArchiveWrite = false;
  let failRepWrites = options.failRepWriteOnce ? 1 : 0;
  let failRepReads = options.failRepReadOnce ? 1 : 0;
  let cleanupHookPending = options.duringCleanup !== undefined;
  let repWriteHookPending = options.duringRepWrite !== undefined;
  let incomingPrimaryHookPending = options.duringIncomingPrimaryWrite !== undefined;
  let finalOwnerCheckPending = options.duringFinalOwnerCheck !== undefined;
  let fallbackOwnerCheckPending = options.duringFallbackOwnerCheck !== undefined;
  let incomingPrimaryWrites = 0;

  storage.set(USER_STATE_KEY, JSON.stringify({ version: 2, state: previousState, ownerId: previousOwner }));
  const backend = {
    getItem: async (key: string) => storage.get(key) ?? null,
    getAllKeys: async () => [...storage.keys()],
    setItem: async (key: string, value: string) => {
      if (key === USER_STATE_KEY && failSaveWrite) throw new Error('account cache write failed');
      if (key.startsWith('tempo_user_state_archive') && failNextArchiveWrite) {
        failNextArchiveWrite = false;
        throw new Error('owner snapshot archive failed');
      }
      storage.set(key, value);
      storageWrites.push({ key, value });
      if (key === USER_STATE_KEY && JSON.parse(value).ownerId === USER_A) {
        incomingPrimaryWrites += 1;
        if (incomingPrimaryHookPending) {
          incomingPrimaryHookPending = false;
          options.duringIncomingPrimaryWrite?.(h);
        }
      }
    },
    removeItem: async (key: string) => { storage.delete(key); },
  };
  const store = createUserStateStore(backend);
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();

  const refs = {
    ownerIdRef: ref<string | null>(previousOwner),
    // The SIGNED_IN listener has already observed A before handleSignedIn runs.
    authenticatedOwnerIdRef: ref<string | null>(USER_A),
    authIdentityResolvedRef: ref(true),
    revenueCatAccountGenerationRef: ref(0),
    activeRepGenerationRef: ref(0),
    activeRepBoundaryInProgressRef: ref(false),
    activeRepBoundaryPreflightRef: ref(false),
    activeRepOwnerRef: ref<string | undefined>(options.withRep === false ? undefined : USER_P),
    activeRepCleanupContextRef: ref({ timerResumeState: undefined as unknown, staleRecovery: null as unknown }),
    screenRef: ref('profile'),
    latestActiveRepWriteRef: ref<unknown>(null),
    activeRepWriteSequenceRef: ref(0),
    activeRepWriteNoticeShownRef: ref(false),
    processPendingAuthCallbacksRef: ref<() => void>(() => {}),
    authFlowGenerationRef: ref(0),
    signInTokenRef: ref(0),
    pendingPlanSavesRef: ref(new Set<Promise<void>>()),
    incomingPrimaryWriteRef: ref<{ token: number } | null>(null),
    persistenceBarrierRef: ref(barrier),
    userStateRef: ref<any>(previousState),
    cloudSyncAuthorizationRef: ref(createCloudSyncAuthorization()),
    pendingSessionFromTomorrowsTaskRef: ref(false),
  };

  const h: any = { events, timers, storage, storageWrites, rep, live, memory, refs };
  h.failNextArchiveWrite = () => { failNextArchiveWrite = true; };
  h.cloudAuthorization = refs.cloudSyncAuthorizationRef.current;

  // Fakes for React setters and native or network surfaces that the callbacks call.
  const noop = () => {};
  const asyncNoop = async () => {};
  const recordSetter = (label: string) => (value: unknown) => { events.push(`${label}:${String(value)}`); };
  const isPermanentAuthUser = (user: any) => user != null && Boolean(user.id) && user.is_anonymous !== true;
  const emailIfPermanent = (user: any) => (isPermanentAuthUser(user) ? user.email ?? null : null);

  const getSyncUserId = async () => {
    // The final auth check yields after the last owner archive, so an edit can
    // arrive there even if the preceding active-rep clear was re-archived.
    if (finalOwnerCheckPending && rep.bytes === null && incomingPrimaryWrites >= 2) {
      finalOwnerCheckPending = false;
      options.duringFinalOwnerCheck?.(h);
    }
    if (fallbackOwnerCheckPending && rep.bytes !== null && incomingPrimaryWrites >= 1) {
      fallbackOwnerCheckPending = false;
      options.duringFallbackOwnerCheck?.(h);
    }
    return live.owner;
  };
  const saveActiveRepToStorage = async (data: unknown) => {
    if (failRepWrites > 0) {
      failRepWrites -= 1;
      throw new Error('active rep write failed');
    }
    rep.bytes = data === null ? null : JSON.stringify(data);
    if (repWriteHookPending) {
      repWriteHookPending = false;
      options.duringRepWrite?.(h);
    }
  };
  const saveActiveRepIfCurrent = async (data: unknown, isCurrentOwner: () => boolean | Promise<boolean>) => {
    if (!await isCurrentOwner()) return false;
    await saveActiveRepToStorage(data);
    return true;
  };
  const loadActiveRep = async () => {
    if (cleanupHookPending) {
      cleanupHookPending = options.repeatCleanupHook === true;
      options.duringCleanup?.(h);
    }
    if (failRepReads > 0) {
      failRepReads -= 1;
      throw new Error('active rep read failed');
    }
    return rep.bytes === null ? null : JSON.parse(rep.bytes);
  };

  const observeScope = {
    refreshRevenueCatEntitlement: asyncNoop,
    setRevenueCatEntitlement: noop,
    setRevenueCatPlanDetails: noop,
    setActiveRepGenerationVersion: noop,
    authenticatedOwnerIdRef: refs.authenticatedOwnerIdRef,
    authIdentityResolvedRef: refs.authIdentityResolvedRef,
    revenueCatAccountGenerationRef: refs.revenueCatAccountGenerationRef,
    activeRepGenerationRef: refs.activeRepGenerationRef,
  };
  const observeAuthenticatedOwner = appRootCallback('observeAuthenticatedOwner', observeScope);
  const setActiveRepBoundaryInProgress = appRootCallback('setActiveRepBoundaryInProgress', {
    activeRepBoundaryInProgressRef: refs.activeRepBoundaryInProgressRef,
    activeRepGenerationRef: refs.activeRepGenerationRef,
    setActiveRepGenerationVersion: noop,
    processPendingAuthCallbacksRef: refs.processPendingAuthCallbacksRef,
  });
  const isAccountBoundaryInProgress = appRootCallback('isAccountBoundaryInProgress', {
    activeRepBoundaryInProgressRef: refs.activeRepBoundaryInProgressRef,
    activeRepBoundaryPreflightRef: refs.activeRepBoundaryPreflightRef,
  });
  h.captureRatingGuard = () => appRootCallback('captureActiveRepOperationGuard', {
    ownerIdRef: refs.ownerIdRef,
    activeRepOwnerRef: refs.activeRepOwnerRef,
    authenticatedOwnerIdRef: refs.authenticatedOwnerIdRef,
    activeRepGenerationRef: refs.activeRepGenerationRef,
    isAccountBoundaryInProgress,
    isActiveRepOperationCurrent,
  })();
  h.isAccountBoundaryInProgress = isAccountBoundaryInProgress;
  h.saveState = (state: any, owner: string) => store.save(state, owner);
  h.archiveState = (state: any, owner: string | null) => store.archiveSnapshot(state, owner);
  h.listArchives = (owner: string) => store.listOwnedArchives(owner, () => true);
  const resetActiveRepWriteRetry = noop;
  const writeActiveRep = appRootCallback('writeActiveRep', {
    latestActiveRepWriteRef: refs.latestActiveRepWriteRef,
    activeRepWriteSequenceRef: refs.activeRepWriteSequenceRef,
    saveActiveRepToStorage,
    activeRepWriteNoticeShownRef: refs.activeRepWriteNoticeShownRef,
    resetActiveRepWriteRetry,
  });
  const writeActiveRepForCurrentOwner = appRootCallback('writeActiveRepForCurrentOwner', {
    activeRepWriteSequenceRef: refs.activeRepWriteSequenceRef,
    saveActiveRepIfCurrent,
    getSyncUserId,
    observeAuthenticatedOwner,
    isActiveRepOwnerCurrentForStorageWrite,
    ownerIdRef: refs.ownerIdRef,
    latestActiveRepWriteRef: refs.latestActiveRepWriteRef,
    activeRepWriteNoticeShownRef: refs.activeRepWriteNoticeShownRef,
    resetActiveRepWriteRetry,
  });
  const clearActiveRepForAccountBoundary = appRootCallback('clearActiveRepForAccountBoundary', {
    observeAuthenticatedOwner,
    setActiveRepBoundaryInProgress,
    showActiveRepWriteFailure: noop,
    writeActiveRep,
    writeActiveRepForCurrentOwner,
    loadActiveRep,
    getSyncUserId,
    activeRepBoundaryInProgressRef: refs.activeRepBoundaryInProgressRef,
    activeRepBoundaryPreflightRef: refs.activeRepBoundaryPreflightRef,
    activeRepCleanupContextRef: refs.activeRepCleanupContextRef,
    activeRepOwnerRef: refs.activeRepOwnerRef,
    activeRepGenerationRef: refs.activeRepGenerationRef,
    setActiveRepGenerationVersion: noop,
    latestActiveRepWriteRef: refs.latestActiveRepWriteRef,
    screenRef: refs.screenRef,
    authenticatedOwnerIdRef: refs.authenticatedOwnerIdRef,
    ownerIdRef: refs.ownerIdRef,
    userStateRef: refs.userStateRef,
    deactivateLiveActivityPushForAccountChange: async () => null,
    restoreLiveActivityPushAfterFailedAccountChange: asyncNoop,
    consumePendingLiveActivityAction: () => null,
    endRepLiveActivity: asyncNoop,
    endOrphanedLiveActivities: noop,
    cancelIdleWrapUpNudge: noop,
    sweepPendingIdleNudgeCancels: asyncNoop,
    setActiveSession: noop,
    setTimerResumeState: noop,
    setStaleRecovery: noop,
    pendingSessionFromTomorrowsTaskRef: refs.pendingSessionFromTomorrowsTaskRef,
    setPendingSession: noop,
    setPlanDraft: noop,
    setPlanRepDraft: noop,
    setScreen: recordSetter('screen'),
    processPendingAuthCallbacksRef: refs.processPendingAuthCallbacksRef,
    isAccountBoundarySessionCurrent,
    isActiveRepOwnedByCurrentUser,
    isActiveRepOwnerKnownAndMatches,
    shouldPreserveInMemoryActiveRepForAccountBoundary,
    clearActiveRepSnapshotForCurrentOwner, archiveActiveRepOwnedByOther: async () => {},
    restoreActiveRepSnapshotForCurrentOwner,
    UnconfirmedAccountDeletionError,
  });
  h.commitCloudOwnerChange = appRootCallback('commitCloudOwnerChange', {
    clearActiveRepForAccountBoundary,
    cancelTrialReminderAfterAccountChange: noop,
    persistenceBarrierRef: refs.persistenceBarrierRef,
    pendingPlanSavesRef: refs.pendingPlanSavesRef,
    awaitPendingPlanSaves,
    ownerIdRef: refs.ownerIdRef,
    userStateRef: refs.userStateRef,
    archiveUserStateSnapshot: (state: unknown, owner: string | null) => store.archiveSnapshot(state as any, owner),
    saveUserState: (state: unknown, owner: string) => store.save(state as any, owner),
    persistAdoptionUntilStable: appRootModuleFunction('persistAdoptionUntilStable', {
      ADOPTION_ATTEMPTS: 5,
      archiveUserStateSnapshot: (state: unknown, owner: string | null) => store.archiveSnapshot(state as any, owner),
      saveUserState: (state: unknown, owner: string) => store.save(state as any, owner),
    }),
  });

  h.switchLiveSession = (owner: string | null) => {
    live.owner = owner;
    events.push(`listener:${owner ?? 'signed-out'}`);
    observeAuthenticatedOwner(owner);
    refs.cloudSyncAuthorizationRef.current.invalidate();
    memory.verified = false;
    memory.email = null;
  };
  const authListener = appRootAuthListener({
    authSessionVersionRef: ref(0),
    previousAuthOwnerIdRef: ref<string | null>(previousOwner),
    isPermanentAuthUser,
    shouldResetAnalyticsIdentity: () => false,
    isAccountBoundaryInProgress,
    resetAnalyticsIdentity: noop,
    observeAuthenticatedOwner,
    ownerIdRef: refs.ownerIdRef,
    invalidateCloudAuthorization: () => refs.cloudSyncAuthorizationRef.current.invalidate(),
    setCloudSyncStatus: (status: { kind: string }) => events.push(`listener-status:${status.kind}`),
    setAccountEmail: (email: string | null) => { memory.email = email; },
    setAccountVerified: (verified: boolean) => { memory.verified = verified; },
  });
  h.emitSignedIn = (owner: string) => {
    live.owner = owner;
    authListener('SIGNED_IN', { user: { id: owner, is_anonymous: false } });
  };

  const handleSignedIn = appRootCallback('handleSignedIn', {
    authFlowGenerationRef: refs.authFlowGenerationRef,
    isAccountBoundaryInProgress,
    signInTokenRef: refs.signInTokenRef,
    pendingPlanSavesRef: refs.pendingPlanSavesRef,
    awaitPendingPlanSaves,
    incomingPrimaryWriteRef: refs.incomingPrimaryWriteRef,
    getSyncUserId,
    console: { warn: (...args: unknown[]) => events.push(`warn:${args.map(a => (a instanceof Error ? a.message : String(a))).join(' ')}`) },
    setCloudSyncStatus: (status: { kind: string }) => events.push(`status:${status.kind}`),
    fetchAccountReconciliation: async () => ({
      verified: true,
      remote: accountState,
      userId: USER_A,
      sameOwner: options.sameOwner === true,
    }),
    ownerIdRef: refs.ownerIdRef,
    authenticatedOwnerIdRef: refs.authenticatedOwnerIdRef,
    rollbackIncompleteSignIn: async (token: number, expected: string, saveFailed: boolean) => {
      // Mirrors production: a rollback only signs out the exact session it
      // verified, and never after a newer sign-in has superseded it.
      if (refs.signInTokenRef.current !== token) return false;
      const liveOwner = h.live ? h.live.owner : refs.authenticatedOwnerIdRef.current;
      if (liveOwner !== expected) return false;
      events.push(`rollback:${saveFailed ? 'save' : 'verify'}`);
      return true;
    },
    cloudSyncAuthorizationRef: refs.cloudSyncAuthorizationRef,
    invalidateCloudAuthorization: () => {
      refs.cloudSyncAuthorizationRef.current.invalidate();
      events.push('invalidate');
    },
    supabase: { auth: { getUser: async () => ({ data: { user: { id: USER_A, email: EMAIL_A, is_anonymous: false } }, error: null }) } },
    isPermanentAuthUser,
    emailIfPermanent,
    persistenceBarrierRef: refs.persistenceBarrierRef,
    setUnreadableUserStateError: noop,
    UnreadableUserStateError,
    hydrateUserStateForApp,
    loadUserState: () => store.load(),
    toAppState: appRootModuleFunction('toAppState', {
      normalizeCategoryRecords: (categories: unknown) => categories,
      createDefaultCategories: () => [],
      EMPTY_STATE: { sessions: [], shutdownNotes: [], onboardingComplete: false },
    }),
    persistAdoptionUntilStable: appRootModuleFunction('persistAdoptionUntilStable', {
      ADOPTION_ATTEMPTS: 5,
      saveUserState: (state: unknown, ownerId: string) => store.save(state as any, ownerId),
      archiveUserStateSnapshot: (state: unknown, owner: string | null) => store.archiveSnapshot(state as any, owner),
    }),
    setUserStateRaw: (state: unknown) => {
      refs.userStateRef.current = state;
      events.push('state:reloaded');
    },
    userStateRef: refs.userStateRef,
    mergeState: mergeSignInState,
    saveUserState: (state: unknown, ownerId: string) => store.save(state as any, ownerId),
    archiveUserStateSnapshot: (state: unknown, owner: string | null) => store.archiveSnapshot(state as any, owner),
    setUserStateFromRemote: (state: unknown) => {
      refs.userStateRef.current = state;
      events.push('state:adopted');
    },
    setAccountEmail: (email: string | null) => { memory.email = email; },
    setAccountVerified: (verified: boolean) => {
      memory.verified = verified;
      events.push(`verified:${verified}`);
    },
    refreshAnalyticsIdentity: async (userId: string) => { events.push(`analytics:${userId}`); },
    adoptAchievementUnlockTrackingForNewOwner: () => { events.push('achievements:adopt'); },
    reconcileNotificationsAfterAccountReplace: () => { events.push('notifications:replace'); },
    cancelTrialReminderAfterAccountChange: (userId: string, sameOwner: boolean) => {
      events.push(`trial:cancel:${userId}:${sameOwner}`);
    },
    pushState: async (_state: unknown, userId: string) => { events.push(`push:${userId}`); },
    navigate: (to: string) => { events.push(`navigate:${to}`); },
    schedulePersistenceRetry: () => { events.push('retry:scheduled'); },
    clearActiveRepForAccountBoundary,
    setTimeout: (fn: () => void, ms: number) => {
      timers.push({ fn, ms });
      return timers.length;
    },
  });

  h.handleSignedIn = handleSignedIn;
  h.clearActiveRepForAccountBoundary = clearActiveRepForAccountBoundary;
  h.disk = () => JSON.parse(storage.get(USER_STATE_KEY) ?? 'null');
  h.memory = memory;
  return h;
}

async function signIn(options: Options = {}): Promise<{ result: boolean; h: any }> {
  const h = createHarness(options);
  const result = await h.handleSignedIn({ expectedUserId: USER_A });
  await flush();
  return { result, h };
}

async function runTimer(h: any, index: number): Promise<void> {
  h.timers[index].fn();
  await flush();
}

function assertAdopted(result: boolean, h: any, label: string, expectedSessions: unknown): void {
  assert.strictEqual(result, true, `${label}: sign-in must adopt the saved account`);
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), true, `${label}: account A must be verified`);
  assert.strictEqual(h.memory.verified, true, `${label}: account A must be shown as verified`);
  assert.ok(h.events.includes('navigate:profile'), `${label}: must navigate into the adopted account`);
  assert.strictEqual(h.disk().ownerId, USER_A, `${label}: durable cache must belong to A`);
  assert.deepStrictEqual(h.disk().state.sessions, expectedSessions, `${label}: durable sessions`);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_A, `${label}: in-memory owner must be A`);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, expectedSessions, `${label}: memory sessions`);
}

function assertRefused(result: boolean, h: any, label: string, expectedState = accountState, expectedOwner = USER_A): void {
  assert.strictEqual(result, false, `${label}: sign-in must not report success; events=${JSON.stringify(h.events)}`);
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), false, `${label}: account A must not be verified`);
  assert.strictEqual(h.memory.verified, false, `${label}: account A must not be shown as verified`);
  assert.ok(!h.events.includes('navigate:profile'), `${label}: must not navigate into account A`);
  assert.ok(!h.events.includes('status:synced'), `${label}: must not report synced`);
  assert.ok(!h.events.some((event: string) => event.startsWith('rollback')), `${label}: must not sign out the live session`);
  assert.strictEqual(h.timers.length, 0, `${label}: must not schedule a cleanup retry for account A`);
  assert.strictEqual(h.disk().ownerId, expectedOwner, `${label}: durable owner must be preserved`);
  assert.deepStrictEqual(h.disk().state.sessions, expectedState.sessions, `${label}: durable sessions must survive`);
  assert.strictEqual(h.refs.ownerIdRef.current, h.disk().ownerId, `${label}: memory owner must follow durable storage`);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, h.disk().state.sessions, `${label}: memory must match durable state`);
}

// A different-owner adoption that cannot prove the prior active-rep cleanup is
// refused and signed back out; the prior owner's cache and rep remain
// authoritative.
function assertRefusedAfterCleanup(result: boolean, h: any, label: string): void {
  assert.strictEqual(result, false, `${label}: sign-in must not adopt; events=${JSON.stringify(h.events)}`);
  assert.ok(h.events.includes('rollback:save'), `${label}: the incoming session must be rolled back`);
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), false, `${label}: account A must not be verified`);
  assert.strictEqual(h.memory.verified, false, `${label}: account A must not be shown as verified`);
  assert.ok(!h.events.includes('navigate:profile'), `${label}: must not navigate into account A`);
  assert.ok(!h.events.includes('status:synced'), `${label}: must not report synced`);
  assert.strictEqual(h.timers.length, 0, `${label}: must not schedule a cleanup retry for account A`);
  assert.strictEqual(h.disk().ownerId, USER_P, `${label}: the prior owner stays durable`);
  assert.deepStrictEqual(h.disk().state.sessions, previousState.sessions, `${label}: the prior cache is restored`);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P, `${label}: the in-memory owner stays the prior owner`);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, previousState.sessions, `${label}: memory is restored`);
}

test('same-owner reconciliation of a matching unfinished rep does not create an account boundary', async () => {
  const h = createHarness({ sameOwner: true, previousOwner: USER_A });
  const ownedRep = { ...repP, ownerId: USER_A };
  h.rep.bytes = JSON.stringify(ownedRep);
  h.refs.activeRepOwnerRef.current = USER_A;
  h.refs.screenRef.current = 'rate';
  const result = await h.handleSignedIn({ expectedUserId: USER_A, navigateOnSuccess: false });
  await flush();
  assert.strictEqual(result, true);
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), true);
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.deepStrictEqual(h.disk().state.sessions, [...previousState.sessions, ...accountState.sessions]);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, h.disk().state.sessions);
  assert.strictEqual(h.rep.bytes, JSON.stringify(ownedRep), 'same-owner cleanup must retain the unfinished rep');
  assert.strictEqual(h.refs.activeRepGenerationRef.current, 0, 'matching owner must not invalidate the rep operation');
  assert.strictEqual(h.refs.activeRepBoundaryInProgressRef.current, false);
  assert.strictEqual(h.timers.length, 0);
  assert.ok(!h.events.some((event: string) => event.startsWith('screen:') || event.startsWith('navigate:')));
});

test('same-owner sign-in queued behind a held rep save preserves the rep and a concurrent tag', async () => {
  const h = createHarness({ sameOwner: true, previousOwner: USER_A });
  h.rep.bytes = JSON.stringify({ ...repP, ownerId: USER_A, sessionConfig: { id: 'rep-1' } });
  h.refs.activeRepOwnerRef.current = USER_A;
  h.refs.screenRef.current = 'rate';
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_A,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => {
      entered();
      await held;
      await h.saveState(state, owner);
    },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await started;
  const signingIn = h.handleSignedIn({ expectedUserId: USER_A, navigateOnSuccess: false });
  let signInSettled = false;
  void signingIn.then(() => { signInSettled = true; });
  await flush();
  assert.ok(h.events.includes('status:syncing'));
  assert.strictEqual(signInSettled, false, 'sign-in must wait while the rep save is held');
  assert.strictEqual(h.refs.activeRepGenerationRef.current, 0);
  const setUserStateAndRef = appRootCallback('setUserStateAndRef', {
    userStateRef: h.refs.userStateRef,
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  });
  const setUserState = appRootCallback('setUserState', {
    userStateRef: h.refs.userStateRef,
    setUserStateAndRef,
    prepareUserState: (_previous: unknown, next: unknown) => next,
  });
  let tagExpression: ts.Expression | undefined;
  const findTag = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && node.name.getText(appRootAst) === 'onAddCustomTag'
      && node.initializer && ts.isJsxExpression(node.initializer)) tagExpression = node.initializer.expression;
    ts.forEachChild(node, findTag);
  };
  findTag(appRootAst);
  assert.ok(tagExpression);
  const tagCode = ts.transpileModule(`return (${tagExpression.getText(appRootAst)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  Function('setUserState', tagCode)(setUserState)('Novel tag');
  assert.deepStrictEqual(h.refs.userStateRef.current.preferences.customReflectionTags, ['Novel tag']);
  release();
  await saving;
  assert.strictEqual(await signingIn, true);
  await flush();
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.ok(h.disk().state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.ok(h.refs.userStateRef.current.sessions.some((session: any) => session.id === 'rep-1'));
  assert.deepStrictEqual(h.disk().state.preferences.customReflectionTags, ['Novel tag']);
  assert.deepStrictEqual(h.refs.userStateRef.current.preferences.customReflectionTags, ['Novel tag']);
  assert.strictEqual(h.refs.activeRepGenerationRef.current, 0);
  assert.strictEqual(h.refs.activeRepBoundaryInProgressRef.current, false);
  assert.strictEqual(save.calls.sessionCleared, 1);
  assert.strictEqual(save.calls.navigations, 1);
});

test('confirmed rep save remains in current owner memory when its screen generation changes mid-write', async () => {
  const h = createHarness({ sameOwner: true, previousOwner: USER_A, withRep: false });
  h.refs.screenRef.current = 'rate';
  h.refs.activeRepOwnerRef.current = USER_A;
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const first = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_A,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    ratingOperationGuard: h.captureRatingGuard(),
    saveUserState: async (state: unknown, owner: string) => {
      await h.saveState(state, owner);
      entered();
      await held;
    },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const firstSaving = first.save();
  await started;
  h.refs.activeRepGenerationRef.current += 1;
  h.refs.userStateRef.current = {
    ...h.refs.userStateRef.current,
    preferences: { customReflectionTags: ['concurrent-tag'] },
    sessionTombstones: [{ id: 'deleted-rep', deletedAt: 1_000 }],
  };
  release();
  assert.strictEqual(await firstSaving, 'saved-stopped', 'stale completion must not clear or navigate');
  assert.strictEqual(first.calls.sessionCleared, 0);
  assert.strictEqual(first.calls.navigations, 0);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions.map((session: { id: string }) => session.id), ['p-session', 'rep-1']);
  assert.deepStrictEqual(h.refs.userStateRef.current.preferences.customReflectionTags, ['concurrent-tag']);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessionTombstones, [{ id: 'deleted-rep', deletedAt: 1_000 }]);

  const second = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_A,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    ratingOperationGuard: h.captureRatingGuard(),
    activeSession: {
      id: 'rep-2', mode: 'Focus', durationSeconds: 600,
      startTime: 701_000, endTime: 1_301_000,
      pauses: [], isManual: false, isEmergencyUrge: false, updatedAt: 701_000,
    },
    saveUserState: h.saveState,
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  await second.save();
  assert.deepStrictEqual(h.disk().state.sessions.map((session: { id: string }) => session.id), ['p-session', 'rep-1', 'rep-2']);
  assert.deepStrictEqual(h.disk().state.preferences.customReflectionTags, ['concurrent-tag']);
  assert.deepStrictEqual(h.disk().state.sessionTombstones, [{ id: 'deleted-rep', deletedAt: 1_000 }]);
  assert.strictEqual(second.calls.sessionCleared, 1);
  assert.strictEqual(second.calls.navigations, 1);
});

test('foreground account change preserves the prior owner rep saved while cleanup runs', async () => {
  const h = createHarness({ previousOwner: USER_P });
  h.switchLiveSession(USER_P);
  h.rep.bytes = JSON.stringify({ ...repP, sessionConfig: { id: 'rep-1' } });
  h.refs.screenRef.current = 'rate';
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_P, ownerIdRef: h.refs.ownerIdRef, userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef, ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => { entered(); await held; await h.saveState(state, owner); },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await started;
  h.emitSignedIn(USER_A);
  const changing = h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState);
  await flush();
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  release();
  await saving;
  await changing;
  const priorOwnerRepRetained = [...h.storage.entries()].some(([key, value]: [string, string]) => {
    if (key === USER_STATE_KEY) return false;
    try {
      const copy = JSON.parse(value);
      return copy.ownerId === USER_P && copy.state?.sessions?.some((session: { id: string }) => session.id === 'rep-1');
    } catch { return false; }
  });
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.ok(!h.disk().state.sessions.some((session: { id: string }) => session.id === 'rep-1'));
  const priorSnapshotRetained = h.rep.bytes === JSON.stringify({ ...repP, sessionConfig: { id: 'rep-1' } });
  assert.ok(priorOwnerRepRetained || priorSnapshotRetained, 'the old owner rep bytes must remain on fake storage');
  assert.strictEqual(save.calls.navigations, 0);
});

test('foreground cleanup keeps the superseded prior-owner rep as a verified copy', async () => {
  const h = createHarness({ previousOwner: USER_P });
  h.switchLiveSession(USER_P);
  h.rep.bytes = JSON.stringify({ ...repP, sessionConfig: { id: 'rep-1' } });
  h.refs.screenRef.current = 'rate';
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_P,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => { entered(); await held; await h.saveState(state, owner); },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await started;
  h.emitSignedIn(USER_A);
  const changing = h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState);
  await flush();
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  release();
  assert.strictEqual(await saving, 'saved-stopped');
  await changing;
  assert.strictEqual(h.rep.bytes, null, 'real boundary cleanup clears the fake active rep');
  const writes = h.storageWrites.filter((write: { key: string }) => write.key === USER_STATE_KEY)
    .map((write: { value: string }) => JSON.parse(write.value));
  assert.strictEqual(writes[0].ownerId, USER_P);
  assert.ok(writes[0].state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.ok(!h.disk().state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.ok([...h.storage.entries()].some(([key, value]: [string, string]) => key !== USER_STATE_KEY && JSON.parse(value).ownerId === USER_P && JSON.parse(value).state.sessions.some((s: { id: string }) => s.id === 'rep-1')), 'the superseded owner rep is kept as a verified copy');
  assert.strictEqual(save.calls.navigations, 0);
});

function appRootPersistenceEffect(scope: Record<string, unknown>): () => void {
  const matches: ts.ArrowFunction[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(appRootAst) === 'useEffect'
      && node.arguments[0] && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(appRootAst).includes('persistUserState(ownerIdRef.current)')) {
      matches.push(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  };
  visit(appRootAst);
  assert.strictEqual(matches.length, 1);
  const code = ts.transpileModule(`return (${matches[0].getText(appRootAst)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

test('AppRoot persistence effect passes the current owner only after loading', async () => {
  const calls: Array<string | null> = [];
  const invoke = (loading: boolean, owner: string | null) => appRootPersistenceEffect({
    loading, ownerIdRef: ref(owner), persistUserState: async (id: string | null) => { calls.push(id); },
    schedulePersistenceRetry: () => {},
  })();
  invoke(true, USER_P);
  assert.deepStrictEqual(calls, []);
  invoke(false, USER_A);
  assert.deepStrictEqual(calls, [USER_A]);
});

test('foreground hook keeps the superseded prior-owner rep as a verified copy', async () => {
  const h = createHarness({ previousOwner: USER_P });
  h.switchLiveSession(USER_P);
  h.rep.bytes = JSON.stringify({ ...repP, sessionConfig: { id: 'rep-1' } });
  h.refs.screenRef.current = 'rate';
  let foreground: ((status: string) => void) | undefined;
  const effects: Array<() => unknown> = [];
  const hookReact = { useRef: (value: unknown) => ({ current: value }), useCallback: (fn: unknown) => fn, useEffect: (fn: () => unknown) => effects.push(fn) };
  const hookFile = path.join(mobileRoot, 'src/supabase/useCloudSync.ts');
  const hookCode = ts.transpileModule(fs.readFileSync(hookFile, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const hookModule = { exports: {} as any };
  const mockRequire = (name: string): unknown => {
    if (name === 'react') return hookReact;
    if (name === 'react-native') return { AppState: { addEventListener: (_: string, fn: (status: string) => void) => { foreground = fn; return { remove() {} }; } } };
    if (name === './client') return { isSupabaseConfigured: true };
    if (name === './cloudSyncAuthorization') return require('../src/supabase/cloudSyncAuthorization');
    if (name === './merge') return { mergeState: (state: unknown) => state };
    if (name === './sync') return {
      fetchAccountReconciliation: async () => ({ verified: true, userId: USER_P, sameOwner: true, remote: previousState }),
      reconcileForegroundState: async () => ({ verified: true, userId: USER_A, sameOwner: false, remote: accountState }),
      getSyncUserId: async () => h.live.owner,
      resolveForegroundState: (_state: unknown, result: { remote: unknown }) => result.remote,
      pushState: async () => {},
    };
    throw new Error(`Unexpected hook import ${name}`);
  };
  vm.runInNewContext(hookCode, { exports: hookModule.exports, module: hookModule, require: mockRequire, console, setTimeout, clearTimeout }, { filename: hookFile });
  hookModule.exports.useCloudSync(h.refs.userStateRef.current, (update: any) => {
    h.refs.userStateRef.current = typeof update === 'function' ? update(h.refs.userStateRef.current) : update;
  }, false, h.refs.ownerIdRef, h.cloudAuthorization, undefined, undefined, undefined, h.commitCloudOwnerChange);
  effects.forEach(effect => effect());
  await flush();
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_P), true);
  assert.ok(foreground);
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_P, ownerIdRef: h.refs.ownerIdRef, userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef, ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => { entered(); await held; await h.saveState(state, owner); },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await started;
  h.emitSignedIn(USER_A);
  foreground?.('active');
  await flush();
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P, 'foreground reconciliation must wait for the held old-owner write');
  assert.notStrictEqual(h.rep.bytes, null, 'active rep cleanup must not run before the queued write');
  release();
  assert.strictEqual(await saving, 'saved-stopped');
  await flush();
  assert.strictEqual(h.refs.ownerIdRef.current, USER_A, 'foreground adoption follows the held save');
  assert.strictEqual(h.rep.bytes, null, 'cleanup follows the held save');
  const writes = h.storageWrites.filter((write: { key: string }) => write.key === USER_STATE_KEY)
    .map((write: { value: string }) => JSON.parse(write.value));
  assert.strictEqual(writes[0].ownerId, USER_P);
  assert.ok(writes[0].state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.ok(!h.disk().state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.ok([...h.storage.entries()].some(([key, value]: [string, string]) => key !== USER_STATE_KEY && JSON.parse(value).ownerId === USER_P && JSON.parse(value).state.sessions.some((s: { id: string }) => s.id === 'rep-1')), 'the superseded owner rep is kept as a verified copy');
});

test('sign-in keeps the superseded prior-owner rep as a verified copy after a held write', async () => {
  const h = createHarness({ previousOwner: USER_P });
  h.switchLiveSession(USER_P);
  h.rep.bytes = JSON.stringify({ ...repP, sessionConfig: { id: 'rep-1' } });
  h.refs.activeRepOwnerRef.current = USER_P;
  h.refs.screenRef.current = 'rate';
  let release!: () => void;
  let entered!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_P,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => {
      entered();
      await held;
      await h.saveState(state, owner);
    },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await started;
  h.emitSignedIn(USER_A);
  const signingIn = h.handleSignedIn({ expectedUserId: USER_A, navigateOnSuccess: false });
  await flush();
  assert.ok(h.events.includes('status:syncing'));
  release();
  assert.strictEqual(await saving, 'saved-stopped');
  assert.strictEqual(await signingIn, true);
  await flush();
  const priorOwnerWrites = h.storageWrites.filter((write: { key: string }) => write.key === USER_STATE_KEY)
    .map((write: { value: string }) => JSON.parse(write.value))
    .filter((entry: any) => entry.ownerId === USER_P && entry.state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.ok(priorOwnerWrites.length >= 1, 'the old owner rep reached the local primary before adoption');
  assert.ok([...h.storage.entries()].some(([key, value]: [string, string]) => key !== USER_STATE_KEY && JSON.parse(value).ownerId === USER_P && JSON.parse(value).state.sessions.some((s: { id: string }) => s.id === 'rep-1')), 'the superseded owner rep is kept as a verified copy');
  assert.strictEqual(h.rep.bytes, null, 'the fake active-rep snapshot was cleared during adoption');
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.ok(!h.disk().state.sessions.some((session: any) => session.id === 'rep-1'));
  assert.ok(!h.refs.userStateRef.current.sessions.some((session: any) => session.id === 'rep-1'));
  assert.strictEqual(save.calls.sessionCleared, 0);
  assert.strictEqual(save.calls.navigations, 0);
});



test('same-owner sign-in preserves a local preference edit arriving during cleanup', async () => {
  const { result, h } = await signIn({
    sameOwner: true,
    previousOwner: USER_A,
    withRep: false,
    duringCleanup: harness => {
      const latest = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...latest, preferences: { ...latest.preferences, soundEnabled: false } };
    },
  });
  assertAdopted(result, h, 'edit during cleanup', [...previousState.sessions, ...accountState.sessions]);
  assert.strictEqual(h.disk().state.preferences?.soundEnabled, false);
  assert.strictEqual(h.refs.userStateRef.current.preferences?.soundEnabled, false);
});

test('different-owner sign-in archives the newest prior-owner edits made during cleanup', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringCleanup: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, customReflectionTags: ['new-tag'], soundEnabled: false },
        sessionTombstones: [{ id: 'deleted-rep', deletedAt: 1_000 }],
      };
    },
  });
  assertAdopted(result, h, 'different-owner edit during cleanup', accountState.sessions);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.some(({ state }: any) => state.preferences?.customReflectionTags?.includes('new-tag') &&
    state.sessionTombstones?.some((tombstone: { id: string }) => tombstone.id === 'deleted-rep')), 'latest old-owner tags and tombstones must be verified and archived');
});

test('offline edits during cloud adoption survive restart and delayed stale persistence', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringCleanup: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, customReflectionTags: ['offline-tag'], soundEnabled: false },
        sessionTombstones: [{ id: 'offline-deletion', deletedAt: 2_000 }],
      };
    },
  });
  h.switchLiveSession(USER_P);
  h.emitSignedIn(USER_A);
  await h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState);

  assert.strictEqual(h.refs.ownerIdRef.current, USER_A);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, accountState.sessions);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.some(({ state }: any) => state.preferences?.customReflectionTags?.includes('offline-tag') &&
    state.preferences?.soundEnabled === false &&
    state.sessionTombstones?.some((item: { id: string }) => item.id === 'offline-deletion')));

  const persist = appRootCallback('persistUserState', {
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    saveUserState: h.saveState,
  });
  const beforeStaleWrite = h.storageWrites.length;
  assert.strictEqual(await persist(USER_P), true);
  assert.strictEqual(h.storageWrites.length, beforeStaleWrite, 'delayed old-owner save must be ignored');
  assert.strictEqual(await persist(USER_A), true);

  const restartedStore = createUserStateStore({
    getItem: async (key: string) => h.storage.get(key) ?? null,
    getAllKeys: async () => [...h.storage.keys()],
    setItem: async (key: string, value: string) => { h.storage.set(key, value); },
    removeItem: async (key: string) => { h.storage.delete(key); },
  });
  const restarted = await restartedStore.load();
  assert.strictEqual(restarted?.ownerId, USER_A);
  assert.deepStrictEqual(restarted?.state.sessions, accountState.sessions);
  const preservedAfterRestart = await restartedStore.listOwnedArchives(USER_P, () => true);
  assert.ok(preservedAfterRestart.some(({ state }: any) =>
    state.preferences?.customReflectionTags?.includes('offline-tag') &&
    state.sessionTombstones?.some((item: { id: string }) => item.id === 'offline-deletion')));
});

test('sign-in archives a previous-owner edit made while writing the incoming primary', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringIncomingPrimaryWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, customReflectionTags: ['during-incoming-write'] },
      };
    },
  });
  assertAdopted(result, h, 'late sign-in edit', accountState.sessions);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.some(({ state }: any) => state.preferences?.customReflectionTags?.includes('during-incoming-write')),
    'the previous owner must retain edits made during the incoming write');
});

test('sign-in archives a previous-owner edit made during active-rep snapshot cleanup', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, customReflectionTags: ['during-rep-cleanup'] },
      };
    },
  });
  assertAdopted(result, h, 'edit during rep cleanup', accountState.sessions);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.some(({ state }: any) => state.preferences?.customReflectionTags?.includes('during-rep-cleanup')),
    'the outgoing account must retain edits made while active-rep cleanup awaits a write');
});

test('sign-in archives an outgoing edit arriving during its final identity check', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...current, preferences: { ...current.preferences, customReflectionTags: ['during-clear'] } };
    },
    duringFinalOwnerCheck: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...current, preferences: { ...current.preferences, customReflectionTags: ['during-final-auth'] } };
    },
  });
  assertAdopted(result, h, 'late identity check edit', accountState.sessions);
  assert.ok((await h.listArchives(USER_P)).some(({ state }: any) =>
    state.preferences?.customReflectionTags?.includes('during-final-auth')),
  'a final identity lookup must not make an unarchived edit disappear on adoption');
});

test('a refused different-owner cleanup restores the prior primary including an edit made during cleanup', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    failRepReadOnce: true,
    duringCleanup: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...current, sessionTombstones: [{ id: 'refused-late-delete', deletedAt: 20_000 }] };
    },
  });
  assertRefusedAfterCleanup(result, h, 'refused late edit');
  assert.ok(h.disk().state.sessionTombstones?.some((item: any) => item.id === 'refused-late-delete'),
    'the prior primary must be restored with the edit made during cleanup');
});

test('superseded sign-in commit restores the outgoing active rep and rate screen', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      harness.refs.userStateRef.current = { ...harness.refs.userStateRef.current };
    },
    duringFinalOwnerCheck: harness => { harness.refs.signInTokenRef.current += 1; },
  });
  assert.strictEqual(result, false);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.disk().ownerId, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
});

test('cloud authorization revoked during active-rep cleanup retains the outgoing rep', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringRepWrite: harness => { harness.cloudAuthorization.invalidate(); },
  });
  h.cloudAuthorization.verify(USER_A);
  const revision = h.cloudAuthorization.captureRevision();
  let applied = 0;
  await assert.rejects(() => commitOwnerChangeAfterCleanup(
    h.cloudAuthorization,
    revision,
    USER_A,
    async () => USER_A,
    commit => h.commitCloudOwnerChange(USER_A, commit, accountState),
    () => {
      applied += 1;
      h.refs.ownerIdRef.current = USER_A;
      h.refs.userStateRef.current = accountState;
    },
  ), /Account adoption was superseded/);
  assert.strictEqual(applied, 0);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.disk().ownerId, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
});

test('cloud adoption archives an outgoing edit arriving during its final identity check', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...current, preferences: { ...current.preferences, customReflectionTags: ['during-clear'] } };
    },
    duringFinalOwnerCheck: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...current, sessionTombstones: [{ id: 'during-final-auth', deletedAt: 12_000 }] };
    },
  });
  await h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState);
  assert.ok((await h.listArchives(USER_P)).some(({ state }: any) =>
    state.sessionTombstones?.some((item: any) => item.id === 'during-final-auth')),
  'cloud adoption must not lose a tombstone created during the final auth check');
});

test('a final archive failure after active-rep cleanup cancels adoption and restores the rep', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, customReflectionTags: ['late-failed-archive'] },
      };
      harness.failNextArchiveWrite();
    },
  });
  h.refs.screenRef.current = 'rate';
  const result = await h.handleSignedIn({ expectedUserId: USER_A, navigateOnSuccess: false });
  assert.strictEqual(result, false);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.disk().ownerId, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'a declined switch must restore the outgoing active rep');
  assert.ok(!h.events.includes('screen:dashboard'), 'failed final save must leave the rate screen intact');
});

test('cloud adoption archives a previous-owner edit made while writing the incoming primary', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringIncomingPrimaryWrite: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        sessionTombstones: [{ id: 'late-deletion', deletedAt: 5_000 }],
      };
    },
  });
  await h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState);
  assert.strictEqual(h.disk().ownerId, USER_A);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.some(({ state }: any) => state.sessionTombstones?.some((item: any) => item.id === 'late-deletion')),
    'the previous owner must retain tombstones made during the incoming write');
});

test('cloud adoption cannot archive a competing adoption under the superseded cache owner', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringCleanup: harness => {
      harness.refs.ownerIdRef.current = USER_A;
      harness.refs.userStateRef.current = accountState;
      harness.storage.set(USER_STATE_KEY, JSON.stringify({ version: 2, state: accountState, ownerId: USER_A }));
    },
  });
  await assert.rejects(() => h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState), /Cache owner changed during adoption/);
  assert.strictEqual(h.disk().ownerId, USER_A);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.every(({ state }: any) => !state.sessions.some((item: any) => item.id === 'a-session')),
    'the competing account must never be archived as the previous owner');
});

test('sign-in cannot archive a competing adoption under the superseded cache owner', async () => {
  const { h } = await signIn({
    previousOwner: USER_P,
    duringCleanup: harness => {
      harness.refs.ownerIdRef.current = USER_A;
      harness.refs.userStateRef.current = accountState;
      harness.storage.set(USER_STATE_KEY, JSON.stringify({ version: 2, state: accountState, ownerId: USER_A }));
    },
  });
  assert.strictEqual(h.disk().ownerId, USER_A);
  const archives = await h.listArchives(USER_P);
  assert.ok(archives.every(({ state }: any) => !state.sessions.some((item: any) => item.id === 'a-session')),
    'the competing account must never be archived as the previous owner');
});

test('sign-in restores the previous primary if live authentication changes during the incoming write', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringIncomingPrimaryWrite: harness => harness.switchLiveSession(USER_B),
  });
  assert.strictEqual(result, false);
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B);
  assert.strictEqual(h.disk().ownerId, USER_P, 'reload must see the existing cached owner');
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, previousState.sessions);
  assert.strictEqual(h.memory.verified, false);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'the previous active rep remains recoverable');
});

test('cloud adoption restores the previous primary if live authentication changes during the incoming write', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringIncomingPrimaryWrite: harness => harness.switchLiveSession(USER_B),
  });
  await assert.rejects(() => h.commitCloudOwnerChange(USER_A, () => {
    h.refs.ownerIdRef.current = USER_A;
    h.refs.userStateRef.current = accountState;
    return true;
  }, accountState));
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B);
  assert.strictEqual(h.disk().ownerId, USER_P);
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, previousState.sessions);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
});

test('failed final owner archive keeps the active rep and current screen intact', async () => {
  const h = createHarness({
    previousOwner: USER_P,
    duringCleanup: harness => {
      harness.refs.userStateRef.current = {
        ...harness.refs.userStateRef.current,
        preferences: { customReflectionTags: ['last-moment-tag'] },
      };
      harness.failNextArchiveWrite();
    },
  });
  h.refs.screenRef.current = 'rate';
  const result = await h.handleSignedIn({ expectedUserId: USER_A, navigateOnSuccess: false });
  assert.strictEqual(result, false);
  assert.ok(h.events.includes('rollback:save'), 'failed preparation refuses adoption');
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'the existing rep must stay recoverable');
  assert.strictEqual(h.refs.activeRepGenerationRef.current, 2, 'only boundary enter/exit bookkeeping advances the generation');
  assert.deepStrictEqual(h.refs.userStateRef.current.preferences.customReflectionTags, ['last-moment-tag']);
  assert.strictEqual(h.disk().ownerId, USER_P, 'a failed adoption leaves the previous owner on disk');
  assert.deepStrictEqual(h.disk().state.preferences.customReflectionTags, ['last-moment-tag'], 'the last edit survives a cold relaunch');
  assert.strictEqual(h.refs.persistenceBarrierRef.current.hasRetainedFailure(), false, 'a failed archive must not block future saves');
  assert.ok(!h.events.includes('screen:dashboard'), 'the Rate screen is not dismissed on archive failure');
});

test('continuous edits during sign-in stop after a bounded retry without restoring stale memory', async () => {
  let edits = 0;
  const { result, h } = await signIn({
    sameOwner: true,
    previousOwner: USER_A,
    withRep: false,
    repeatCleanupHook: true,
    duringCleanup: harness => {
      edits++;
      const latest = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = { ...latest, preferences: { ...latest.preferences, focusGoal: `edit-${edits}` } };
    },
  });
  assert.strictEqual(result, false, 'do not claim a stable adoption during continuous edits');
  assert.strictEqual(edits, 5);
  assert.strictEqual(h.refs.userStateRef.current.preferences.focusGoal, 'edit-5');
  assert.ok(!h.events.includes('state:adopted'));
  assert.ok(!h.events.includes('state:reloaded'));
  assert.ok(!h.events.some((event: string) => event.startsWith('navigate:') || event.startsWith('rollback:')));
});

test('sign-in cleanup: a clean boundary adopts the saved account and schedules no retry', async () => {
  const { result, h } = await signIn();
  assertAdopted(result, h, 'clean boundary', accountState.sessions);
  assert.strictEqual(h.timers.length, 0);
  assert.strictEqual(h.rep.bytes, null, 'the old rep is cleared');
});

test('sign-in cleanup: a rep clear failure with the account still live refuses adoption and keeps the old rep', async () => {
  const { result, h } = await signIn({ failRepWriteOnce: true });
  assertRefusedAfterCleanup(result, h, 'different owner, clear failed');
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'the old rep is retained until a safe retry');
});

test('sign-in cleanup: a failed rep read before the owner check refuses adoption and keeps the old rep', async () => {
  const { result, h } = await signIn({ failRepReadOnce: true });
  assertRefusedAfterCleanup(result, h, 'different owner, read failed');
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'the old rep is retained until a safe retry');
});

test('guest adoption with a failed cleanup is refused and the guest cache survives', async () => {
  const { result, h } = await signIn({
    previousOwner: null,
    withRep: false,
    duringCleanup: harness => {
      const current = harness.refs.userStateRef.current;
      harness.refs.userStateRef.current = {
        ...current,
        preferences: { ...current.preferences, focusGoal: 'guest-edit' },
      };
      harness.switchLiveSession(USER_B);
    },
  });
  assert.strictEqual(result, false, 'a failed cleanup must not adopt the account');
  assert.ok(!h.events.includes('navigate:profile'), 'must not navigate into the account');
  assert.ok(!h.events.includes('status:synced'), 'must not report synced');
  assert.strictEqual(h.disk().ownerId, null, 'the guest cache stays local-only');
  assert.strictEqual(h.disk().state.preferences?.focusGoal, 'guest-edit', 'the guest edit survives');
  assert.strictEqual(h.refs.ownerIdRef.current, null, 'in-memory ownership stays local-only');
});

test('an older sign-in does not restore the prior cache over a newer flow incoming write', async () => {
  const { result, h } = await signIn({
    previousOwner: USER_P,
    duringRepWrite: harness => {
      harness.refs.userStateRef.current = { ...harness.refs.userStateRef.current };
    },
    duringFinalOwnerCheck: harness => {
      // Simulate a newer sign-in that has written its incoming cache but has
      // not committed yet. The older flow must leave that cache alone.
      harness.refs.incomingPrimaryWriteRef.current = { token: harness.refs.signInTokenRef.current + 1 };
      harness.refs.signInTokenRef.current += 1;
      harness.storage.set(USER_STATE_KEY, JSON.stringify({
        version: 2,
        state: { ...accountState, sessions: [{ id: 'newer-flow' }] },
        ownerId: USER_A,
      }));
    },
  });
  assert.strictEqual(result, false, 'the older flow must not claim adoption');
  assert.strictEqual(h.disk().ownerId, USER_A, 'the newer flow cache stays primary');
  assert.deepStrictEqual(h.disk().state.sessions, [{ id: 'newer-flow' }], 'the newer incoming cache is not overwritten');
});

test('sign-in cleanup: a failed rep read cannot adopt when the live owner changed without an auth event', async () => {
  const { result, h } = await signIn({
    failRepReadOnce: true,
    duringCleanup: harness => { harness.live.owner = USER_B; },
  });
  assertRefused(result, h, 'unobserved live owner change', previousState, USER_P);
});

test('sign-in cleanup: same-owner re-sign-in adopts the merged state when the clear fails with the account live', async () => {
  const { result, h } = await signIn({
    sameOwner: true,
    previousOwner: USER_A,
    withRep: false,
    failRepWriteOnce: true,
  });
  const merged = [...previousState.sessions, ...accountState.sessions];
  assertAdopted(result, h, 'same owner, clear failed', merged);
  assert.ok(h.events.includes(`push:${USER_A}`), 'same-owner adoption pushes the merged state');
});

test('sign-in cleanup: same-owner reconciliation retains a stale other-owner rep until cleanup retries', async () => {
  // Cache and rep are separate records: an earlier account adoption can persist
  // even if clearing the prior owner's rep and its scheduled retry both fail.
  const { result, h } = await signIn({
    sameOwner: true,
    previousOwner: USER_A,
    failRepWriteOnce: true,
  });
  const merged = [...previousState.sessions, ...accountState.sessions];
  assertAdopted(result, h, 'same owner with stale other-owner rep', merged);
  assert.ok(!h.events.some((event: string) => event.startsWith('rollback')), 'cleanup failure must not roll back the saved account');
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'retain the stale rep until cleanup succeeds');
  assert.strictEqual(h.timers.length, 1, 'schedule one cleanup retry');
  assert.strictEqual(h.timers[0].ms, 1000);
  assert.ok(h.events.includes(`push:${USER_A}`), 'push the merged same-owner state');
  await runTimer(h, 0);
  assert.strictEqual(h.rep.bytes, null, 'retry clears the stale other-owner rep');
  assertAdopted(result, h, 'same owner after cleanup retry', merged);
});

test('sign-in cleanup: a save failure rolls back without adopting or touching the old rep', async () => {
  const { result, h } = await signIn({ failSave: true });
  assert.strictEqual(result, false);
  assert.ok(h.events.includes('rollback:save'), 'a failed account save rolls back');
  assert.strictEqual(h.storage.get(USER_STATE_KEY), JSON.stringify({ version: 2, state: previousState, ownerId: USER_P }));
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), false);
});

test('sign-in cleanup: a newer sign-in during cleanup refuses adoption and restores the outgoing primary', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => { harness.refs.signInTokenRef.current += 1; },
  });
  assertRefused(result, h, 'superseded by a newer sign-in', previousState, USER_P);
});

test('sign-in cleanup: another account going live during the cleanup is never adopted', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => harness.switchLiveSession(USER_B),
  });
  assertRefused(result, h, 'owner changed to B during cleanup', previousState, USER_P);
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B, 'B stays the live session');
});

test('sign-in cleanup: a signed-out session during the cleanup is never adopted', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => harness.switchLiveSession(null),
  });
  assertRefused(result, h, 'signed out during cleanup', previousState, USER_P);
});

test('sign-in cleanup: another account going live during the rep clear is never adopted', async () => {
  const { result, h } = await signIn({
    duringRepWrite: harness => harness.switchLiveSession(USER_B),
  });
  assertRefused(result, h, 'owner changed to B during the rep clear', previousState, USER_P);
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B, 'B stays the live session');
});

test('a stale rep save whose write lands then reports failure keeps its rep when the next account saves', async () => {
  const h = createHarness({ previousOwner: USER_P });
  h.switchLiveSession(USER_P);
  h.refs.screenRef.current = 'rate';
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: USER_P,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ratingOperationGuard: h.captureRatingGuard(),
    isAccountBoundaryInProgress: h.isAccountBoundaryInProgress,
    saveUserState: async (state: unknown, owner: string) => {
      await h.saveState(state, owner);
      h.refs.ownerIdRef.current = USER_A;
      throw new Error('write result unknown');
    },
    setUserStateRaw: (state: unknown) => { h.refs.userStateRef.current = state; },
  } });
  const saving = save.save();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.strictEqual(await h.refs.persistenceBarrierRef.current.retry(), true);
  assert.strictEqual(await saving, false);
  const persist = appRootCallback('persistUserState', {
    persistenceBarrierRef: h.refs.persistenceBarrierRef,
    ownerIdRef: h.refs.ownerIdRef,
    userStateRef: h.refs.userStateRef,
    saveUserState: h.saveState,
  });
  assert.strictEqual(await persist(USER_A), true);
  const priorOwnerRepRetained = [...h.storage.entries()].some(([key, value]: [string, string]) => {
    if (key === USER_STATE_KEY) return false;
    const copy = JSON.parse(value);
    return copy.ownerId === USER_P && copy.state.sessions.some((session: { id: string }) => session.id === 'rep-1');
  });
  assert.ok(priorOwnerRepRetained, 'the landed rep must be kept as a verified copy');
  assert.strictEqual(h.disk().ownerId, USER_A);
  assert.strictEqual(save.calls.navigations, 0);
});

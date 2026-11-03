import assert from 'assert';
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { createCloudSyncAuthorization } from '../src/supabase/cloudSyncAuthorization';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';
import { hydrateUserStateForApp } from '../src/shared/lib/userStateHydration';
import {
  clearActiveRepSnapshotForCurrentOwner,
  isAccountBoundarySessionCurrent,
  isActiveRepOwnedByCurrentUser,
  isActiveRepOwnerCurrentForStorageWrite,
  isActiveRepOwnerKnownAndMatches,
  restoreActiveRepSnapshotForCurrentOwner,
  shouldPreserveInMemoryActiveRepForAccountBoundary,
} from '../src/shared/lib/activeRepPersistence';
import { createUserStateStore, USER_STATE_KEY, UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';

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
  previousOwner?: string;
  sameOwner?: boolean;
  withRep?: boolean;
  failSave?: boolean;
  failRepWriteOnce?: boolean;
  failRepReadOnce?: boolean;
  duringCleanup?: (h: any) => void;
  duringRepWrite?: (h: any) => void;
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
  const rep = { bytes: options.withRep === false ? null : (JSON.stringify(repP) as string | null) };
  const live = { owner: USER_A as string | null };
  const memory = { verified: false, email: null as string | null };
  const previousOwner = options.previousOwner ?? USER_P;
  let failSaveWrite = options.failSave === true;
  let failRepWrites = options.failRepWriteOnce ? 1 : 0;
  let failRepReads = options.failRepReadOnce ? 1 : 0;
  let cleanupHookPending = options.duringCleanup !== undefined;
  let repWriteHookPending = options.duringRepWrite !== undefined;

  storage.set(USER_STATE_KEY, JSON.stringify({ version: 2, state: previousState, ownerId: previousOwner }));
  const backend = {
    getItem: async (key: string) => storage.get(key) ?? null,
    getAllKeys: async () => [...storage.keys()],
    setItem: async (key: string, value: string) => {
      if (key === USER_STATE_KEY && failSaveWrite) throw new Error('account cache write failed');
      storage.set(key, value);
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
    persistenceBarrierRef: ref(barrier),
    userStateRef: ref<any>(previousState),
    cloudSyncAuthorizationRef: ref(createCloudSyncAuthorization()),
    pendingSessionFromTomorrowsTaskRef: ref(false),
  };

  const h: any = { events, timers, storage, rep, live, memory, refs };
  h.cloudAuthorization = refs.cloudSyncAuthorizationRef.current;

  // Fakes for React setters and native or network surfaces that the callbacks call.
  const noop = () => {};
  const asyncNoop = async () => {};
  const recordSetter = (label: string) => (value: unknown) => { events.push(`${label}:${String(value)}`); };
  const isPermanentAuthUser = (user: any) => user != null && Boolean(user.id) && user.is_anonymous !== true;
  const emailIfPermanent = (user: any) => (isPermanentAuthUser(user) ? user.email ?? null : null);

  const getSyncUserId = async () => live.owner;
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
      cleanupHookPending = false;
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
    PAYWALL_LIVE: false,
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
    deactivateLiveActivityPushForAccountChange: async () => null,
    restoreLiveActivityPushAfterFailedAccountChange: asyncNoop,
    consumePendingLiveActivityAction: () => null,
    endRepLiveActivity: asyncNoop,
    endOrphanedLiveActivities: noop,
    cancelIdleWrapUpNudge: noop,
    setActiveSession: noop,
    setTimerResumeState: noop,
    setStaleRecovery: noop,
    pendingSessionFromTomorrowsTaskRef: refs.pendingSessionFromTomorrowsTaskRef,
    setPendingSession: noop,
    setPlanDraft: noop,
    setScreen: recordSetter('screen'),
    processPendingAuthCallbacksRef: refs.processPendingAuthCallbacksRef,
    isAccountBoundarySessionCurrent,
    isActiveRepOwnedByCurrentUser,
    isActiveRepOwnerKnownAndMatches,
    shouldPreserveInMemoryActiveRepForAccountBoundary,
    clearActiveRepSnapshotForCurrentOwner,
    restoreActiveRepSnapshotForCurrentOwner,
    UnconfirmedAccountDeletionError,
  });

  h.switchLiveSession = (owner: string | null) => {
    live.owner = owner;
    events.push(`listener:${owner ?? 'signed-out'}`);
    observeAuthenticatedOwner(owner);
    refs.cloudSyncAuthorizationRef.current.invalidate();
    memory.verified = false;
    memory.email = null;
  };

  const handleSignedIn = appRootCallback('handleSignedIn', {
    authFlowGenerationRef: refs.authFlowGenerationRef,
    isAccountBoundaryInProgress,
    signInTokenRef: refs.signInTokenRef,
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
    rollbackIncompleteSignIn: async (_token: number, _expected: string, saveFailed: boolean) => {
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
    hydrateUserStateForApp,
    loadUserState: () => store.load(),
    normalizeCategoryRecords: (categories: unknown) => categories,
    createDefaultCategories: () => [],
    EMPTY_STATE: { sessions: [], shutdownNotes: [], onboardingComplete: false },
    setUserStateRaw: (state: unknown) => {
      refs.userStateRef.current = state;
      events.push('state:reloaded');
    },
    userStateRef: refs.userStateRef,
    mergeState: (local: any, remote: any) => ({ ...remote, sessions: [...local.sessions, ...remote.sessions] }),
    saveUserState: (state: unknown, ownerId: string) => store.save(state as any, ownerId),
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

function assertRefused(result: boolean, h: any, label: string): void {
  assert.strictEqual(result, false, `${label}: sign-in must not report success; events=${JSON.stringify(h.events)}`);
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), false, `${label}: account A must not be verified`);
  assert.strictEqual(h.memory.verified, false, `${label}: account A must not be shown as verified`);
  assert.ok(!h.events.includes('navigate:profile'), `${label}: must not navigate into account A`);
  assert.ok(!h.events.includes('status:synced'), `${label}: must not report synced`);
  assert.ok(!h.events.some((event: string) => event.startsWith('rollback')), `${label}: must not sign out the live session`);
  assert.strictEqual(h.timers.length, 0, `${label}: must not schedule a cleanup retry for account A`);
  assert.strictEqual(h.disk().ownerId, USER_A, `${label}: the durable account A bytes must survive`);
  assert.deepStrictEqual(h.disk().state.sessions, accountState.sessions, `${label}: durable sessions must survive`);
  assert.strictEqual(h.refs.ownerIdRef.current, h.disk().ownerId, `${label}: memory owner must follow durable storage`);
  assert.deepStrictEqual(h.refs.userStateRef.current.sessions, h.disk().state.sessions, `${label}: memory must match durable state`);
}

test('sign-in cleanup: a clean boundary adopts the saved account and schedules no retry', async () => {
  const { result, h } = await signIn();
  assertAdopted(result, h, 'clean boundary', accountState.sessions);
  assert.strictEqual(h.timers.length, 0);
  assert.strictEqual(h.rep.bytes, null, 'the old rep is cleared');
});

test('sign-in cleanup: a rep clear failure with the account still live adopts it and retries the clear', async () => {
  const { result, h } = await signIn({ failRepWriteOnce: true });
  assertAdopted(result, h, 'clear failed, owner live', accountState.sessions);
  assert.strictEqual(h.timers.length, 1, 'one cleanup retry is scheduled');
  assert.strictEqual(h.timers[0].ms, 1000);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP), 'the old rep stays until the retry clears it');
  await runTimer(h, 0);
  assert.strictEqual(h.rep.bytes, null, 'the retry clears the old rep');
});

test('sign-in cleanup: a failed rep read before the owner check adopts the live account and retries', async () => {
  const { result, h } = await signIn({ failRepReadOnce: true });
  assertAdopted(result, h, 'read failed, owner live', accountState.sessions);
  assert.strictEqual(h.timers.length, 1, 'one cleanup retry is scheduled');
  await runTimer(h, 0);
  assert.strictEqual(h.rep.bytes, null, 'the retry clears the old rep');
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

for (const sameOwner of [false, true]) {
  test(`sign-in cleanup: ${sameOwner ? 'same' : 'different'} owner is not adopted when rep clear fails`, async () => {
    const previousOwner = sameOwner ? USER_A : USER_P;
    const { result, h } = await signIn({ sameOwner, previousOwner, failRepWriteOnce: true });
    assert.strictEqual(result, false, 'cleanup failure must block sign-in adoption');
    assert.ok(!h.events.includes('state:adopted'), 'account state must not be adopted');
    assert.strictEqual(h.disk().ownerId, previousOwner, 'the previous owner must remain saved');
    assert.deepStrictEqual(h.disk().state, previousState, 'the previous local state must remain intact');
    assert.strictEqual(h.refs.ownerIdRef.current, previousOwner);
    assert.deepStrictEqual(h.refs.userStateRef.current, previousState);
    assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
    assert.ok(h.events.includes('rollback:verify'), 'the existing sign-in error must be shown through rollback');
  });
}

test('sign-in cleanup: a save failure rolls back without adopting or touching the old rep', async () => {
  const { result, h } = await signIn({ failSave: true });
  assert.strictEqual(result, false);
  assert.ok(h.events.includes('rollback:save'), 'a failed account save rolls back');
  assert.strictEqual(h.storage.get(USER_STATE_KEY), JSON.stringify({ version: 2, state: previousState, ownerId: USER_P }));
  assert.strictEqual(h.refs.ownerIdRef.current, USER_P);
  assert.strictEqual(h.rep.bytes, JSON.stringify(repP));
  assert.strictEqual(h.cloudAuthorization.isVerifiedFor(USER_A), false);
});

test('sign-in cleanup: a newer sign-in during cleanup refuses this adoption and keeps the saved bytes', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => { harness.refs.signInTokenRef.current += 1; },
  });
  assertRefused(result, h, 'superseded by a newer sign-in');
});

test('sign-in cleanup: another account going live during the cleanup is never adopted', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => harness.switchLiveSession(USER_B),
  });
  assertRefused(result, h, 'owner changed to B during cleanup');
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B, 'B stays the live session');
});

test('sign-in cleanup: a signed-out session during the cleanup is never adopted', async () => {
  const { result, h } = await signIn({
    duringCleanup: harness => harness.switchLiveSession(null),
  });
  assertRefused(result, h, 'signed out during cleanup');
});

test('sign-in cleanup: another account going live during the rep clear is never adopted', async () => {
  const { result, h } = await signIn({
    duringRepWrite: harness => harness.switchLiveSession(USER_B),
  });
  assertRefused(result, h, 'owner changed to B during the rep clear');
  assert.strictEqual(h.refs.authenticatedOwnerIdRef.current, USER_B, 'B stays the live session');
});

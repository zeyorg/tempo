import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';
import { createRepSaveHarness } from './repSaveHarness';
import { createCloudSyncAuthorization, isCurrentAuthorizedUser } from '../src/supabase/cloudSyncAuthorization';
import { isActiveRepOperationCurrent } from '../src/shared/lib/activeRepPersistence';
import { createPersistenceBarrier } from '../src/shared/lib/persistenceBarrier';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function signOutCallback(dependencies: Record<string, unknown>, name = 'handleSignOut'): any {
  // handleSignOut now reads the observed auth owner and the live session; these
  // defaults keep each extracted-callback scope honest about the signed-in A.
  const scope = {
    authenticatedOwnerIdRef: { current: 'account-a' },
    getSyncUserId: async () => 'account-a',
    cancelLocalAccountReset: async () => {},
    ...dependencies,
  };
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

test('a held rep save cannot complete its screen after sign-out starts', async () => {
  let generation = 0;
  let releaseWrite!: () => void;
  let writeEntered!: () => void;
  let releaseVerification!: (valid: boolean) => void;
  let verificationEntered!: () => void;
  const heldWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
  const writing = new Promise<void>(resolve => { writeEntered = resolve; });
  const verification = new Promise<boolean>(resolve => { releaseVerification = resolve; });
  const verifying = new Promise<void>(resolve => { verificationEntered = resolve; });
  const captured = generation;
  const save = createRepSaveHarness({ integration: {
    ratingOperationGuard: () => generation === captured,
    saveUserState: async () => { writeEntered(); await heldWrite; },
  } });
  const signingOut = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false } },
    ownerIdRef: { current: 'account-a' },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: () => { generation++; },
    isCurrentAccountExitOwner: () => { verificationEntered(); return verification; },
    Alert: { alert: () => {} },
  });
  const saving = save.save();
  await writing;
  const signOut = signingOut();
  await verifying;
  releaseWrite();
  assert.strictEqual(await saving, 'saved-stopped');
  assert.deepStrictEqual(save.calls.activeRepWrites, []);
  assert.strictEqual(save.calls.sessionCleared, 0);
  assert.strictEqual(save.calls.navigations, 0);
  releaseVerification(false);
  await signOut;
});

test('a held rep save is not overwritten if sign-out verification fails', async () => {
  let releaseWrite!: () => void;
  let writeEntered!: () => void;
  let rejectVerification!: (reason: Error) => void;
  let verificationEntered!: () => void;
  const heldWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
  const writing = new Promise<void>(resolve => { writeEntered = resolve; });
  const verification = new Promise<string | null>((_, reject) => { rejectVerification = reject; });
  const verifying = new Promise<void>(resolve => { verificationEntered = resolve; });
  const ownerIdRef = { current: 'account-a' };
  const activeRepOwnerRef = { current: 'account-a' };
  const authenticatedOwnerIdRef = { current: 'account-a' };
  const activeRepGenerationRef = { current: 0 };
  const activeRepBoundaryInProgressRef = { current: false };
  const activeRepBoundaryPreflightRef = { current: false };
  const isAccountBoundaryInProgress = signOutCallback({
    activeRepBoundaryInProgressRef,
    activeRepBoundaryPreflightRef,
  }, 'isAccountBoundaryInProgress');
  const setActiveRepBoundaryInProgress = signOutCallback({
    activeRepBoundaryInProgressRef,
    activeRepGenerationRef,
    setActiveRepGenerationVersion: () => {},
    processPendingAuthCallbacksRef: { current: () => {} },
  }, 'setActiveRepBoundaryInProgress');
  const captureActiveRepOperationGuard = signOutCallback({
    ownerIdRef,
    activeRepOwnerRef,
    authenticatedOwnerIdRef,
    activeRepGenerationRef,
    isAccountBoundaryInProgress,
    isActiveRepOperationCurrent,
  }, 'captureActiveRepOperationGuard');
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-a');
  let durable: { sessions: Array<{ id: string }> } | undefined;
  const saveUserState = async (state: { sessions: Array<{ id: string }> }) => {
    writeEntered();
    await heldWrite;
    durable = state;
  };
  const save = createRepSaveHarness({ integration: {
    ratingOwnerId: ownerIdRef.current,
    ownerIdRef,
    ratingOperationGuard: captureActiveRepOperationGuard(),
    isAccountBoundaryInProgress,
    saveUserState,
  } });
  const isCurrentAccountExitOwner = signOutCallback({
    ownerIdRef,
    cloudSyncAuthorizationRef: { current: authorization },
    isCurrentAuthorizedUser,
    getSyncUserId: () => { verificationEntered(); return verification; },
  }, 'isCurrentAccountExitOwner');
  const signingOut = signOutCallback({
    isAccountBoundaryInProgress,
    persistenceBarrierRef: { current: save.barrier },
    ownerIdRef,
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress,
    isCurrentAccountExitOwner,
    Alert: { alert: () => {} },
  });
  const saving = save.save();
  await writing;
  await signingOut();
  assert.strictEqual(activeRepBoundaryInProgressRef.current, false);
  assert.deepStrictEqual(save.calls.activeRepWrites, []);
  assert.strictEqual(save.calls.navigations, 0);
  releaseWrite();
  await saving;
  const signOut = signingOut();
  await verifying;
  rejectVerification(new Error('simulated session lookup failure'));
  await signOut;
  assert.ok(durable?.sessions.some(session => session.id === 'rep-1'), 'the write reached durable storage');
  const persist = signOutCallback({
    persistenceBarrierRef: { current: save.barrier },
    ownerIdRef,
    userStateRef: { get current() { return save.userState(); } },
    saveUserState,
  }, 'persistUserState');
  void persist(ownerIdRef.current).catch(() => {});
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.ok(durable?.sessions.some(session => session.id === 'rep-1'), 'a later same-owner save must not overwrite the confirmed rep');
});

test('sign-out does not start a boundary while a local write is pending', async () => {
  const calls: string[] = [];
  const handler = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => true } },
    ownerIdRef: { current: 'account-a' },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: () => { calls.push('boundary'); },
    isCurrentAccountExitOwner: async () => { calls.push('verify'); return false; },
    Alert: { alert: (title: string) => { calls.push(`alert:${title}`); } },
  });
  await handler();
  assert.ok(calls.some(call => call.startsWith('alert:')), 'the user receives a reason sign-out did not start');
  assert.ok(!calls.includes('boundary'), 'a pending write must finish before the boundary starts');
  assert.ok(!calls.includes('verify'), 'sign-out must not advance to account cleanup');
});

test('sign-out stays blocked after a failed write and can retry after the write succeeds', async () => {
  const barrier = createPersistenceBarrier();
  barrier.markLoadSucceeded();
  let attempts = 0;
  await assert.rejects(barrier.run(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('temporary write failure');
  }));
  const calls: string[] = [];
  const handler = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: barrier },
    ownerIdRef: { current: 'account-a' },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: (value: boolean) => { calls.push(`boundary:${value}`); },
    isCurrentAccountExitOwner: async () => { calls.push('verify'); return false; },
    Alert: { alert: (title: string) => { calls.push(`alert:${title}`); } },
  });
  await handler();
  assert.deepStrictEqual(calls, ['alert:Still saving']);
  assert.strictEqual(await barrier.retry(), true);
  assert.strictEqual(attempts, 2);
  await handler();
  assert.deepStrictEqual(calls, ['alert:Still saving', 'boundary:true', 'verify', 'boundary:false', 'alert:Sign-out failed']);
});

test('sign-out refuses before cleanup when the active-rep read fails with an I/O error', async () => {
  const calls: string[] = [];
  const handler = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false } },
    ownerIdRef: { current: 'account-a' },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: (value: boolean) => { calls.push(`boundary:${value}`); },
    isCurrentAccountExitOwner: async () => true,
    restoreLiveActivityPushAfterFailedSignOut: async () => {},
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
    createFreshSignedOutState: () => ({}),
    selectActiveRepSnapshotForRollback: () => { calls.push('select'); return null; },
    loadActiveRep: async () => { throw new Error('active rep storage I/O error'); },
    latestActiveRepWriteRef: { current: null },
    prepareLocalAccountReset: async () => { calls.push('reset'); },
    writeActiveRep: async () => { calls.push('write'); },
    authSignOut: async () => { calls.push('sign-out'); return { ok: true }; },
    Alert: { alert: (title: string) => { calls.push(`alert:${title}`); } },
  });
  await handler();
  assert.deepStrictEqual(calls, ['boundary:true', 'boundary:false', 'alert:Sign-out failed']);
});

for (const fault of ['none', 'write', 'readback', 'auth'] as const) test(`sign-out preserves unreadable bytes before fake auth (fault=${fault})`, async () => {
  const raw = '{unreadable';
  const values = new Map([['tempo_active_rep', raw]]);
  const backend = {
    getItem: async (key: string) => fault === 'readback' && key.startsWith('tempo_active_rep_archive') ? null : values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key: string, value: string) => { if (fault === 'write' && key.startsWith('tempo_active_rep_archive')) throw new Error('fake archive failure'); values.set(key, value); },
    removeItem: async (key: string) => { values.delete(key); },
  };
  const Module = require('module');
  const original = Module._load;
  const modulePath = require.resolve('../src/storage/activeRep');
  const cached = require.cache[modulePath];
  Module._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/activeRep.ts')) {
      if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: backend };
      if (request === 'react-native') return { Platform: { OS: 'ios' } };
    }
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/activeRep');
  try { delete require.cache[modulePath]; storage = require(modulePath); }
  finally { Module._load = original; if (cached) require.cache[modulePath] = cached; else delete require.cache[modulePath]; }
  let signedOut = false;
  let authAttempts = 0;
  const handler = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false, runExact: async () => true } },
    ownerIdRef: { current: 'account-a' }, signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: () => {}, isCurrentAccountExitOwner: async () => true,
    restoreLiveActivityPushAfterFailedSignOut: async () => {},
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
    createFreshSignedOutState: () => ({}), selectActiveRepSnapshotForRollback: () => null,
    loadActiveRep: storage.loadActiveRep, latestActiveRepWriteRef: { current: null },
    prepareLocalAccountReset: async () => {}, writeActiveRep: storage.saveActiveRep,
    cancelLocalAccountReset: async () => {}, restoreActiveRepAfterFailedAccountExit: async () => false,
    authSignOut: async () => {
      authAttempts++;
      assert.ok([...values].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
      assert.strictEqual(values.has('tempo_active_rep'), false);
      if (fault === 'auth') return { ok: false, message: 'fake sign-out failure' };
      signedOut = true;
      return { ok: true };
    },
    clearActiveRepForAccountBoundary: async () => {}, resetAchievementUnlockTracking: () => {},
    resetAnalyticsIdentity: () => {}, completeLocalAccountReset: async () => {}, setUserStateRaw: () => {},
    userStateRef: { current: {} }, reconcileNotificationsAfterAccountReplace: () => {},
    invalidateCloudAuthorization: () => {}, setCloudSyncStatus: () => {}, setAccountEmail: () => {}, setAccountVerified: () => {},
    Alert: { alert: () => {} }, console: { warn: () => {} }, UnconfirmedAccountDeletionError,
  });
  await handler();
  assert.strictEqual(signedOut, fault === 'none');
  assert.strictEqual(authAttempts, fault === 'none' || fault === 'auth' ? 1 : 0);
  if (fault === 'write' || fault === 'readback') assert.strictEqual(values.get('tempo_active_rep'), raw);
  else assert.ok([...values].some(([key, value]) => key.startsWith('tempo_active_rep_archive') && value === raw));
});

test('sign-out does not replace in-memory state when local cleanup hits a terminal deletion error', async () => {
  for (const fail of [false, true]) {
    let cleanupReached = false;
    let installed = false;
    const oldState = { current: { marker: 'unsaved' } };
    const handler = signOutCallback({
      isAccountBoundaryInProgress: () => false,
      ownerIdRef: { current: 'account-a' },
      signInTokenRef: { current: 0 },
      setActiveRepBoundaryInProgress: () => {},
      isCurrentAccountExitOwner: async () => true,
      restoreLiveActivityPushAfterFailedSignOut: async () => {},
      activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
      createFreshSignedOutState: () => ({ marker: 'fresh' }),
      selectActiveRepSnapshotForRollback: () => null,
      loadActiveRep: async () => null,
      latestActiveRepWriteRef: { current: null },
      prepareLocalAccountReset: async () => {},
      writeActiveRep: async () => {},
      authSignOut: async () => ({ ok: true }),
      clearActiveRepForAccountBoundary: async () => {},
      resetAchievementUnlockTracking: () => {},
      resetAnalyticsIdentity: () => {},
      persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false, runExact: async () => { cleanupReached = true; if (fail) throw new UnconfirmedAccountDeletionError(); return true; } } },
      completeLocalAccountReset: async () => {},
      setUserStateRaw: () => { installed = true; },
      userStateRef: oldState,
      reconcileNotificationsAfterAccountReplace: () => {},
      invalidateCloudAuthorization: () => {},
      setCloudSyncStatus: () => {},
      setAccountEmail: () => {},
      setAccountVerified: () => {},
      Alert: { alert: () => {} },
      console: { warn: () => {} },
      UnconfirmedAccountDeletionError,
    });
    await handler();
    assert.strictEqual(cleanupReached, true);
    assert.strictEqual(installed, !fail);
    assert.strictEqual(oldState.current.marker, fail ? 'unsaved' : 'fresh');
  }
});

test('sign-out stops before account or rep changes when saving is already blocked', async () => {
  let changed = false;
  const alerts: string[] = [];
  const handler = signOutCallback({
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => true, runExact: async () => true } },
    ownerIdRef: { current: 'account-a' },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: () => { changed = true; },
    isCurrentAccountExitOwner: async () => { changed = true; return true; },
    restoreLiveActivityPushAfterFailedSignOut: async () => {},
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
    createFreshSignedOutState: () => ({}),
    selectActiveRepSnapshotForRollback: () => null,
    loadActiveRep: async () => null,
    latestActiveRepWriteRef: { current: null },
    prepareLocalAccountReset: async () => {},
    writeActiveRep: async () => {},
    authSignOut: async () => ({ ok: true }),
    clearActiveRepForAccountBoundary: async () => {},
    resetAchievementUnlockTracking: () => {},
    resetAnalyticsIdentity: () => {},
    completeLocalAccountReset: async () => {},
    setUserStateRaw: () => {},
    userStateRef: { current: {} },
    reconcileNotificationsAfterAccountReplace: () => {},
    invalidateCloudAuthorization: () => {},
    setCloudSyncStatus: () => {},
    setAccountEmail: () => {},
    setAccountVerified: () => {},
    console: { warn: () => {} },
    UnconfirmedAccountDeletionError,
    Alert: { alert: (title: string, message: string) => { alerts.push(`${title} ${message}`); } },
  });
  await handler();
  assert.strictEqual(changed, false);
  assert.match(alerts.join(' '), /support@focustempo\.app/);
});

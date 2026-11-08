import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { clearActiveRepSnapshotForCurrentOwner, restoreActiveRepSnapshotForCurrentOwner, isActiveRepOwnedByCurrentUser, isActiveRepOwnerKnownAndMatches, shouldPreserveInMemoryActiveRepForAccountBoundary, isAccountBoundarySessionCurrent } from '../src/shared/lib/activeRepPersistence';
import { UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

export function boundaryHarness(force: boolean, fail: boolean) {
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'clearActiveRepForAccountBoundary' && node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const rep = { ownerId: 'old-owner' };
  const state = { session: rep as unknown, notice: '', committed: false, clearAttempts: 0 };
  const activeRepBoundaryInProgressRef = { current: force };
  const scope = {
    authenticatedOwnerIdRef: { current: force ? null : 'new-owner' }, ownerIdRef: { current: 'old-owner' },
    activeRepOwnerRef: { current: 'old-owner' }, activeRepBoundaryInProgressRef, activeRepBoundaryPreflightRef: { current: false },
    activeRepGenerationRef: { current: 0 }, latestActiveRepWriteRef: { current: rep },
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } }, screenRef: { current: 'timer' },
    pendingSessionFromTomorrowsTaskRef: { current: false }, processPendingAuthCallbacksRef: { current: () => {} },
    getSyncUserId: async () => force ? null : 'new-owner', observeAuthenticatedOwner: () => {}, loadActiveRep: async () => rep, archiveActiveRepOwnedByOther: async () => {},
    isAccountBoundarySessionCurrent, isActiveRepOwnedByCurrentUser, isActiveRepOwnerKnownAndMatches, shouldPreserveInMemoryActiveRepForAccountBoundary,
    clearActiveRepSnapshotForCurrentOwner, restoreActiveRepSnapshotForCurrentOwner,
    writeActiveRep: async () => { state.clearAttempts++; if (fail) throw new UnconfirmedAccountDeletionError(); },
    writeActiveRepForCurrentOwner: async () => true,
    showActiveRepWriteFailure: () => { state.notice = 'support'; }, UnconfirmedAccountDeletionError,
    setActiveRepBoundaryInProgress: (value: boolean) => { activeRepBoundaryInProgressRef.current = value; }, setActiveRepGenerationVersion: () => {},
    setActiveSession: (value: unknown) => { state.session = value; }, setTimerResumeState: () => {}, setStaleRecovery: () => {},
    setPendingSession: () => {}, setPlanDraft: () => {}, setPlanRepDraft: () => {}, setScreen: () => {}, endOrphanedLiveActivities: () => {},
    consumePendingLiveActivityAction: () => {}, endRepLiveActivity: async () => {}, cancelIdleWrapUpNudge: () => {},
    sweepPendingIdleNudgeCancels: async () => {},
    deactivateLiveActivityPushForAccountChange: async () => null, restoreLiveActivityPushAfterFailedAccountChange: async () => {}, console,
  };
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const clear = Function(...Object.keys(scope), code)(...Object.values(scope));
  return { state, rep, run: () => clear(force ? null : 'new-owner', force, rep, () => { state.committed = true; }) };
}

test('account boundary terminal clear preserves memory and displays support', async () => {
  for (const force of [true, false]) {
    const h = boundaryHarness(force, true);
    await assert.rejects(h.run(), UnconfirmedAccountDeletionError);
    assert.strictEqual(h.state.clearAttempts, 1);
    assert.strictEqual(h.state.session, h.rep);
    assert.strictEqual(h.state.notice, 'support');
    assert.strictEqual(h.state.committed, false);
  }
});

test('successful account boundary clear still clears memory and commits', async () => {
  for (const force of [false, true]) {
    const h = boundaryHarness(force, false);
    await h.run();
    assert.strictEqual(h.state.clearAttempts, 1);
    assert.strictEqual(h.state.session, null);
    assert.strictEqual(h.state.committed, true);
  }
});

test('sign-out terminal refusal before authentication leaves the rep and requests support', async () => {
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleSignOut' && node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const calls = { support: 0, signout: 0, restore: 0 };
  const scope = {
    isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false } },
    ownerIdRef: { current: 'owner' }, authenticatedOwnerIdRef: { current: 'owner' }, signInTokenRef: { current: 0 }, setActiveRepBoundaryInProgress: () => {},
    isCurrentAccountExitOwner: async () => true, restoreLiveActivityPushAfterFailedSignOut: async () => {},
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } }, createFreshSignedOutState: () => ({}),
    selectActiveRepSnapshotForRollback: () => ({ ownerId: 'owner' }), loadActiveRep: async () => null,
    latestActiveRepWriteRef: { current: null }, prepareLocalAccountReset: async () => {}, cancelLocalAccountReset: async () => {}, getSyncUserId: async () => 'owner',
    writeActiveRep: async () => { throw new UnconfirmedAccountDeletionError(); },
    restoreActiveRepAfterFailedAccountExit: async () => { calls.restore++; return false; },
    showActiveRepWriteFailure: () => { calls.support++; }, UnconfirmedAccountDeletionError,
    authSignOut: async () => { calls.signout++; return { ok: true }; }, Alert: { alert: () => {} },
  };
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  await Function(...Object.keys(scope), code)(...Object.values(scope))();
  assert.strictEqual(calls.restore, 1);
  assert.strictEqual(calls.signout, 0);
  assert.strictEqual(calls.support, 1);
});

import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';
import { boundaryHarness } from './accountBoundaryTerminalClear.test';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function callback(name: string, scope: Record<string, unknown>) {
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression: ts.Expression | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && ts.isCallExpression(node.initializer)) expression = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(expression);
  const code = ts.transpileModule(`return (${expression!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

test('post-auth terminal forced clear preserves local state and stops replacement', async () => {
  for (const fail of [true, false]) {
    const h = boundaryHarness(true, fail);
    const calls = { auth: 0, clear: 0, writes: 0, complete: 0, installed: 0, support: 0, notifications: 0, invalidated: 0 };
    const userStateRef = { current: { marker: 'unsaved' } };
    const latest = { ownerId: 'account-a', marker: 'unsaved-rep' };
    const stored = { ownerId: 'account-a', marker: 'older-rep' };
    const latestActiveRepWriteRef = { current: latest as typeof latest | null };
    const activeRepBoundaryInProgressRef = { current: false };
    let drained = 0;
    const setActiveRepBoundaryInProgress = callback('setActiveRepBoundaryInProgress', {
      activeRepBoundaryInProgressRef,
      activeRepGenerationRef: { current: 0 },
      setActiveRepGenerationVersion: () => {},
      processPendingAuthCallbacksRef: { current: () => { drained++; } },
    });
    const scope = {
      isAccountBoundaryInProgress: () => false, persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false, runExact: async (fn: () => Promise<void>) => fn() } },
      ownerIdRef: { current: 'account-a' }, authenticatedOwnerIdRef: { current: 'account-a' }, signInTokenRef: { current: 0 }, setActiveRepBoundaryInProgress,
      isCurrentAccountExitOwner: async () => true, restoreLiveActivityPushAfterFailedSignOut: async () => {},
      activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } }, createFreshSignedOutState: () => ({ marker: 'fresh' }),
      selectActiveRepSnapshotForRollback: () => stored, loadActiveRep: async () => stored, latestActiveRepWriteRef,
      prepareLocalAccountReset: async () => {}, cancelLocalAccountReset: async () => {}, getSyncUserId: async () => 'account-a', writeActiveRep: async (value: typeof latest | null) => { calls.writes++; latestActiveRepWriteRef.current = value; }, authSignOut: async () => { calls.auth++; return { ok: true }; },
      clearActiveRepForAccountBoundary: async () => { calls.clear++; latestActiveRepWriteRef.current = null; await h.run(); },
      resetAchievementUnlockTracking: () => {}, resetAnalyticsIdentity: () => {}, completeLocalAccountReset: async () => { calls.complete++; },
      setUserStateRaw: () => { calls.installed++; }, userStateRef, reconcileNotificationsAfterAccountReplace: () => { calls.notifications++; },
      invalidateCloudAuthorization: () => { calls.invalidated++; }, setCloudSyncStatus: () => {}, setAccountEmail: () => {}, setAccountVerified: () => {},
      Alert: { alert: (_title: string, message: string) => { if (message.includes('support@focustempo.app')) calls.support++; } },
      console: { warn: () => {} }, UnconfirmedAccountDeletionError,
    };
    await callback('handleSignOut', scope)();
    assert.strictEqual(calls.auth, 1);
    assert.strictEqual(calls.clear, 1);
    assert.strictEqual(calls.writes, 1);
    assert.strictEqual(h.state.clearAttempts, 1);
    assert.strictEqual(h.state.session, fail ? h.rep : null);
    assert.strictEqual(latestActiveRepWriteRef.current, fail ? latest : null);
    assert.strictEqual(calls.invalidated, 1);
    assert.strictEqual(calls.complete, fail ? 0 : 1);
    assert.strictEqual(calls.installed, fail ? 0 : 1);
    assert.strictEqual(userStateRef.current.marker, fail ? 'unsaved' : 'fresh');
    assert.strictEqual(calls.support, fail ? 1 : 0);
    assert.strictEqual(calls.notifications, fail ? 0 : 1);
    assert.strictEqual(activeRepBoundaryInProgressRef.current, fail, fail
      ? 'a terminal forced clear keeps the account boundary locked'
      : 'a successful sign-out releases the boundary');
    assert.strictEqual(drained, fail ? 0 : 1, fail
      ? 'queued auth callbacks are not drained after a terminal failure'
      : 'a successful sign-out resumes queued auth callbacks');
  }
});

import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { UnconfirmedAccountDeletionError } from '../src/storage/userStateStore';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function signOutCallback(dependencies: Record<string, unknown>): () => Promise<void> {
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const source = ts.createSourceFile('AppRoot.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleSignOut' && node.initializer && ts.isCallExpression(node.initializer)) callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(callback);
  const code = ts.transpileModule(`return (${callback!.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(dependencies), code)(...Object.values(dependencies));
}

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
      persistenceBarrierRef: { current: { hasTerminalError: () => false, runExact: async () => { cleanupReached = true; if (fail) throw new UnconfirmedAccountDeletionError(); return true; } } },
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

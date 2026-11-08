import fs from 'fs';
import path from 'path';
import ts from 'typescript';

declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function signOutCallback(dependencies: Record<string, unknown>): any {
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

function harness({
  authOutcome,
  liveOwner,
  observedOwner = 'account-a',
  failClear = false,
  failComplete = false,
  failCancelReset = false,
}: {
  authOutcome: { ok: true; serverRevoked: boolean } | { ok: false; message: string; superseded?: true };
  liveOwner: string | null;
  observedOwner?: string | null;
  failClear?: boolean;
  failComplete?: boolean;
  failCancelReset?: boolean;
}) {
  const calls: string[] = [];
  const userStateRef = { current: { marker: 'account-a-state' } };
  class UnconfirmedAccountDeletionError extends Error {}
  const scope = {
    isAccountBoundaryInProgress: () => false,
    persistenceBarrierRef: { current: { hasTerminalError: () => false, hasPending: () => false, runExact: async (fn: () => Promise<void>) => fn() } },
    ownerIdRef: { current: 'account-a' },
    authenticatedOwnerIdRef: { current: observedOwner },
    signInTokenRef: { current: 0 },
    setActiveRepBoundaryInProgress: (value: boolean) => { calls.push(`boundary:${value}`); },
    isCurrentAccountExitOwner: async () => true,
    getSyncUserId: async () => liveOwner,
    cancelLocalAccountReset: async () => { calls.push('cancel-reset'); if (failCancelReset) throw new Error('storage busy'); },
    restoreActiveRepAfterFailedAccountExit: async () => { calls.push('restore-rep'); calls.push('boundary:false'); return false; },
    activeRepCleanupContextRef: { current: { timerResumeState: null, staleRecovery: null } },
    latestActiveRepWriteRef: { current: null },
    createFreshSignedOutState: () => ({ marker: 'fresh' }),
    selectActiveRepSnapshotForRollback: () => null,
    loadActiveRep: async () => null,
    prepareLocalAccountReset: async () => { calls.push('prepare-reset'); },
    writeActiveRep: async () => { calls.push('write-rep:null'); },
    authSignOut: async () => { calls.push('auth-signout'); return authOutcome; },
    clearActiveRepForAccountBoundary: async () => { calls.push('clear-rep'); if (failClear) throw new Error('clear failed'); },
    resetAchievementUnlockTracking: () => { calls.push('reset-achievements'); },
    resetAnalyticsIdentity: () => { calls.push('reset-analytics'); },
    completeLocalAccountReset: async () => {
      calls.push('complete-reset');
      if (failComplete) throw new UnconfirmedAccountDeletionError('cleanup unconfirmed');
    },
    setUserStateRaw: () => { calls.push('install-fresh'); },
    userStateRef,
    reconcileNotificationsAfterAccountReplace: () => { calls.push('notifications'); },
    invalidateCloudAuthorization: () => { calls.push('invalidate-cloud'); },
    setCloudSyncStatus: () => {},
    setAccountEmail: () => {},
    setAccountVerified: () => {},
    Alert: { alert: (title: string) => { calls.push(`alert:${title}`); } },
    console: { warn: () => {} },
    UnconfirmedAccountDeletionError,
  };
  return { handler: signOutCallback(scope), calls, userStateRef };
}

test('superseded sign-out leaves the newer owner authoritative and cancels signed-out cleanup', async () => {
  const { handler, calls, userStateRef } = harness({
    authOutcome: { ok: false, superseded: true, message: 'Another sign-in attempt is still finishing. Try signing out again.' },
    liveOwner: 'account-b',
  });
  await handler();
  assert.ok(calls.includes('cancel-reset'), 'the pending signed-out reset is cancelled');
  assert.ok(calls.includes('boundary:false'), 'the boundary is released for the newer adoption');
  assert.ok(!calls.includes('install-fresh'), 'the signed-out state must not replace the newer owner state');
  assert.ok(!calls.includes('clear-rep'), 'the newer owner active-rep boundary is not touched');
  assert.ok(!calls.includes('complete-reset'));
  assert.ok(!calls.some(call => call.startsWith('alert:')), 'a superseded sign-out is not reported as a failure');
  assert.strictEqual(userStateRef.current.marker, 'account-a-state', 'in-memory state is retained for the newer adoption to reconcile');
});

test('a successful sign-out that races a newer owner does not install the signed-out state', async () => {
  const { handler, calls, userStateRef } = harness({
    authOutcome: { ok: true, serverRevoked: true },
    liveOwner: 'account-b',
  });
  await handler();
  assert.ok(calls.includes('cancel-reset'));
  assert.ok(calls.includes('boundary:false'));
  assert.ok(!calls.includes('install-fresh'), 'the newer session owns the device');
  assert.ok(!calls.includes('clear-rep'));
  assert.strictEqual(userStateRef.current.marker, 'account-a-state');
});

test('a serial sign-out with no newer owner still installs the signed-out state', async () => {
  const { handler, calls } = harness({
    authOutcome: { ok: true, serverRevoked: true },
    liveOwner: null,
  });
  await handler();
  assert.ok(calls.includes('clear-rep'));
  assert.ok(calls.includes('complete-reset'));
  assert.ok(calls.includes('install-fresh'));
  assert.ok(calls.includes('boundary:false'));
  assert.ok(!calls.includes('cancel-reset'), 'a committed sign-out does not cancel its own reset');
});

test('a terminal local-cleanup failure keeps the boundary locked and never installs fresh state', async () => {
  const { handler, calls, userStateRef } = harness({
    authOutcome: { ok: true, serverRevoked: true },
    liveOwner: null,
    failComplete: true,
  });
  await handler();
  assert.ok(calls.includes('boundary:true'), 'the boundary starts locked');
  assert.ok(!calls.includes('boundary:false'), 'a terminal failure must not unlock queued auth callbacks');
  assert.ok(!calls.includes('install-fresh'), 'the signed-out state is not published');
  assert.ok(calls.includes('alert:Local data needs attention'), 'the user is directed to support');
  assert.strictEqual(userStateRef.current.marker, 'account-a-state', 'in-memory data is retained for support');
});

test('a superseded sign-out whose reset cannot be cancelled keeps the boundary locked', async () => {
  const { handler, calls, userStateRef } = harness({
    authOutcome: { ok: false, superseded: true, message: 'Another sign-in attempt is still finishing. Try signing out again.' },
    liveOwner: 'account-b',
    failCancelReset: true,
  });
  await handler();
  assert.ok(calls.includes('cancel-reset'), 'the reset cancellation is attempted');
  assert.ok(!calls.includes('boundary:false'), 'a failed cancel must not unlock the newer adoption');
  assert.ok(!calls.includes('install-fresh'), 'the signed-out state is not published');
  assert.ok(calls.includes('alert:Local data needs attention'), 'the user is directed to support');
  assert.strictEqual(userStateRef.current.marker, 'account-a-state');
});

test('a newer observed auth owner supersedes sign-out even when the live lookup still returns the old owner', async () => {
  const { handler, calls } = harness({
    authOutcome: { ok: false, superseded: true, message: 'Another sign-in attempt is still finishing. Try signing out again.' },
    liveOwner: 'account-a',
    observedOwner: 'account-b',
  });
  await handler();
  assert.ok(calls.includes('cancel-reset'), 'the signed-out reset is cancelled');
  assert.ok(calls.includes('boundary:false'), 'the boundary is released for the observed newer owner');
  assert.ok(!calls.includes('install-fresh'), 'the signed-out state is not published');
  assert.ok(!calls.some(call => call.startsWith('alert:')), 'the newer owner is not reported as a failure');
});

test('a superseded sign-out with no newer owner restores the rep and unlocks for retry', async () => {
  const { handler, calls } = harness({
    authOutcome: { ok: false, superseded: true, message: 'Another sign-in attempt is still finishing. Try signing out again.' },
    liveOwner: null,
  });
  await handler();
  assert.ok(calls.includes('restore-rep'), 'the old rep is restored for a failed competing attempt');
  assert.ok(calls.includes('boundary:false'), 'the boundary is released so the user can retry');
  assert.ok(calls.includes('alert:Sign-out failed'), 'the user receives the retryable failure');
});


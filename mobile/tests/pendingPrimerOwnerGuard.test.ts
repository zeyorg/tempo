// A first-rep primer is queued while the celebration is on screen. A queued primer must not
// show for an account other than the one that earned it. Runs the real callbacks extracted from
// AppRoot.tsx against synthetic owner state. Not a mounted React or native check.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const ts = require('typescript');
const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
const source = ts.createSourceFile('AppRoot.tsx', appRoot, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

let queueCallback: any;
let dismissCallback: any;
function findCallbacks(node: any) {
  if (ts.isCallExpression(node) && node.expression.getText(source) === 'checkNotificationPermissionGranted().then') {
    const callback = node.arguments[0];
    if (callback?.parameters?.[0]?.name.getText(source) === 'alreadyGranted') queueCallback = callback;
  }
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleCelebrationDismiss' && ts.isCallExpression(node.initializer)) {
    dismissCallback = node.initializer.arguments[0];
  }
  ts.forEachChild(node, findCallbacks);
}
findCallbacks(source);
assert.ok(queueCallback, 'first-rep permission callback exists');
assert.ok(dismissCallback, 'celebration dismiss callback exists');

function bind(node: any, scope: Record<string, unknown>) {
  const code = ts.transpileModule(`return (${node.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  return Function(...Object.keys(scope), code)(...Object.values(scope));
}

// One app session. Refs are shared objects, so an owner change made between queueing and
// dismissal is visible to both callbacks. React syncs the flag ref after the queued state commits.
function session(owner: string) {
  const ownerIdRef = { current: owner as string | null };
  const notificationEnabledRequestGenerationRef = { current: 0 };
  const authenticatedOwnerIdRef = { current: owner as string | null };
  const userStateRef = { current: { preferences: {} as Record<string, unknown>, sessions: [] as unknown[] } };
  const notifPrimerPendingRef = { current: false };
  const notifPrimerPendingOwnerRef = { current: (): boolean => false };
  const celebrationOverlayActiveRef = { current: true };
  let boundaryInProgress = false;
  let primerQueued = false;
  let ratingCalls = 0;
  const primerShown: boolean[] = [];
  const setPrimerQueued = (value: boolean) => { primerQueued = value; };
  const setPrimerShown = (value: boolean) => { primerShown.push(value); };
  const queueScope = {
    isCurrentOperation: () => true,
    userStateRef,
    setUserState: () => {},
    applyReminderReconciliation: () => Promise.resolve(),
    Platform: { OS: 'ios' },
    celebrationOverlayActiveRef,
    setNotifPrimerPending: setPrimerQueued,
    setShowNotificationPrimer: setPrimerShown,
    notifPrimerPendingOwnerRef,
    ownerIdRef,
    authenticatedOwnerIdRef,
    isAccountBoundaryInProgress: () => boundaryInProgress,
  };
  const dismissScope = {
    celebration: { outcome: 'clean' },
    setCelebration: () => {},
    pendingChallengeCelebration: null,
    setPendingChallengeCelebration: () => {},
    fireHaptic: () => {},
    playSound: () => {},
    userStateRef,
    notifPrimerPendingRef,
    notifPrimerPendingOwnerRef,
    setNotifPrimerPending: setPrimerQueued,
    setShowNotificationPrimer: setPrimerShown,
    levelUp: null,
    setLevelUpPhase: () => {},
    fireRatingPromptIfPending: () => { ratingCalls++; },
  };
  return {
    ownerIdRef,
    authenticatedOwnerIdRef,
    userStateRef,
    setBoundary: (active: boolean) => { boundaryInProgress = active; },
    queue() {
      bind(queueCallback, { ...queueScope, expectedOwnerId: ownerIdRef.current, requestGeneration: notificationEnabledRequestGenerationRef.current, notificationEnabledRequestGenerationRef })(false);
      notifPrimerPendingRef.current = primerQueued;
    },
    dismiss() {
      bind(dismissCallback, dismissScope)();
    },
    primerShown: () => primerShown,
    ratingCalls: () => ratingCalls,
    primerQueued: () => primerQueued,
  };
}

test('a queued primer is dropped when the owner id changes before the celebration dismisses', () => {
  const app = session('a');
  app.queue();
  app.ownerIdRef.current = 'b';
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [], 'the primer must not show for the next account');
  assert.equal(app.primerQueued(), false, 'the stale queued flag is cleared');
  assert.equal(app.ratingCalls(), 1, 'dismissal follows the no-primer path, so the rating is still decided');
});

test('a queued primer is dropped when only the authenticated owner changes before dismissal', () => {
  const app = session('a');
  app.queue();
  app.authenticatedOwnerIdRef.current = 'b';
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), []);
  assert.equal(app.primerQueued(), false);
  assert.equal(app.ratingCalls(), 1);
});

test('a queued primer is dropped while an account boundary is in progress at dismissal', () => {
  const app = session('a');
  app.queue();
  app.setBoundary(true);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), []);
  assert.equal(app.primerQueued(), false);
  assert.equal(app.ratingCalls(), 1);
});

test('a queued primer still shows for the same account, and the rating waits for the primer', () => {
  const app = session('a');
  app.queue();
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
  assert.equal(app.primerQueued(), false);
  assert.equal(app.ratingCalls(), 0);
});

test('a queued primer still shows for the same account after an unrelated preference edit', () => {
  const app = session('a');
  app.queue();
  app.userStateRef.current = { preferences: { soundEnabled: false }, sessions: [{ id: 'later' }] };
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
  assert.equal(app.ratingCalls(), 0);
});

test('a primer queued by the next account shows for that account', () => {
  const app = session('a');
  app.queue();
  app.ownerIdRef.current = 'b';
  app.authenticatedOwnerIdRef.current = 'b';
  app.queue();
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
  assert.equal(app.ratingCalls(), 0);
});

test('a same-account boundary that finishes before dismissal keeps the queued primer', () => {
  const app = session('a');
  app.queue();
  app.setBoundary(true);
  app.setBoundary(false);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
});

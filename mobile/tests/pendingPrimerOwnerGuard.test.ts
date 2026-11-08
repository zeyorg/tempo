// A first-rep primer is queued while the celebration is on screen. A queued primer must not
// show for an account other than the one that earned it, and the celebration it was queued
// behind must not complete for that other account either. Runs the real callbacks extracted
// from AppRoot.tsx against synthetic owner state. Not a mounted React or native check.
//
// TEM-330: dismissal and completion are bound to the celebration's owner + receipt, so the
// stale paths below now stop at the owner fence instead of falling through to the rating tail.
import fs from 'fs';
import path from 'path';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const ts = require('typescript');
const { canPresentCelebration, isCelebrationReceiptCurrent } = require('../src/shared/lib/celebrationOwnership');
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
  let receiptSequence = 0;
  const nextCelebrationReceipt = (sessionId: string | null) => ({
    id: ++receiptSequence,
    ownerId: ownerIdRef.current,
    authenticatedOwnerId: ownerIdRef.current,
    sessionId,
  });
  let celebration: any = null;
  let levelUp: any = null;
  let pendingChallengeCelebration: any = null;
  const phaseChanges: string[] = [];
  const makeReceipt = (id: number) => ({ id, ownerId: ownerIdRef.current, authenticatedOwnerId: ownerIdRef.current, sessionId: 'rep-1' });
  const celebrate = () => {
    celebration = { receipt: nextCelebrationReceipt('rep-1'), outcome: 'completed' };
    levelUp = null;
    pendingChallengeCelebration = null;
  };
  celebrate();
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
  return {
    ownerIdRef,
    authenticatedOwnerIdRef,
    userStateRef,
    setBoundary: (active: boolean) => { boundaryInProgress = active; },
    signInAs(nextOwner: string | null) {
      ownerIdRef.current = nextOwner;
      authenticatedOwnerIdRef.current = nextOwner;
    },
    celebrate,
    setLevelUp: (receiptId: number) => { levelUp = { payload: {}, receipt: makeReceipt(receiptId) }; },
    setPendingChallenge: (receiptId: number) => { pendingChallengeCelebration = { name: 'Challenge', receipt: makeReceipt(receiptId) }; },
    phaseChanges: () => phaseChanges,
    levelUpState: () => levelUp,
    pendingChallengeState: () => pendingChallengeCelebration,
    celebrationReceiptId: () => celebration?.receipt.id ?? null,
    celebrationOutcome: () => celebration?.outcome ?? null,
    queue() {
      bind(queueCallback, { ...queueScope, expectedOwnerId: ownerIdRef.current, requestGeneration: notificationEnabledRequestGenerationRef.current, notificationEnabledRequestGenerationRef })(false);
      notifPrimerPendingRef.current = primerQueued;
    },
    dismiss(receiptId?: number) {
      bind(dismissCallback, {
        celebration,
        setCelebration: (next: any) => { celebration = typeof next === 'function' ? next(celebration) : next; },
        pendingChallengeCelebration,
        setPendingChallengeCelebration: (next: any) => { pendingChallengeCelebration = next; },
        fireHaptic: () => {},
        playSound: () => {},
        userStateRef,
        notifPrimerPendingRef,
        notifPrimerPendingOwnerRef,
        setNotifPrimerPending: setPrimerQueued,
        setShowNotificationPrimer: setPrimerShown,
        levelUp,
        setLevelUp: (next: any) => { levelUp = typeof next === 'function' ? next(levelUp) : next; },
        setLevelUpPhase: (phase: string) => { phaseChanges.push(phase); },
        requestQueuedAppStoreRating: () => { ratingCalls++; },
        nextCelebrationReceipt,
        ownerIdRef,
        authenticatedOwnerIdRef,
        isAccountBoundaryInProgress: () => boundaryInProgress,
        readCelebrationOwnerState: () => ({
          ownerId: ownerIdRef.current,
          authenticatedOwnerId: authenticatedOwnerIdRef.current,
          boundaryInProgress,
        }),
        isCelebrationReceiptCurrent,
        canPresentCelebration,
      })(receiptId ?? celebration?.receipt.id);
    },
    primerShown: () => primerShown,
    ratingCalls: () => ratingCalls,
    primerQueued: () => primerQueued,
  };
}

test('a queued primer is dropped when the owner id changes before the celebration dismisses', () => {
  const app = session('a');
  app.queue();
  app.signInAs('b');
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [], 'the primer must not show for the next account');
  assert.equal(app.ratingCalls(), 0, 'a stale celebration never reaches the rating tail');
});

test('a queued primer is dropped when only the authenticated owner changes before dismissal', () => {
  const app = session('a');
  app.queue();
  app.authenticatedOwnerIdRef.current = 'b';
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), []);
  assert.equal(app.ratingCalls(), 0);
});

test('a queued primer is held while an account boundary is in progress at dismissal', () => {
  const app = session('a');
  app.queue();
  app.setBoundary(true);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [], 'nothing completes mid-boundary');
  assert.equal(app.ratingCalls(), 0);
});

test('a failed boundary that rolls back does not stall the celebration or its primer', () => {
  const app = session('a');
  app.queue();
  app.setBoundary(true);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), []);
  // The boundary fails and rolls back to the same owner, so the celebration can finish.
  app.setBoundary(false);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
  assert.equal(app.ratingCalls(), 0);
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
  app.signInAs('b');
  app.celebrate();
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

test('a stale receipt id cannot dismiss the celebration that replaced it', () => {
  const app = session('a');
  const staleReceiptId = 1;
  app.celebrate();
  app.queue();
  app.dismiss(staleReceiptId);
  assert.deepStrictEqual(app.primerShown(), [], 'the superseded callback did nothing');
  assert.equal(app.ratingCalls(), 0);
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true], 'the live receipt still dismisses');
});

test('a level-up queued by the dismissed moment starts its glow', () => {
  const app = session('a');
  app.setLevelUp(app.celebrationReceiptId());
  app.dismiss();
  assert.deepStrictEqual(app.phaseChanges(), ['glow']);
  assert.equal(app.ratingCalls(), 0, 'the rating waits for the level-up sequence');
});

test('a level-up from an earlier moment is cleared, never started', () => {
  const app = session('a');
  const staleReceiptId = app.celebrationReceiptId() + 99;
  app.setLevelUp(staleReceiptId);
  app.dismiss();
  assert.ok(!app.phaseChanges().includes('glow'), 'the old reward does not surface on this rep');
  assert.deepStrictEqual(app.phaseChanges(), ['none'], 'the stale phase is reset');
  assert.equal(app.levelUpState(), null, 'the stale level-up is discarded');
  assert.equal(app.ratingCalls(), 1, 'the dismissal still reaches the rating tail');
});

test('a challenge queued for a different moment is discarded instead of surfaced', () => {
  const app = session('a');
  const staleReceiptId = app.celebrationReceiptId() + 99;
  app.setPendingChallenge(staleReceiptId);
  app.dismiss();
  assert.equal(app.pendingChallengeState(), null, 'the foreign follow-up is cleared');
  assert.equal(app.celebrationReceiptId(), null, 'no challenge celebration is mounted');
  assert.equal(app.ratingCalls(), 1);
});

test('a challenge queued for the dismissed moment is shown next, and the rating waits', () => {
  const app = session('a');
  const momentReceiptId = app.celebrationReceiptId();
  app.setPendingChallenge(momentReceiptId);
  app.dismiss();
  assert.equal(app.pendingChallengeState(), null, 'the queue drains exactly once');
  assert.equal(app.celebrationOutcome(), 'challenge', 'the follow-up mounts as its own moment');
  assert.notEqual(app.celebrationReceiptId(), momentReceiptId, 'the follow-up gets a fresh receipt');
  assert.equal(app.ratingCalls(), 0, 'the rating waits for the follow-up');
});

test('a primer queued for this rep takes its turn and clears the level-up it displaced', () => {
  // Pre-existing sequencing: the primer wins over the level-up. The trade-off is
  // now explicit and tested instead of leaving the level-up to resurface later.
  const app = session('a');
  app.setLevelUp(app.celebrationReceiptId());
  app.queue();
  app.dismiss();
  assert.deepStrictEqual(app.primerShown(), [true]);
  assert.ok(!app.phaseChanges().includes('glow'), 'the displaced level-up does not run');
  assert.equal(app.levelUpState(), null, 'and it cannot resurface on a later rep');
  assert.equal(app.ratingCalls(), 0, 'the rating waits for the primer');
});

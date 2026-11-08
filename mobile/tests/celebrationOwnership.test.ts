// TEM-330: celebration visibility, dismissal and completion are bound to a
// verified owner and a per-moment receipt. These tests run the pure lifecycle
// rules that AppRoot applies, including the owner transitions that the rejected
// candidates got wrong. They are not a mounted React or device check.
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const {
  canPresentCelebration,
  isCelebrationReceiptCurrent,
  isSameCelebrationOwner,
  isVerifiedCelebrationOwner,
  resolveCelebrationReceipt,
  settleCelebrationMoments,
} = require('../src/shared/lib/celebrationOwnership');

const receipt = (id: number, ownerId: string | null, sessionId: string | null = 'rep-1', authenticatedOwnerId: string | null = ownerId) => ({
  id,
  ownerId,
  authenticatedOwnerId,
  sessionId,
});

const ownerState = (ownerId: string | null, overrides: Record<string, unknown> = {}) => ({
  ownerId,
  authenticatedOwnerId: ownerId,
  boundaryInProgress: false,
  ...overrides,
});

test('celebration: only the owner that earned it can present it', () => {
  const earnedByA = receipt(1, 'a');
  assert.equal(canPresentCelebration(earnedByA, ownerState('a')), true);
  assert.equal(canPresentCelebration(earnedByA, ownerState('b')), false, 'B never sees A\'s glow');
  assert.equal(canPresentCelebration(earnedByA, ownerState('a', { authenticatedOwnerId: 'b' })), false,
    'a half-switched identity is not the earning owner');
});

test('celebration: a boundary holds the celebration instead of presenting or discarding it', () => {
  const earnedByA = receipt(1, 'a');
  assert.equal(canPresentCelebration(earnedByA, ownerState('a', { boundaryInProgress: true })), false);
  // Holding is not deleting: once the boundary settles back to A, the same
  // receipt is presentable again (the failed-sign-out rollback case).
  const settled = ownerState('a');
  assert.equal(resolveCelebrationReceipt(earnedByA, settled, true), earnedByA);
  assert.equal(canPresentCelebration(earnedByA, settled), true);
});

test('celebration: a legacy cache presents only its own signed-out moment', () => {
  const legacyMoment = receipt(1, 'legacy-unknown', 'rep-1', null);
  const signedOut = ownerState('legacy-unknown', { authenticatedOwnerId: null });
  assert.equal(isVerifiedCelebrationOwner(signedOut), true, 'the local-only cache is settled while signed out');
  assert.equal(canPresentCelebration(legacyMoment, signedOut), true, 'a rep earned in this state still celebrates');
  assert.equal(canPresentCelebration(legacyMoment, ownerState('legacy-unknown', { authenticatedOwnerId: 'a' })), false,
    'a legacy cache observed with a signed-in identity is transitional');
  assert.equal(resolveCelebrationReceipt(legacyMoment, signedOut, true), legacyMoment);
  assert.equal(resolveCelebrationReceipt(legacyMoment, ownerState('a'), true), null,
    'a signed-in receipt never follows a different owner');
});

test('celebration: a half-switched owner pair is never verified, even if both sides agree', () => {
  assert.equal(isVerifiedCelebrationOwner({ ownerId: 'a', authenticatedOwnerId: null }), false,
    'a minted A/null pair is a transient auth observation, not a settled owner');
  assert.equal(isVerifiedCelebrationOwner({ ownerId: 'a', authenticatedOwnerId: 'b' }), false,
    'a cache owner observed with another session is not settled');
  assert.equal(canPresentCelebration(receipt(1, 'a', 'rep-1', null), ownerState('a', { authenticatedOwnerId: null })), false);
  assert.equal(canPresentCelebration(receipt(1, 'a', 'rep-1', 'b'), ownerState('a', { authenticatedOwnerId: 'b' })), false);
  assert.equal(isVerifiedCelebrationOwner({ ownerId: null, authenticatedOwnerId: null }), true,
    'the explicit guest pair is settled');
});

test('celebration: a transient auth observation at mint time does not lose the moment after rollback', () => {
  // Minted from the durable cache owner, so a save during an auth event is still A/A.
  const earnedByA = receipt(8, 'a');
  const transient = ownerState('a', { authenticatedOwnerId: null });
  assert.equal(canPresentCelebration(earnedByA, transient), false, 'hidden while the identity is unsettled');
  assert.equal(resolveCelebrationReceipt(earnedByA, transient, true), earnedByA, 'the receipt is held, not repaired into A/null');
  const rolledBack = ownerState('a');
  assert.equal(canPresentCelebration(earnedByA, rolledBack), true, 'the rollback re-presents the same moment');
});

test('celebration: a signed-in receipt never follows a different owner even if the rep is present', () => {
  const earnedByA = receipt(3, 'a');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState('b'), true), null,
    'B must not complete A\'s moment just because a matching rep id exists');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState(null, { authenticatedOwnerId: 'b' }), true), null,
    'an unsettled cache owner with an observed B session is not a guest adoption');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState('b'), false), null);
});

test('celebration: guest adoption rebinds the receipt to the adopting owner when the rep survived', () => {
  const guestMoment = receipt(7, null, 'rep-1', null);
  const adopted = resolveCelebrationReceipt(guestMoment, ownerState('b'), true);
  assert.ok(adopted);
  assert.equal(adopted.id, 7, 'the moment keeps its identity');
  assert.equal(adopted.sessionId, 'rep-1', 'the moment keeps the rep it belongs to');
  assert.equal(adopted.ownerId, 'b');
  assert.equal(adopted.authenticatedOwnerId, 'b');
  assert.equal(canPresentCelebration(adopted, ownerState('b')), true);
});

test('celebration: an account replacement that dropped the rep discards the previous owner\'s moment', () => {
  const earnedByA = receipt(3, 'a');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState('b'), false), null,
    'B must not inherit A\'s celebration when B\'s state replaced it');
  const signedOut = resolveCelebrationReceipt(earnedByA, ownerState(null), false);
  assert.equal(signedOut, null, 'a successful sign-out discards the account\'s celebration');
});

test('celebration: the same cache owner keeps its receipt through a transient signed-out observation', () => {
  const earnedByA = receipt(4, 'a');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState('a', { authenticatedOwnerId: null }), false), earnedByA,
    'the receipt stays bound to the earning identity so a rollback can re-present it');
  assert.equal(canPresentCelebration(earnedByA, ownerState('a', { authenticatedOwnerId: null })), false,
    'the half-switched identity still hides it');
  assert.equal(resolveCelebrationReceipt(earnedByA, ownerState('a'), false), earnedByA);
});

test('celebration: a later owner\'s moment is independent of the earlier receipt', () => {
  const earnedByA = receipt(5, 'a');
  const earnedByB = receipt(6, 'b');
  assert.equal(isCelebrationReceiptCurrent(5, earnedByA.id), true);
  assert.equal(isCelebrationReceiptCurrent(5, earnedByB.id), false, 'A\'s callback cannot complete B\'s moment');
  assert.equal(canPresentCelebration(earnedByA, ownerState('b')), false);
  assert.equal(canPresentCelebration(earnedByB, ownerState('b')), true);
});

test('celebration: same-owner matching requires both cache and auth owner', () => {
  assert.equal(isSameCelebrationOwner(receipt(1, 'a'), ownerState('a')), true);
  assert.equal(isSameCelebrationOwner(receipt(1, 'a'), ownerState('a', { authenticatedOwnerId: null })), false);
  assert.equal(isSameCelebrationOwner(receipt(1, null), ownerState(null)), true, 'guest is an explicit owner');
});

test('celebration lifecycle: guest signs in during the glow, then dismisses for the adopted owner', () => {
  let moment = receipt(1, null, 'rep-1', null);
  let current = ownerState(null);
  assert.equal(canPresentCelebration(moment, current), true);

  // A sign-in boundary runs; the glow is held, never shown to the incoming account.
  current = ownerState('b', { boundaryInProgress: true });
  assert.equal(canPresentCelebration(moment, current), false);

  // Adoption commits with the guest's rep intact.
  current = ownerState('b');
  const resolved = resolveCelebrationReceipt(moment, current, true);
  assert.ok(resolved);
  moment = resolved;
  assert.equal(canPresentCelebration(moment, current), true);
  assert.equal(isCelebrationReceiptCurrent(1, moment.id), true);
});

test('celebration lifecycle: failed sign-out rollback re-presents the same moment and dismissal proceeds', () => {
  const moment = receipt(2, 'a', 'rep-1');
  let current = ownerState('a');
  assert.equal(canPresentCelebration(moment, current), true);

  current = ownerState('a', { boundaryInProgress: true });
  assert.equal(canPresentCelebration(moment, current), false, 'held, not dismissed mid-boundary');

  // The sign-out failed and the account rolled back. No new moment was minted.
  current = ownerState('a');
  assert.equal(canPresentCelebration(moment, current), true, 'the celebration resumes instead of stalling');
  assert.equal(isCelebrationReceiptCurrent(moment.id, moment.id), true);
});

test('celebration settlement: one unresolvable receipt discards the whole moment', () => {
  const rep = receipt(1, 'a', 'rep-1');
  const challenge = receipt(2, 'a', 'rep-2');
  const settle = settleCelebrationMoments([rep, challenge], ownerState('a'), () => true);
  assert.deepStrictEqual(settle, { status: 'keep' });

  const replaced = settleCelebrationMoments([rep, challenge], ownerState('b'), () => false);
  assert.deepStrictEqual(replaced, { status: 'discard' },
    'half a moment is never shown to the new owner');
});

test('celebration settlement: a guest moment rebinds every receipt of the moment', () => {
  const rep = receipt(1, null, 'rep-1', null);
  const levelUp = receipt(2, null, 'rep-1', null);
  const settle = settleCelebrationMoments([rep, levelUp], ownerState('b'), () => true);
  assert.equal(settle.status, 'rebind');
  if (settle.status !== 'rebind') return;
  assert.deepStrictEqual(settle.receipts.get(1), { ...rep, ownerId: 'b', authenticatedOwnerId: 'b' });
  assert.deepStrictEqual(settle.receipts.get(2), { ...levelUp, ownerId: 'b', authenticatedOwnerId: 'b' });
});

test('celebration settlement: a boundary holds every decision, and an empty set is a no-op', () => {
  const moment = receipt(1, 'a', 'rep-1');
  assert.deepStrictEqual(
    settleCelebrationMoments([moment], ownerState('a', { boundaryInProgress: true }), () => true),
    { status: 'keep' },
    'the caller can rely on the pure rule, not only its own early return',
  );
  // A foreign guest receipt mid-boundary is held, not discarded: the boundary has
  // not committed either owner yet.
  const guestMoment = receipt(2, null, 'rep-2', null);
  assert.deepStrictEqual(
    settleCelebrationMoments([guestMoment], ownerState('b', { boundaryInProgress: true }), () => true),
    { status: 'keep' },
  );
  assert.deepStrictEqual(settleCelebrationMoments([], ownerState('a'), () => true), { status: 'keep' });
});

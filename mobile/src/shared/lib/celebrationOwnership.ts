import type { CacheOwner } from '../../storage/userStateStore';

/**
 * The two identities Tempo treats as one account: the durable cache owner and the
 * observed auth owner. Both must agree for a celebration to be presented.
 */
export interface CelebrationOwner {
  ownerId: CacheOwner;
  authenticatedOwnerId: string | null;
}

/**
 * One earned celebration.
 *
 * `id` is minted for every payload, so a timer, press or async callback captured
 * for an older celebration can never dismiss or complete a newer one. `sessionId`
 * links the moment back to the durable rep that earned it, which is what lets the
 * receipt follow that rep through a guest adoption.
 */
export interface CelebrationReceipt extends CelebrationOwner {
  id: number;
  sessionId: string | null;
}

export interface CelebrationOwnerState extends CelebrationOwner {
  /** True while a sign-in, sign-out or adoption owns local state. */
  boundaryInProgress: boolean;
}

export function isSameCelebrationOwner(a: CelebrationOwner, b: CelebrationOwner): boolean {
  return a.ownerId === b.ownerId && a.authenticatedOwnerId === b.authenticatedOwnerId;
}

/**
 * A verified owner is a settled pair: the cache owner and the observed auth owner
 * are the same account, or the cache is explicitly local-only and signed out. That
 * includes the legacy-unknown cache, which the app still lets a signed-out user
 * train in -- its rep was earned in this session, so its own celebration is safe
 * to show. A legacy cache observed with a signed-in identity is transitional and
 * presents nothing.
 *
 * Receipts are minted from the cache owner, so a verified receipt cannot encode a
 * half-switched pair even when the save happens during a transient auth event.
 */
export function isVerifiedCelebrationOwner(owner: CelebrationOwner): boolean {
  if (owner.ownerId === null || owner.ownerId === 'legacy-unknown') return owner.authenticatedOwnerId === null;
  return owner.authenticatedOwnerId === owner.ownerId;
}

/**
 * Visibility rule: only the owner that earned the celebration sees it, and never
 * while an account boundary is replacing local state. A boundary that fails and
 * rolls back clears the flag again, so the same celebration returns rather than
 * stalling behind a failed transition.
 */
export function canPresentCelebration(receipt: CelebrationReceipt, current: CelebrationOwnerState): boolean {
  return !current.boundaryInProgress
    && isVerifiedCelebrationOwner(receipt)
    && isSameCelebrationOwner(receipt, current);
}

/**
 * After a boundary settles, decide what the receipt now belongs to.
 *
 * - Same cache owner: keep it. The cache owner only changes on a committed
 *   adoption or reset, so a differing auth owner is a transitional session
 *   observation; keeping the receipt lets a rolled-back boundary present it again.
 * - A guest receipt may follow an adopted owner when the earned rep survived.
 *   A receipt earned by a signed-in owner never follows another owner, even if a
 *   session with that id happens to be present in the new owner's state.
 * - Otherwise: the moment belonged to an owner that is gone, so discard it.
 */
export function resolveCelebrationReceipt(
  receipt: CelebrationReceipt,
  current: CelebrationOwnerState,
  repStillExists: boolean,
): CelebrationReceipt | null {
  // Same cache owner: keep it. Covers the legacy-unknown local-only cache too --
  // its receipt is bound to the cache the rep was earned in.
  if (receipt.ownerId === current.ownerId) return receipt;
  if (current.ownerId === 'legacy-unknown') return null;
  if (current.boundaryInProgress) return receipt;
  if (receipt.ownerId !== null || receipt.authenticatedOwnerId !== null) return null;
  if (!repStillExists) return null;
  // The adoption has not committed yet (cache owner still guest) or the observed
  // auth is not the adopted owner; hold the guest receipt until it settles.
  if (current.ownerId === null || current.authenticatedOwnerId !== current.ownerId) return receipt;
  return {
    ...receipt,
    ownerId: current.ownerId,
    authenticatedOwnerId: current.ownerId,
  };
}

/** True when a captured callback still refers to the celebration on screen. */
export function isCelebrationReceiptCurrent(receiptId: number, currentReceiptId: number | null): boolean {
  return currentReceiptId !== null && receiptId === currentReceiptId;
}

export type CelebrationSettlement =
  | { status: 'keep' }
  | { status: 'discard' }
  | { status: 'rebind'; receipts: Map<number, CelebrationReceipt> };

/**
 * Settle every receipt that belongs to the moment currently on screen.
 *
 * One unresolvable receipt discards the whole moment (the rep celebration, its
 * queued level-up and its queued challenge follow-up are one earned moment), so
 * half a moment can never be shown to a later owner. A boundary in progress
 * holds the decision.
 */
export function settleCelebrationMoments(
  receipts: CelebrationReceipt[],
  current: CelebrationOwnerState,
  repStillExists: (sessionId: string | null) => boolean,
): CelebrationSettlement {
  if (receipts.length === 0) return { status: 'keep' };
  const resolved = new Map<number, CelebrationReceipt>();
  for (const receipt of receipts) {
    if (resolved.has(receipt.id)) continue;
    // A boundary in progress makes resolveCelebrationReceipt hold the receipt.
    const next = resolveCelebrationReceipt(receipt, current, repStillExists(receipt.sessionId));
    if (!next) return { status: 'discard' };
    resolved.set(receipt.id, next);
  }
  const rebound = receipts.some(receipt => resolved.get(receipt.id) !== receipt);
  return rebound ? { status: 'rebind', receipts: resolved } : { status: 'keep' };
}

import type { PendingRatingRequest } from '../types';
import type { CelebrationOwner, CelebrationOwnerState } from './celebrationOwnership';
import { isSameCelebrationOwner, isVerifiedCelebrationOwner } from './celebrationOwnership';

/** Rating intent transitions need the owner pair plus the boundary flag. */
export type RatingIntentTransitionState = CelebrationOwnerState;

export interface RatingIntentOwnerState extends RatingIntentTransitionState {
  /** False until the auth identity has resolved for this launch. */
  authIdentityResolved: boolean;
}

/**
 * The cache owner is the durable authority. Deriving the observed identity from
 * it keeps a receipt internally consistent even when the save happens during a
 * transient auth event, instead of minting a half-switched `A/null` or `A/B` pair.
 */
export function ownerPairForCacheOwner(ownerId: string | null): CelebrationOwner {
  // A legacy-unknown cache is only presentable/trainable as an explicitly
  // signed-out local owner, so its pair carries no observed identity.
  return { ownerId, authenticatedOwnerId: ownerId === 'legacy-unknown' ? null : ownerId };
}

/**
 * The review intent is committed inside the same durable state write as the
 * qualifying rep, so a confirmed rep always carries its own retry intent and an
 * unconfirmed rep never leaves one behind.
 */
export function createPendingRatingRequest(
  owner: CelebrationOwner,
  sessionId: string,
  appVersion: string,
  queuedAt: number,
): PendingRatingRequest {
  return {
    ownerId: owner.ownerId,
    authenticatedOwnerId: owner.authenticatedOwnerId,
    sessionId,
    appVersion,
    queuedAt,
  };
}

/**
 * The intent may only be spent by the account that earned it, and never while a
 * boundary is replacing local state. A null owner is the explicit guest owner.
 */
export function isPendingRatingOwnerCurrent(
  intent: PendingRatingRequest,
  current: RatingIntentOwnerState,
): boolean {
  if (current.boundaryInProgress || !current.authIdentityResolved) return false;
  if (!isVerifiedCelebrationOwner(intent) || !isVerifiedCelebrationOwner(current)) return false;
  return isSameCelebrationOwner(intent, current);
}

/**
 * Decide what the rep save should persist for the review intent.
 *
 * An intent owned by the saving account is kept (a retry from an earlier attempt
 * is never overwritten). A foreign intent is dropped instead of travelling into
 * this account's state, and only a qualifying rep creates a new intent.
 */
export function selectPendingRatingIntentForSave({
  existing,
  savedOwnerId,
  shouldQueue,
  sessionId,
  appVersion,
  now,
}: {
  existing: PendingRatingRequest | undefined;
  savedOwnerId: string | null;
  shouldQueue: boolean;
  sessionId: string;
  appVersion: string;
  now: number;
}): PendingRatingRequest | undefined {
  if (existing && existing.ownerId === savedOwnerId && isVerifiedCelebrationOwner(existing)) return existing;
  if (!shouldQueue) return undefined;
  return createPendingRatingRequest(ownerPairForCacheOwner(savedOwnerId), sessionId, appVersion, now);
}

export type RatingIntentResolution =
  | { status: 'keep' }
  | { status: 'rebind'; intent: PendingRatingRequest }
  | { status: 'clear' };

/**
 * Owner transition for a durable intent.
 *
 * - A boundary holds it; nothing is decided mid-transition.
 * - A missing rep means the qualifying moment is gone, so the intent is cleared
 *   (a history reset, an imported state, or a replaced account).
 * - Same cache owner: keep it. A differing auth owner is transitional; a
 *   rolled-back boundary must still be able to spend it.
 * - A guest intent may follow an adopted owner when the rep survived. An intent
 *   earned by a signed-in owner never follows another owner.
 * - A non-guest intent that no longer matches the cache owner is cleared rather
 *   than carried forward as a dead prompt that can never fire.
 */
export function resolvePendingRatingRequest(
  intent: PendingRatingRequest,
  current: RatingIntentTransitionState,
  sessionStillExists: boolean,
): RatingIntentResolution {
  if (current.boundaryInProgress) return { status: 'keep' };
  if (!sessionStillExists) return { status: 'clear' };
  if (intent.ownerId === current.ownerId) return { status: 'keep' };
  if (intent.ownerId !== null || intent.authenticatedOwnerId !== null) return { status: 'clear' };
  if (current.ownerId === null || current.authenticatedOwnerId !== current.ownerId) return { status: 'keep' };
  return {
    status: 'rebind',
    intent: {
      ...intent,
      ownerId: current.ownerId,
      authenticatedOwnerId: current.ownerId,
    },
  };
}

/**
 * An intent from a previous launch is retried on load. An intent queued in this
 * launch belongs to the celebration sequence, so the launch retry leaves it to
 * the dismissal path instead of firing the request early.
 *
 * After an ambiguous interruption the recorded product decision is to favour the
 * retry and accept a possible duplicate native request. A completed request is
 * not proof that iOS displayed a dialog.
 */
export function isRestartRatingRetry(intent: PendingRatingRequest, sessionStartedAt: number): boolean {
  return intent.queuedAt < sessionStartedAt;
}

/**
 * The launch retry only runs when this is a previous launch's intent, the launch
 * has settled, no rep is active, the rep still exists and the earning owner is
 * verified. Anything else leaves the intent for the celebration path or a later
 * launch.
 */
export function shouldRetryPendingRatingOnLaunch({
  intent,
  sessionStartedAt,
  owner,
  sessionStillExists,
  introFinished,
  activeSession,
}: {
  intent: PendingRatingRequest;
  sessionStartedAt: number;
  owner: RatingIntentOwnerState;
  sessionStillExists: boolean;
  introFinished: boolean;
  activeSession: boolean;
}): boolean {
  if (!introFinished || activeSession) return false;
  if (!isRestartRatingRetry(intent, sessionStartedAt)) return false;
  if (!sessionStillExists) return false;
  return isPendingRatingOwnerCurrent(intent, owner);
}

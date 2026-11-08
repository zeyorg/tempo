import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { UserState } from '../shared/types';
import type { CacheOwner } from '../storage/userStateStore';
import { isSupabaseConfigured } from './client';
import {
  pushState,
  getSyncUserId,
  fetchAccountReconciliation,
  reconcileForegroundState,
  resolveForegroundState,
} from './sync';
import { mergeState } from './merge';
import { commitOwnerChangeAfterCleanup, isCurrentAuthorizedUser } from './cloudSyncAuthorization';
import type { CloudSyncAuthorization, CloudSyncStatus } from './cloudSyncAuthorization';

const PUSH_DEBOUNCE_MS = 1500;

/**
 * Background cloud sync, additive to AppRoot's local-first flow:
 *  - once after local load: pull cloud state and merge it into local
 *  - thereafter: debounce-push local state to the cloud on every change
 * No-op when Supabase isn't configured, so the app runs fine without env vars.
 *
 * `ownerIdRef` tracks which account the local cache currently belongs to
 * (TEM-243): if it disagrees with the signed-in user, the device has another
 * account's leftovers, so we adopt the cloud copy verbatim instead of
 * blending/pushing local data into an unrelated account. Every push below is
 * gated on `ownerIdRef` matching the live session — not just the initial
 * pull — because a sign-in whose own pull failed (offline/timeout) leaves
 * `ownerIdRef` unresolved, and an ungated push would otherwise send that
 * unverified data straight to whichever account is currently signed in.
 */
export function useCloudSync(
  userState: UserState,
  setUserState: React.Dispatch<React.SetStateAction<UserState>>,
  loading: boolean,
  ownerIdRef: React.MutableRefObject<CacheOwner>,
  cloudSyncAuthorization: CloudSyncAuthorization,
  // Fired only once reconciliation proves the local cache belongs to the
  // signed-in user, so the UI can reveal the account email alongside data whose
  // ownership is actually verified (and not before).
  onOwnershipVerified?: (userId: string) => void,
  onStatusChange?: (status: CloudSyncStatus) => void,
  // Fired when a verified, current reconciliation adopts a different account.
  // Receives the adopted remote state -- for a different owner the adoption is
  // wholesale, so this is the committed state. Owner cleanup receives the
  // commit callback so state is adopted inside its final synchronous success
  // path, not after another fallible owner check.
  onDifferentAccountAdopted?: (nextState: UserState) => void,
  onAccountOwnerChanging?: (userId: string, commit: () => boolean, nextState: UserState) => void | Promise<void>,
) {
  const pullStartedRef = useRef(false);
  // Gates all pushes until the first pull has settled, so a fresh device can't
  // push empty/default local state over real cloud data before the merge runs.
  const initialPullSettledRef = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const foregroundReconcileInFlightRef = useRef(false);
  const statusOperationRef = useRef(0);
  const beginStatusOperation = useCallback(() => {
    const operation = ++statusOperationRef.current;
    onStatusChange?.({ kind: 'syncing' });
    return operation;
  }, [onStatusChange]);
  const finishStatusOperation = useCallback((operation: number, status: CloudSyncStatus) => {
    if (statusOperationRef.current === operation) onStatusChange?.(status);
  }, [onStatusChange]);

  // Pull + merge once, after the local state has loaded.
  useEffect(() => {
    if (loading || pullStartedRef.current || !isSupabaseConfigured) return;
    pullStartedRef.current = true;
    const reconciliationRevision = cloudSyncAuthorization.captureRevision();
    const statusOperation = beginStatusOperation();
    let grantedRevision: number | null = null;
    fetchAccountReconciliation(ownerIdRef.current)
      .then(async result => {
        if (!cloudSyncAuthorization.isCurrentRevision(reconciliationRevision)) return;
        if (!result.verified) {
          finishStatusOperation(statusOperation, { kind: 'idle' });
          return;
        }
        cloudSyncAuthorization.verify(result.userId);
        const { remote, userId, sameOwner } = result;
        const verifiedRevision = cloudSyncAuthorization.captureRevision();
        grantedRevision = verifiedRevision;
        const commitAdoption = () => {
          setUserState(prev => (sameOwner ? mergeState(prev, remote) : remote));
          ownerIdRef.current = userId;
          finishStatusOperation(statusOperation, { kind: 'synced' });
          if (!sameOwner) onDifferentAccountAdopted?.(remote);
        };
        if (ownerIdRef.current !== userId && onAccountOwnerChanging) {
          const committed = await commitOwnerChangeAfterCleanup(
            cloudSyncAuthorization,
            verifiedRevision,
            userId,
            getSyncUserId,
            commit => onAccountOwnerChanging(userId, commit, remote),
            commitAdoption,
          );
          if (!committed) return;
        } else {
          if (!await isCurrentAuthorizedUser(cloudSyncAuthorization, verifiedRevision, userId, getSyncUserId)) return;
          commitAdoption();
        }
        onOwnershipVerified?.(userId);
      })
      .catch(() => {
        console.warn('[tempo] cloud pull failed:');
        // Fail closed: write authorization granted to an unfinished adoption is revoked.
        if (grantedRevision !== null && cloudSyncAuthorization.isCurrentRevision(grantedRevision)) cloudSyncAuthorization.invalidate();
        finishStatusOperation(statusOperation, { kind: 'error' });
      })
      .finally(() => {
        initialPullSettledRef.current = true;
      });
  }, [
    beginStatusOperation,
    cloudSyncAuthorization,
    finishStatusOperation,
    loading,
    onAccountOwnerChanging,
    onDifferentAccountAdopted,
    onOwnershipVerified,
    ownerIdRef,
    setUserState,
  ]);

  // Debounced push on every local change (only after the initial pull settled,
  // and only when the local cache is verified to belong to the signed-in user).
  useEffect(() => {
    if (loading || !isSupabaseConfigured || !initialPullSettledRef.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    // userState belongs to the owner captured here. If the account changes before
    // the timer fires, skip the push rather than send this snapshot as the new account.
    const ownerAtSchedule = ownerIdRef.current;
    pushTimer.current = setTimeout(() => {
      if (foregroundReconcileInFlightRef.current) return;
      const statusOperation = beginStatusOperation();
      getSyncUserId().then(userId => {
        if (!userId || userId !== ownerAtSchedule || !cloudSyncAuthorization.isVerifiedFor(userId) || ownerIdRef.current !== userId) {
          finishStatusOperation(statusOperation, { kind: 'idle' });
          return;
        }
        pushState(userState, userId)
          .then(() => finishStatusOperation(statusOperation, { kind: 'synced' }))
          .catch(() => {
            console.warn('[tempo] cloud push failed:');
            finishStatusOperation(statusOperation, { kind: 'error' });
          });
      }).catch(() => {
        console.warn('[tempo] cloud push owner check failed:');
        finishStatusOperation(statusOperation, { kind: 'error' });
      });
    }, PUSH_DEBOUNCE_MS);
    return () => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
    };
  }, [
    beginStatusOperation,
    cloudSyncAuthorization,
    finishStatusOperation,
    loading,
    ownerIdRef,
    userState,
  ]);

  // On returning to the foreground: if the local cache is already verified for
  // the signed-in user, push (catches reps made offline that never triggered a
  // debounced push). Otherwise — e.g. a sign-in whose pull failed while
  // offline — retry the full reconciliation instead of pushing unverified data.
  useEffect(() => {
    if (loading || !isSupabaseConfigured) return;
    const sub = AppState.addEventListener('change', status => {
      if (
        status !== 'active' ||
        !initialPullSettledRef.current ||
        foregroundReconcileInFlightRef.current
      ) return;
      foregroundReconcileInFlightRef.current = true;
      const reconciliationRevision = cloudSyncAuthorization.captureRevision();
      const statusOperation = beginStatusOperation();
      let grantedRevision: number | null = null;
      reconcileForegroundState(ownerIdRef.current)
        .then(async result => {
          if (!cloudSyncAuthorization.isCurrentRevision(reconciliationRevision)) return;
          if (!result.verified) {
            finishStatusOperation(statusOperation, { kind: 'idle' });
            return;
          }
          cloudSyncAuthorization.verify(result.userId);
          const verifiedRevision = cloudSyncAuthorization.captureRevision();
          grantedRevision = verifiedRevision;
          const commitAdoption = () => {
            ownerIdRef.current = result.userId;
            setUserState(prev => resolveForegroundState(prev, result));
            finishStatusOperation(statusOperation, { kind: 'synced' });
            if (!result.sameOwner) onDifferentAccountAdopted?.(result.remote);
          };
          if (ownerIdRef.current !== result.userId && onAccountOwnerChanging) {
            const committed = await commitOwnerChangeAfterCleanup(
              cloudSyncAuthorization,
              verifiedRevision,
              result.userId,
              getSyncUserId,
              commit => onAccountOwnerChanging(result.userId, commit, result.remote),
              commitAdoption,
            );
            if (!committed) return;
          } else {
            if (!await isCurrentAuthorizedUser(cloudSyncAuthorization, verifiedRevision, result.userId, getSyncUserId)) return;
            commitAdoption();
          }
          onOwnershipVerified?.(result.userId);
        })
        .catch(() => {
          console.warn('[tempo] foreground reconcile failed:');
          // Fail closed: write authorization granted to an unfinished adoption is revoked.
          if (grantedRevision !== null && cloudSyncAuthorization.isCurrentRevision(grantedRevision)) cloudSyncAuthorization.invalidate();
          finishStatusOperation(statusOperation, { kind: 'error' });
        })
        .finally(() => {
          foregroundReconcileInFlightRef.current = false;
        });
    });
    return () => sub.remove();
  }, [
    beginStatusOperation,
    cloudSyncAuthorization,
    finishStatusOperation,
    loading,
    onAccountOwnerChanging,
    onDifferentAccountAdopted,
    onOwnershipVerified,
    ownerIdRef,
    setUserState,
  ]);
}

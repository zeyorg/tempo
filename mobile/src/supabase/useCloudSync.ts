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
  // Fired whenever EITHER reconciliation path below discovers the local
  // cache belongs to a DIFFERENT account (`!sameOwner`) and is about to
  // adopt the cloud copy verbatim -- i.e. an account-identity boundary, not
  // an ordinary same-account merge. Only fires after `result.verified` and
  // `isCurrentRevision` have both already been checked above, so it always
  // represents a verified, current, successful adoption -- never an error,
  // stale/superseded request, or unverified result. Lets the caller clear
  // ITS OWN stale account-scoped in-memory tracking (e.g. AppRoot's F-099
  // achievement-unlock baseline) AND treat this successful pull as that new
  // account's own observed authoritative sync, the same way AppRoot.tsx's
  // own handleSignedIn does for its equivalent !sameOwner branch. Called
  // BEFORE ownerIdRef/setUserState below so nothing can read the stale
  // tracking state against the new account's data.
  onDifferentAccountAdopted?: () => void,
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
    fetchAccountReconciliation(ownerIdRef.current)
      .then(result => {
        if (!cloudSyncAuthorization.isCurrentRevision(reconciliationRevision)) return;
        if (!result.verified) {
          finishStatusOperation(statusOperation, { kind: 'idle' });
          return;
        }
        cloudSyncAuthorization.verify(result.userId);
        const { remote, userId, sameOwner } = result;
        if (!sameOwner) onDifferentAccountAdopted?.();
        setUserState(prev => (sameOwner ? mergeState(prev, remote) : remote));
        ownerIdRef.current = userId;
        onOwnershipVerified?.(userId);
        finishStatusOperation(statusOperation, { kind: 'synced' });
      })
      .catch(err => {
        console.warn('[tempo] cloud pull failed:', err?.message ?? err);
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
      getSyncUserId().then(userId => {
        if (!userId || userId !== ownerAtSchedule || !cloudSyncAuthorization.isVerifiedFor(userId) || ownerIdRef.current !== userId) return;
        const statusOperation = beginStatusOperation();
        pushState(userState, userId)
          .then(() => finishStatusOperation(statusOperation, { kind: 'synced' }))
          .catch(err => {
            console.warn('[tempo] cloud push failed:', err?.message ?? err);
            finishStatusOperation(statusOperation, { kind: 'error' });
          });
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
      reconcileForegroundState(ownerIdRef.current)
        .then(result => {
          if (!cloudSyncAuthorization.isCurrentRevision(reconciliationRevision)) return;
          if (!result.verified) {
            finishStatusOperation(statusOperation, { kind: 'idle' });
            return;
          }
          cloudSyncAuthorization.verify(result.userId);
          if (!result.sameOwner) onDifferentAccountAdopted?.();
          ownerIdRef.current = result.userId;
          onOwnershipVerified?.(result.userId);
          setUserState(prev => resolveForegroundState(prev, result));
          finishStatusOperation(statusOperation, { kind: 'synced' });
        })
        .catch(err => {
          console.warn('[tempo] foreground reconcile failed:', err?.message ?? err);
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
    onDifferentAccountAdopted,
    onOwnershipVerified,
    ownerIdRef,
    setUserState,
  ]);
}

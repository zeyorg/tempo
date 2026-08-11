import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { UserState } from '../shared/types';
import { isSupabaseConfigured } from './client';
import {
  pushState,
  getSyncUserId,
  fetchAccountReconciliation,
  reconcileForegroundState,
  resolveForegroundState,
} from './sync';
import { mergeState } from './merge';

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
  ownerIdRef: React.MutableRefObject<string | null>,
  // Fired only once reconciliation proves the local cache belongs to the
  // signed-in user, so the UI can reveal the account email alongside data whose
  // ownership is actually verified (and not before).
  onOwnershipVerified?: (userId: string) => void
) {
  const pullStartedRef = useRef(false);
  // Gates all pushes until the first pull has settled, so a fresh device can't
  // push empty/default local state over real cloud data before the merge runs.
  const initialPullSettledRef = useRef(false);
  // A settled request is not necessarily a verified account. Keep writes
  // blocked until a pull proves which signed-in user owns the local cache.
  const ownershipVerifiedRef = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const foregroundReconcileInFlightRef = useRef(false);
  // Pull + merge once, after the local state has loaded.
  useEffect(() => {
    if (loading || pullStartedRef.current || !isSupabaseConfigured) return;
    pullStartedRef.current = true;
    fetchAccountReconciliation(ownerIdRef.current)
      .then(result => {
        if (!result.verified) return;
        ownershipVerifiedRef.current = true;
        const { remote, userId, sameOwner } = result;
        setUserState(prev => (sameOwner ? mergeState(prev, remote) : remote));
        ownerIdRef.current = userId;
        onOwnershipVerified?.(userId);
      })
      .catch(err => console.warn('[tempo] cloud pull failed:', err?.message ?? err))
      .finally(() => {
        initialPullSettledRef.current = true;
      });
  }, [loading, setUserState, ownerIdRef]);

  // Debounced push on every local change (only after the initial pull settled,
  // and only when the local cache is verified to belong to the signed-in user).
  useEffect(() => {
    if (loading || !isSupabaseConfigured || !initialPullSettledRef.current) return;
    if (!ownershipVerifiedRef.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      if (foregroundReconcileInFlightRef.current) return;
      getSyncUserId().then(userId => {
        if (!userId || ownerIdRef.current !== userId) return;
        pushState(userState).catch(err => console.warn('[tempo] cloud push failed:', err?.message ?? err));
      });
    }, PUSH_DEBOUNCE_MS);
    return () => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
    };
  }, [userState, loading, ownerIdRef]);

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
      reconcileForegroundState(ownerIdRef.current)
        .then(result => {
          if (!result.verified) return; // still can't verify; try again next foreground
          ownershipVerifiedRef.current = true;
          ownerIdRef.current = result.userId;
          onOwnershipVerified?.(result.userId);
          setUserState(prev => resolveForegroundState(prev, result));
        })
        .catch(err => console.warn('[tempo] foreground reconcile failed:', err?.message ?? err))
        .finally(() => {
          foregroundReconcileInFlightRef.current = false;
        });
    });
    return () => sub.remove();
  }, [loading, setUserState, ownerIdRef]);
}

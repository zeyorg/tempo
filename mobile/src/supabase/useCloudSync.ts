import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { UserState } from '../shared/types';
import { isSupabaseConfigured } from './client';
import { pullState, pushState } from './sync';
import { mergeState } from './merge';

const PUSH_DEBOUNCE_MS = 1500;

/**
 * Background cloud sync, additive to AppRoot's local-first flow:
 *  - once after local load: pull cloud state and merge it into local
 *  - thereafter: debounce-push local state to the cloud on every change
 * No-op when Supabase isn't configured, so the app runs fine without env vars.
 */
export function useCloudSync(
  userState: UserState,
  setUserState: React.Dispatch<React.SetStateAction<UserState>>,
  loading: boolean
) {
  const pullStartedRef = useRef(false);
  // Gates all pushes until the first pull has settled, so a fresh device can't
  // push empty/default local state over real cloud data before the merge runs.
  const initialPullSettledRef = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Latest state, so the foreground listener pushes current data, not a stale closure.
  const stateRef = useRef(userState);
  stateRef.current = userState;

  // Pull + merge once, after the local state has loaded.
  useEffect(() => {
    if (loading || pullStartedRef.current || !isSupabaseConfigured) return;
    pullStartedRef.current = true;
    pullState()
      .then(remote => {
        if (remote) setUserState(prev => mergeState(prev, remote));
      })
      .catch(err => console.warn('[tempo] cloud pull failed:', err?.message ?? err))
      .finally(() => {
        initialPullSettledRef.current = true;
      });
  }, [loading, setUserState]);

  // Debounced push on every local change (only after the initial pull settled).
  useEffect(() => {
    if (loading || !isSupabaseConfigured || !initialPullSettledRef.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      pushState(userState).catch(err =>
        console.warn('[tempo] cloud push failed:', err?.message ?? err)
      );
    }, PUSH_DEBOUNCE_MS);
    return () => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
    };
  }, [userState, loading]);

  // Push once when the app returns to the foreground — catches reps made offline
  // that never triggered a debounced push (push only fires on state change).
  useEffect(() => {
    if (loading || !isSupabaseConfigured) return;
    const sub = AppState.addEventListener('change', status => {
      if (status === 'active' && initialPullSettledRef.current) {
        pushState(stateRef.current).catch(err =>
          console.warn('[tempo] foreground push failed:', err?.message ?? err)
        );
      }
    });
    return () => sub.remove();
  }, [loading]);
}

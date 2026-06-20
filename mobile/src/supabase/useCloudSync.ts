import { useEffect, useRef } from 'react';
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
  const pulledRef = useRef(false);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pull + merge once, after the local state has loaded.
  useEffect(() => {
    if (loading || pulledRef.current || !isSupabaseConfigured) return;
    pulledRef.current = true;
    pullState()
      .then(remote => {
        if (remote) setUserState(prev => mergeState(prev, remote));
      })
      .catch(err => console.warn('[tempo] cloud pull failed:', err?.message ?? err));
  }, [loading, setUserState]);

  // Debounced push on every local change.
  useEffect(() => {
    if (loading || !isSupabaseConfigured) return;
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
}

import { UserState } from '../shared/types';
import { supabase, isSupabaseConfigured } from './client';
import { sessionToRow, rowToSession, stateToProfile, profileToState } from './mapper';
import { SessionRow, ProfileRow } from './types.gen';

/** Ensure there's an auth session, creating an anonymous user on first run.
 *  Returns the user id, or null if Supabase isn't configured / sign-in failed. */
export async function ensureSession(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) return data.session.user.id;

  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error) {
    // Most likely cause: anonymous sign-ins not enabled in project Auth settings.
    console.warn('[tempo] anonymous sign-in failed:', error.message);
    return null;
  }
  return anon.user?.id ?? null;
}

/** Pull the signed-in user's cloud state. Returns null when unconfigured/signed-out. */
export async function pullState(): Promise<UserState | null> {
  const userId = await ensureSession();
  if (!userId) return null;

  const [{ data: profile }, { data: sessionRows }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('sessions').select('*').eq('user_id', userId),
  ]);

  const base: UserState = { sessions: [], onboardingComplete: false };
  const nonSession = profile ? profileToState(profile as ProfileRow) : {};
  return {
    ...base,
    ...nonSession,
    sessions: (sessionRows ?? []).map(r => rowToSession(r as SessionRow)),
  };
}

/** Push local state to the cloud (upsert profile + all sessions). Fire-and-forget. */
export async function pushState(state: UserState): Promise<void> {
  const userId = await ensureSession();
  if (!userId) return;

  const profileError = (
    await supabase
      .from('profiles')
      .upsert({ id: userId, ...stateToProfile(state) }, { onConflict: 'id' })
  ).error;
  if (profileError) console.warn('[tempo] profile push failed:', profileError.message);

  // ponytail: upsert every session each push. Fine at this app's volume (≤ a few
  // hundred rows). If it grows, track a dirty set and upsert only changed rows.
  if (state.sessions.length > 0) {
    const rows = state.sessions.map(s => ({ ...sessionToRow(s), user_id: userId }));
    const { error } = await supabase.from('sessions').upsert(rows, { onConflict: 'user_id,id' });
    if (error) console.warn('[tempo] sessions push failed:', error.message);
  }
}

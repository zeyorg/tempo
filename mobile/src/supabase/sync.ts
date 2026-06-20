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

// Whether a pull has succeeded this session. Delete-reconciliation in pushState
// is gated behind this so a fresh/offline device can't wipe the cloud before it
// has seen what's there.
let hasPulledOnce = false;

/** Pull the signed-in user's cloud state. Returns null when unconfigured/signed-out. */
export async function pullState(): Promise<UserState | null> {
  const userId = await ensureSession();
  if (!userId) return null;

  const [
    { data: profile, error: profileError },
    { data: sessionRows, error: sessionsError },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('sessions').select('*').eq('user_id', userId),
  ]);

  // Treat a read error as "unknown", not "empty cloud". Returning null here keeps
  // hasPulledOnce false so pushState's destructive delete-reconcile stays gated.
  if (profileError || sessionsError) {
    console.warn('[tempo] cloud pull failed:', profileError?.message ?? sessionsError?.message);
    return null;
  }

  const base: UserState = { sessions: [], onboardingComplete: false };
  const nonSession = profile ? profileToState(profile as ProfileRow) : {};
  hasPulledOnce = true;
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

  // Reconcile deletes: remove cloud rows the user has deleted locally (replace
  // semantics). Gated behind a successful pull so an offline/fresh device can't
  // wipe the cloud before it has seen it. ids are UUIDs, safe to quote inline.
  // ponytail: correct while one anon user == one device. When account-linking
  // adds true multi-device, switch to soft-delete tombstones (a deleted_at col).
  if (hasPulledOnce) {
    const ids = state.sessions.map(s => s.id);
    let del = supabase.from('sessions').delete().eq('user_id', userId);
    if (ids.length > 0) del = del.not('id', 'in', `(${ids.map(id => `"${id}"`).join(',')})`);
    const { error } = await del;
    if (error) console.warn('[tempo] session delete-reconcile failed:', error.message);
  }
}

import { UserState } from '../shared/types';
import { supabase, isSupabaseConfigured } from './client';
import {
  categoryToRow,
  rowToCategory,
  sessionToRow,
  rowToSession,
  stateToProfile,
  profileToState,
} from './mapper';
import { CategoryRow, SessionRow, ProfileRow } from './types.gen';
import { mergeState } from './merge';

// Matches createId() output (see ../id.ts): base36 timestamp + base36 random,
// not an RFC4122 UUID. Rejects anything containing quote/paren/comma so a
// malformed id can't break the "not in (...)" filter list below.
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const RETRYABLE_TRANSACTION_CODES = new Set(['40P01', '40001']);

async function runWithTransactionRetry<T extends { error: { code?: string } | null }>(
  operation: () => PromiseLike<T>,
): Promise<T> {
  const first = await operation();
  if (!first.error?.code || !RETRYABLE_TRANSACTION_CODES.has(first.error.code)) return first;
  await new Promise(resolve => setTimeout(resolve, 25 + Math.floor(Math.random() * 25)));
  return operation();
}

/** The user id to sync against, or null when there's nothing to sync.
 *  Local-first: cloud sync only runs once the user has a REAL account. We never
 *  create an anonymous user here — local AsyncStorage is the source of truth
 *  until sign-up/sign-in, at which point data is pushed to the cloud. Anonymous
 *  sessions (legacy installs) are treated as signed-out so their data stays
 *  local and we stop generating orphaned anon rows in auth.users. */
export async function getSyncUserId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user && !user.is_anonymous ? user.id : null;
}

// Tracks the last userId that completed a successful pull. Delete-reconciliation
// in pushState is gated behind this so (a) a fresh/offline device can't wipe the
// cloud before it has seen it, and (b) account switches don't allow one user's
// pull to authorize deletions for a different user.
let hasPulledUserId: string | null = null;

// Bumped by every pullState() call (fetchAccountReconciliation calls pullState
// internally, so it's covered too) -- lets a pushState in flight detect that a
// newer pull/reconcile has since superseded it, so its own delete-reconcile
// step (built from a now-stale session-id snapshot) doesn't run and delete
// rows a later, newer push already inserted.
let generation = 0;

/** Revoke destructive replace authorization at every authentication boundary. */
export function invalidateCloudSyncAuthorization(): void {
  hasPulledUserId = null;
  generation += 1;
}

/** Pull the signed-in user's cloud state. Returns null when unconfigured/signed-out. */
export async function pullState(): Promise<UserState | null> {
  generation += 1;
  const userId = await getSyncUserId();
  if (!userId) return null;

  const [
    { data: profile, error: profileError },
    { data: sessionRows, error: sessionsError },
    { data: categoryRows, error: categoriesError },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    // Explicit order: without it Postgres may return rows in any order, and
    // UserState.sessions is contractually oldest-to-newest (see merge.ts).
    supabase.from('sessions').select('*').eq('user_id', userId).order('start_time', { ascending: true }),
    supabase.from('rep_categories').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
  ]);

  // Treat a read error as "unknown", not "empty cloud". Returning null here keeps
  // hasPulledOnce false so pushState's destructive delete-reconcile stays gated.
  if (profileError || sessionsError || categoriesError) {
    console.warn('[tempo] cloud pull failed:', profileError?.message ?? sessionsError?.message ?? categoriesError?.message);
    return null;
  }

  const base: UserState = { sessions: [], onboardingComplete: false };
  const nonSession: Partial<Omit<UserState, 'sessions'>> = profile
    ? profileToState(profile as ProfileRow)
    : {};
  hasPulledUserId = userId;
  return {
    ...base,
    ...nonSession,
    sessions: (sessionRows ?? []).map(r => rowToSession(r as SessionRow)),
    repCategories: categoryRows && categoryRows.length > 0
      ? categoryRows.map(row => rowToCategory(row as CategoryRow))
      : nonSession.repCategories,
  };
}

/** Push local state to the cloud (upsert profile + all sessions). Fire-and-forget. */
export async function pushState(state: UserState): Promise<void> {
  // Snapshot BEFORE the first await -- generation must reflect the moment this
  // call started, not whatever it happens to be once getSyncUserId() resolves.
  const myGeneration = generation;
  const userId = await getSyncUserId();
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
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_sessions_lww', { p_sessions: rows })
    );
    if (error) console.warn('[tempo] sessions push failed:', error.message);
  }

  if (state.repCategories && state.repCategories.length > 0) {
    const rows = state.repCategories.map(category => ({ ...categoryToRow(category), user_id: userId }));
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_rep_categories_lww', { p_categories: rows })
    );
    if (error) console.warn('[tempo] category push failed:', error.message);
  }

  // Reconcile deletes: remove cloud rows the user has deleted locally (replace
  // semantics). Gated behind a successful pull so an offline/fresh device can't
  // wipe the cloud before it has seen it.
  // ponytail: correct while one anon user == one device. When account-linking
  // adds true multi-device, switch to soft-delete tombstones (a deleted_at col).
  // generation === myGeneration additionally guards against THIS push having
  // been superseded by a newer pull/reconcile while its own upserts above were
  // in flight -- without it, an older/slower push could still delete rows a
  // newer, already-completed push just inserted.
  if (hasPulledUserId === userId && generation === myGeneration) {
    const ids = state.sessions.map(s => s.id).filter(id => SAFE_ID_RE.test(id));
    let del = supabase.from('sessions').delete().eq('user_id', userId);
    if (ids.length > 0) del = del.not('id', 'in', `(${ids.join(',')})`);
    const { error } = await del;
    if (error) console.warn('[tempo] session delete-reconcile failed:', error.message);
  }
}

/** True once `localOwnerId` has been verified (by a successful pull) to
 *  belong to the currently signed-in user, or was never linked to any
 *  account. False for "not signed in" / "pull failed" (caller should treat
 *  local data as still unverified and retry later) as well as for a
 *  confirmed mismatch (a different account's leftovers are on this device). */
export type AccountReconciliation =
  | { verified: true; remote: UserState; userId: string; sameOwner: boolean }
  | { verified: false };

/** Single source of truth for the TEM-243 account-isolation decision: pulls
 *  the signed-in user's cloud state and reports whether the device's cached
 *  data (`localOwnerId`) belongs to that same account. Used by every call
 *  site that reconciles local state with the cloud (sign-in, and the
 *  foreground retry) so the safety rule can't drift between them. */
export async function fetchAccountReconciliation(
  localOwnerId: string | null
): Promise<AccountReconciliation> {
  const [remote, userId] = await Promise.all([pullState(), getSyncUserId()]);
  if (!remote || !userId) return { verified: false };
  return { verified: true, remote, userId, sameOwner: !localOwnerId || localOwnerId === userId };
}

/**
 * Pull-only foreground reconciliation. The React hook must merge this result
 * through a functional state update so edits queued while the request was in
 * flight cannot be replaced by the request's starting snapshot. The ordinary
 * debounced state effect performs the subsequent push after that merge.
 */
export async function reconcileForegroundState(
  localOwnerId: string | null,
): Promise<AccountReconciliation> {
  return fetchAccountReconciliation(localOwnerId);
}

/** Resolve a completed foreground pull against the latest committed UI state. */
export function resolveForegroundState(
  latestLocal: UserState,
  result: Extract<AccountReconciliation, { verified: true }>,
): UserState {
  return result.sameOwner ? mergeState(latestLocal, result.remote) : result.remote;
}

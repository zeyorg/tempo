import { UserState } from '../shared/types';
import { supabase, isSupabaseConfigured } from './client';
import {
  categoryToRow,
  rowToCategory,
  plannedRepToRow,
  rowToPlannedRep,
  sessionToRow,
  sessionTombstoneToRow,
  rowToSession,
  rowToSessionTombstone,
  stateToProfile,
  profileToState,
} from './mapper';
import { CategoryRow, SessionRow, SessionTombstoneRow, ProfileRow, PlannedRepRow } from './types.gen';
import { mergeState } from './merge';
import type { CacheOwner } from '../storage/userStateStore';

const RETRYABLE_TRANSACTION_CODES = new Set(['40P01', '40001']);

async function runWithTransactionRetry<T extends { error: { code?: string } | null }>(
  operation: () => PromiseLike<T>,
): Promise<T> {
  const first = await operation();
  if (!first.error?.code || !RETRYABLE_TRANSACTION_CODES.has(first.error.code)) return first;
  await new Promise(resolve => setTimeout(resolve, 25 + Math.floor(Math.random() * 25)));
  return operation();
}

/** The user id to sync against, or null when unconfigured or successfully signed out.
 *  Local-first: cloud sync only runs once the user has a REAL account. We never
 *  create an anonymous user here — local AsyncStorage is the source of truth
 *  until sign-up/sign-in, at which point data is pushed to the cloud. Anonymous
 *  sessions (legacy installs) are treated as signed-out so their data stays
 *  local and we stop generating orphaned anon rows in auth.users. A failed
 *  session lookup rejects instead of being mistaken for a signed-out user. */
export async function getSyncUserId(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  return user && !user.is_anonymous ? user.id : null;
}

// Bumped at every pull and auth boundary so completed reconciliation can be
// rejected when a newer account lifecycle superseded it.
let generation = 0;
let pushQueue: Promise<void> = Promise.resolve();

/** Invalidate in-flight reconciliation at every authentication boundary. */
export function invalidateCloudSyncAuthorization(): void {
  generation += 1;
}

type IdentifiedPull = { remote: UserState; userId: string };

// PostgREST caps every response at max_rows (1000 by default) without an
// error, so a single select silently drops rows past the cap. Every per-user
// table is read with keyset paging on its (user_id, id) primary key instead.
const PULL_PAGE_SIZE = 1000;

type PagedTable = 'sessions' | 'session_tombstones' | 'rep_categories' | 'planned_reps';

/** Read every row a user owns in `table`, or null when the pull was superseded. */
async function pullAllRows<T extends { id: string }>(
  table: PagedTable,
  userId: string,
  pullGeneration: number,
): Promise<T[] | null> {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    if (generation !== pullGeneration || await getSyncUserId() !== userId || generation !== pullGeneration) return null;
    let query = supabase.from(table).select('*').eq('user_id', userId).order('id', { ascending: true }).limit(PULL_PAGE_SIZE);
    if (cursor !== undefined) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (generation !== pullGeneration) return null;
    if (!data) throw new Error(`Cloud ${table} pull returned no data.`);
    if (data.length === 0) return rows;
    const page = data as unknown as T[];
    const lastId = page[page.length - 1].id;
    if (cursor !== undefined && lastId === cursor) throw new Error(`Cloud ${table} pagination did not advance.`);
    rows.push(...page);
    cursor = lastId;
  }
}

/** Ascending by `key`, nulls last (Postgres ASC order); ties keep id order. */
function sortRowsBy<T>(rows: T[], key: (row: T) => number | null): T[] {
  return [...rows].sort((a, b) => {
    const left = key(a);
    const right = key(b);
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left - right;
  });
}

async function pullStateForCurrentAccount(): Promise<IdentifiedPull | null> {
  const pullGeneration = ++generation;
  const userId = await getSyncUserId();
  if (!userId) return null;

  // A read error rejects (not "empty cloud"), so the caller keeps local state
  // intact and surfaces the failed reconciliation.
  const [
    { data: profile, error: profileError },
    sessionRows,
    tombstoneRows,
    categoryRows,
    plannedRepRows,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    pullAllRows<SessionRow>('sessions', userId, pullGeneration),
    pullAllRows<SessionTombstoneRow>('session_tombstones', userId, pullGeneration),
    pullAllRows<CategoryRow>('rep_categories', userId, pullGeneration),
    pullAllRows<PlannedRepRow>('planned_reps', userId, pullGeneration),
  ]);

  if (profileError) throw new Error(profileError.message);

  if (!sessionRows || !tombstoneRows || !categoryRows || !plannedRepRows) return null;
  const base: UserState = { sessions: [], onboardingComplete: false };
  const nonSession: Partial<Omit<UserState, 'sessions'>> = profile
    ? profileToState(profile as ProfileRow)
    : {};
  const currentUserId = await getSyncUserId();
  if (generation !== pullGeneration || currentUserId !== userId) return null;
  const remote: UserState = {
    ...base,
    ...nonSession,
    // UserState.sessions is contractually oldest-to-newest (see merge.ts).
    sessions: sortRowsBy(sessionRows, row => row.start_time).map(rowToSession),
    sessionTombstones: sortRowsBy(tombstoneRows, row => row.deleted_at).map(rowToSessionTombstone),
    repCategories: categoryRows.length > 0
      ? sortRowsBy(categoryRows, row => row.sort_order).map(rowToCategory)
      : nonSession.repCategories,
    plannedReps: plannedRepRows.map(rowToPlannedRep),
  };
  return { remote, userId };
}

/** Pull the signed-in user's cloud state. Returns null when unconfigured/signed-out. */
export async function pullState(): Promise<UserState | null> {
  return (await pullStateForCurrentAccount())?.remote ?? null;
}

async function performPush(state: UserState, ownerId: string): Promise<void> {
  // The snapshot was built for ownerId. If another account signed in while this
  // push waited in the queue, skip it rather than write one account's data into another.
  const userId = await getSyncUserId();
  if (!userId || userId !== ownerId) return;

  const profileError = (
    await supabase
      .from('profiles')
      .upsert({ id: userId, ...stateToProfile(state) }, { onConflict: 'id' })
  ).error;
  if (profileError) throw new Error(profileError.message);

  // ponytail: upsert every session each push. Fine at this app's volume (≤ a few
  // hundred rows). If it grows, track a dirty set and upsert only changed rows.
  if (state.sessions.length > 0) {
    const rows = state.sessions.map(s => ({ ...sessionToRow(s), user_id: userId }));
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_sessions_lww', { p_sessions: rows })
    );
    if (error) throw new Error(error.message);
  }

  if (state.sessionTombstones && state.sessionTombstones.length > 0) {
    const rows = state.sessionTombstones
      .map(tombstone => ({ ...sessionTombstoneToRow(tombstone), user_id: userId }));
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_session_tombstones', { p_tombstones: rows })
    );
    if (error) throw new Error(error.message);
  }

  if (state.repCategories && state.repCategories.length > 0) {
    const rows = state.repCategories.map(category => ({ ...categoryToRow(category), user_id: userId }));
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_rep_categories_lww', { p_categories: rows })
    );
    if (error) throw new Error(error.message);
  }

  if (state.plannedReps && state.plannedReps.length > 0) {
    const rows = state.plannedReps.map(record => ({ ...plannedRepToRow(record), user_id: userId }));
    const { error } = await runWithTransactionRetry(() =>
      supabase.rpc('upsert_planned_reps_lww', { p_planned_reps: rows })
    );
    if (error) throw new Error(error.message);
  }
}

/** Serialize pushes so an older snapshot can never finish after a newer one. ownerId is the account the snapshot belongs to. */
export function pushState(state: UserState, ownerId: string): Promise<void> {
  const queued = pushQueue.then(() => performPush(state, ownerId));
  pushQueue = queued.catch(() => undefined);
  return queued;
}

/** True once `localOwnerId` has been verified (by a successful pull) to
 *  belong to the currently signed-in user, or was explicitly never linked to
 *  any account. Legacy caches with unknown ownership stay quarantined. False
 *  for "not signed in" / "pull failed" (caller should treat
 *  local data as still unverified and retry later) as well as for a
 *  confirmed mismatch (a different account's leftovers are on this device). */
export type AccountReconciliation =
  | { verified: true; remote: UserState; userId: string; sameOwner: boolean }
  | { verified: false };

export function isSameCacheOwner(localOwnerId: CacheOwner, userId: string): boolean {
  return localOwnerId === null || localOwnerId === userId;
}

/** Single source of truth for the TEM-243 account-isolation decision: pulls
 *  the signed-in user's cloud state and reports whether the device's cached
 *  data (`localOwnerId`) belongs to that same account. Used by every call
 *  site that reconciles local state with the cloud (sign-in, and the
 *  foreground retry) so the safety rule can't drift between them. */
export async function fetchAccountReconciliation(
  localOwnerId: CacheOwner
): Promise<AccountReconciliation> {
  const pulled = await pullStateForCurrentAccount();
  if (!pulled) return { verified: false };
  const { remote, userId } = pulled;
  return { verified: true, remote, userId, sameOwner: isSameCacheOwner(localOwnerId, userId) };
}

/**
 * Pull-only foreground reconciliation. The React hook must merge this result
 * through a functional state update so edits queued while the request was in
 * flight cannot be replaced by the request's starting snapshot. The ordinary
 * debounced state effect performs the subsequent push after that merge.
 */
export async function reconcileForegroundState(
  localOwnerId: CacheOwner,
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

import { UserState } from '../types';

/** Remove a rep from visible history while preserving a monotonic deletion record. */
export function recordSessionDeletion(
  state: UserState,
  sessionId: string,
  deletedAt: number,
): UserState {
  const existing = state.sessionTombstones?.find(tombstone => tombstone.id === sessionId);
  const tombstone = {
    id: sessionId,
    deletedAt: Math.max(existing?.deletedAt ?? 0, deletedAt),
  };
  return {
    ...state,
    sessions: state.sessions.filter(session => session.id !== sessionId),
    sessionTombstones: [
      ...(state.sessionTombstones ?? []).filter(candidate => candidate.id !== sessionId),
      tombstone,
    ],
  };
}

export type SessionHistoryResetScope = 'local-only' | 'account' | 'blocked';

/** Never attach a reset to a signed-in account until the saved cache owner matches it. */
export function getSessionHistoryResetScope(
  cacheOwnerId: string | null | 'legacy-unknown',
  signedInUserId: string | null,
): SessionHistoryResetScope {
  if (signedInUserId === null) {
    return cacheOwnerId !== null && cacheOwnerId !== 'legacy-unknown'
      ? 'account'
      : 'local-only';
  }
  if (cacheOwnerId === null || cacheOwnerId === 'legacy-unknown') return 'blocked';
  return cacheOwnerId === signedInUserId ? 'account' : 'blocked';
}

/** Clear known reps and optionally persist an account-wide cutoff for stale devices. */
export function clearSessionHistory(
  state: UserState,
  deletedAt: number,
  options: { syncAcrossDevices?: boolean } = {},
): UserState {
  const latestKnownStartTime = state.sessions.reduce(
    (latest, session) => Math.max(latest, session.startTime),
    0,
  );
  const resetAt = Math.max(
    deletedAt,
    (state.sessionHistoryResetAt ?? 0) + 1,
    latestKnownStartTime + 1,
  );
  const cleared = state.sessions.reduce(
    (next, session) => recordSessionDeletion(next, session.id, resetAt),
    state,
  );
  return options.syncAcrossDevices
    ? { ...cleared, sessionHistoryResetAt: resetAt }
    : cleared;
}

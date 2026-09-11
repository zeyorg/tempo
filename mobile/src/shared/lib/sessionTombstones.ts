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

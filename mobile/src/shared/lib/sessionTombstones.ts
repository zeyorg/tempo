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

/** Clear every rep from history, recording a deletion for each one so a cloud copy cannot bring them back on the next pull. */
export function clearSessionHistory(state: UserState, deletedAt: number): UserState {
  return state.sessions.reduce(
    (next, session) => recordSessionDeletion(next, session.id, deletedAt),
    state,
  );
}

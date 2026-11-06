import type { UserState } from '../types';

/** Archive review is shown only while the same signed-in owner is still current and no account boundary runs. */
export function archiveReviewGuard(
  readOwner: () => string | null,
  expectedOwner: string | null,
  boundaryInProgress: () => boolean,
): () => boolean {
  return () => (
    expectedOwner !== null
    && expectedOwner !== 'legacy-unknown'
    && readOwner() === expectedOwner
    && !boundaryInProgress()
  );
}

/** Shows how many sessions a copy holds. Rep content stays out of the review UI. */
export function toArchivedCopyRows(copies: { key: string; state: UserState }[]): { key: string; sessionCount: number }[] {
  return copies.map(copy => ({ key: copy.key, sessionCount: copy.state.sessions.length }));
}

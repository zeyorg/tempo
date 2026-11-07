export interface CloudSyncAuthorization {
  verify(userId: string): void;
  invalidate(): void;
  isVerifiedFor(userId: string): boolean;
  captureRevision(): number;
  isCurrentRevision(revision: number): boolean;
}

export type CloudSyncStatus =
  | { kind: 'idle' }
  | { kind: 'syncing' }
  | { kind: 'synced' }
  | { kind: 'error' };

/**
 * Process-local write authorization for the account whose cloud state was
 * successfully reconciled. AppRoot and the persistent sync hook share one
 * instance so sign-in and sign-out transitions cannot leave the hook's gate
 * stale in either direction.
 */
export function createCloudSyncAuthorization(): CloudSyncAuthorization {
  let verifiedUserId: string | null = null;
  let revision = 0;

  return {
    verify(userId) {
      verifiedUserId = userId;
      revision += 1;
    },
    invalidate() {
      verifiedUserId = null;
      revision += 1;
    },
    isVerifiedFor(userId) {
      return verifiedUserId === userId;
    },
    captureRevision() {
      return revision;
    },
    isCurrentRevision(candidate) {
      return revision === candidate;
    },
  };
}

/** Recheck that an awaited account-boundary operation still belongs to the authorized live user. */
export async function isCurrentAuthorizedUser(
  authorization: CloudSyncAuthorization,
  revision: number,
  expectedUserId: string,
  getCurrentUserId: () => Promise<string | null>,
): Promise<boolean> {
  if (!authorization.isCurrentRevision(revision) || !authorization.isVerifiedFor(expectedUserId)) return false;
  const currentUserId = await getCurrentUserId();
  return currentUserId === expectedUserId &&
    authorization.isCurrentRevision(revision) &&
    authorization.isVerifiedFor(expectedUserId);
}

export function isAuthOwnerLookupCurrent(
  expectedUserId: string,
  resolvedUserId: string | null,
  lookupSessionVersion: number,
  currentSessionVersion: number,
  boundaryInProgress: boolean,
): boolean {
  return !boundaryInProgress &&
    lookupSessionVersion === currentSessionVersion &&
    resolvedUserId === expectedUserId;
}

/** Recheck the owner before destructive cleanup, then commit adoption inside that cleanup's success path. */
export async function commitOwnerChangeAfterCleanup(
  authorization: CloudSyncAuthorization,
  revision: number,
  expectedUserId: string,
  getCurrentUserId: () => Promise<string | null>,
  cleanup: (commit: () => boolean) => void | Promise<void>,
  commit: () => boolean | void,
): Promise<boolean> {
  if (!await isCurrentAuthorizedUser(authorization, revision, expectedUserId, getCurrentUserId)) return false;

  let committed = false;
  await cleanup(() => {
    if (committed) return true;
    // Cleanup may have awaited storage or native work after the initial check.
    // Only the same verified session may publish the new account state.
    if (!authorization.isCurrentRevision(revision) || !authorization.isVerifiedFor(expectedUserId)) return false;
    // The owner can also have changed outside this authorization revision.
    // Let the actual adoption callback decline without verifying the wrong owner.
    if (commit() === false) return false;
    committed = true;
    return true;
  });
  return committed;
}

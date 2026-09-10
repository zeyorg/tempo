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

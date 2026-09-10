export interface CloudSyncAuthorization {
  verify(userId: string): void;
  invalidate(): void;
  isVerifiedFor(userId: string): boolean;
}

/**
 * Process-local write authorization for the account whose cloud state was
 * successfully reconciled. AppRoot and the persistent sync hook share one
 * instance so sign-in and sign-out transitions cannot leave the hook's gate
 * stale in either direction.
 */
export function createCloudSyncAuthorization(): CloudSyncAuthorization {
  let verifiedUserId: string | null = null;

  return {
    verify(userId) {
      verifiedUserId = userId;
    },
    invalidate() {
      verifiedUserId = null;
    },
    isVerifiedFor(userId) {
      return verifiedUserId === userId;
    },
  };
}

import { canStartActiveRepForCurrentOwner, type ActiveRepOwner } from './activeRepPersistence';

// Why Home cannot start a rep yet, or null when it can. canStartActiveRepForCurrentOwner
// stays the only decision; this only names the reason, so a refused start is never silent.
// 'syncing' waits on auth identity (AppRoot adds its own load and boundary waits).
// 'signInRequired' is a signed-out device whose cache belongs to an account.
// 'ownerMismatch' is a signed-in session whose cache belongs to another account, or
// to unknown legacy data. An empty cache is not a mismatch: there is nothing to protect,
// so a reinstall or a cleared cache can start reps offline without waiting for a sync.
export type StartRepBlock = 'syncing' | 'signInRequired' | 'ownerMismatch';

export const START_BLOCK_COPY: Record<StartRepBlock, string> = {
  signInRequired: 'Sign in to start reps. The reps on this device belong to your account.',
  syncing: 'Setting up your account. Reps can start once it finishes.',
  ownerMismatch: "This device's reps aren't linked to the account you're signed in to, so reps can't start yet.",
};

export function getStartRepBlock(
  cacheOwner: ActiveRepOwner,
  authenticatedOwner: string | null,
  authResolved: boolean,
): StartRepBlock | null {
  if (canStartActiveRepForCurrentOwner(cacheOwner, authenticatedOwner, authResolved)) return null;
  if (!authResolved) return 'syncing';
  // Signed out while the cache belongs to an account: the user must sign in to use those reps.
  if (authenticatedOwner === null) return 'signInRequired';
  // Signed in, but the cache is not this account's. No recovery for this state is verified,
  // so the notice names the state and promises no fix.
  return 'ownerMismatch';
}

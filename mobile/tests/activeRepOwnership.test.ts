import {
  isActiveRepOperationCurrent,
  isActiveRepOwnedByCurrentUser,
  canStartActiveRepForCurrentOwner,
  canScheduleRemindersForCurrentOwner,
  getActiveRepOwnerForNewSession,
  LEGACY_LOCAL_ACTIVE_REP_OWNER,
  getOwnerIdFromAuthLookup,
  isActiveRepOwnerCurrentForStorageWrite,
  isActiveRepOwnerKnownAndMatches,
  shouldPreserveInMemoryActiveRepForAccountBoundary,
  isAccountBoundarySessionCurrent,
  shouldRestoreActiveRepAfterBoundarySuperseded,
  clearActiveRepSnapshotForCurrentOwner,
  restoreActiveRepSnapshotForCurrentOwner,
} from '../src/shared/lib/activeRepPersistence';

// The account id is saved alongside every active-rep snapshot, and this pure
// gate is called immediately before any state is restored after relaunch.
declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const repStates = ['running', 'paused', 'urge', 'rate'] as const;

test('active rep: local-only snapshots resume for the local-only cache', () => {
  assert.strictEqual(isActiveRepOwnedByCurrentUser(null, null, null), true);
});

test('active rep: same-account snapshots resume across running, paused, urge, and rate states', () => {
  for (const repState of repStates) {
    assert.strictEqual(isActiveRepOwnedByCurrentUser('account-a', 'account-a', 'account-a'), true, repState);
  }
});

test('active rep: no snapshot owned by another account can resume', () => {
  for (const repState of repStates) {
    assert.strictEqual(isActiveRepOwnedByCurrentUser('account-a', 'account-b', 'account-b'), false, repState);
  }
});

test('active rep: an auth/cache mismatch blocks resume before reconciliation completes', () => {
  assert.strictEqual(isActiveRepOwnedByCurrentUser('account-a', 'account-a', 'account-b'), false);
});

test('active rep: a signed-out device cannot resume an account-owned snapshot', () => {
  assert.strictEqual(isActiveRepOwnedByCurrentUser('account-a', 'account-a', null), false);
});

test('new reps wait for resolved auth; an empty cache is startable while signed in', () => {
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, 'account-b', false), false);
  assert.strictEqual(canStartActiveRepForCurrentOwner('legacy-unknown', 'account-b', true), false);
  // A reinstall keeps the keychain session and deletes the cache, so the first
  // launch is signed in with no owner tag. It must not wait for a cloud pull.
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, 'account-b', true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner('account-b', 'account-b', true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, null, false), false);
  assert.strictEqual(canStartActiveRepForCurrentOwner(null, null, true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner('legacy-unknown', null, true), true);
  assert.strictEqual(canStartActiveRepForCurrentOwner('account-a', null, true), false);
});

test('reminders require verified cache ownership but preserve explicit local-only scheduling', () => {
  assert.strictEqual(canScheduleRemindersForCurrentOwner('account-a', null, false), false);
  assert.strictEqual(canScheduleRemindersForCurrentOwner('account-a', 'account-b', true), false);
  assert.strictEqual(canScheduleRemindersForCurrentOwner('account-a', 'account-a', true), true);
  assert.strictEqual(canScheduleRemindersForCurrentOwner(null, null, true), true);
  // An empty cache under a signed-in session does not schedule, so this stays
  // independent of the start gate's reinstall fix.
  assert.strictEqual(canScheduleRemindersForCurrentOwner(null, 'account-a', true), false);
  assert.strictEqual(canScheduleRemindersForCurrentOwner('legacy-unknown', null, true), false);
  assert.strictEqual(canScheduleRemindersForCurrentOwner('legacy-unknown', 'account-a', true), false);
});

test('active rep: legacy snapshots with unknown ownership are never resumed', () => {
  assert.strictEqual(isActiveRepOwnedByCurrentUser('legacy-unknown', 'legacy-unknown', null), false);
});

test('failed initial auth lookup stays unresolved until the cached session owner arrives', async () => {
  let resolveLookup!: (result: {
    user: { id: string; is_anonymous?: boolean } | null;
    error: unknown;
  }) => void;
  const lookup = new Promise<{
    user: { id: string; is_anonymous?: boolean } | null;
    error: unknown;
  }>(resolve => { resolveLookup = resolve; });
  let authResolved = false;
  let authenticatedOwner: string | null = null;
  const observeLookup = lookup.then(({ user, error }) => {
    const owner = getOwnerIdFromAuthLookup(user, error);
    if (owner !== undefined) {
      authenticatedOwner = owner;
      authResolved = true;
    }
  });

  resolveLookup({ user: null, error: new Error('network unavailable') });
  await observeLookup;
  assert.strictEqual(authResolved, false);
  assert.strictEqual(canStartActiveRepForCurrentOwner('legacy-unknown', authenticatedOwner, authResolved), false);

  // The SDK's initial-session event can still deliver the cached permanent session.
  authenticatedOwner = 'account-a';
  authResolved = true;
  assert.strictEqual(canStartActiveRepForCurrentOwner('legacy-unknown', authenticatedOwner, authResolved), false);
  assert.strictEqual(canStartActiveRepForCurrentOwner('account-a', authenticatedOwner, authResolved), true);
  assert.strictEqual(getOwnerIdFromAuthLookup(null, null), null);
  assert.strictEqual(getOwnerIdFromAuthLookup({ id: 'anon-a', is_anonymous: true }, null), null);
  assert.strictEqual(getOwnerIdFromAuthLookup({ id: 'account-a', is_anonymous: false }, null), 'account-a');
});

test('rollback storage writer accepts only the signed-out legacy-local snapshot/cache pairing', () => {
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite(LEGACY_LOCAL_ACTIVE_REP_OWNER, 'legacy-unknown', null), true);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite(LEGACY_LOCAL_ACTIVE_REP_OWNER, 'legacy-unknown', 'account-a'), false);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite(LEGACY_LOCAL_ACTIVE_REP_OWNER, 'account-a', null), false);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('account-a', 'account-a', 'account-a'), true);
  assert.strictEqual(isActiveRepOwnerCurrentForStorageWrite('account-a', 'account-a', null), false);
});

test('a new signed-out rep on a legacy cache gets a resumable local-only owner', async () => {
  const snapshotOwner = getActiveRepOwnerForNewSession('legacy-unknown', null);
  assert.strictEqual(snapshotOwner, LEGACY_LOCAL_ACTIVE_REP_OWNER);
  assert.strictEqual(isActiveRepOwnedByCurrentUser(snapshotOwner, 'legacy-unknown', null), true);
  assert.strictEqual(isActiveRepOwnedByCurrentUser(snapshotOwner, 'legacy-unknown', 'account-b'), false);

  const captured = {
    ownerId: 'legacy-unknown' as const,
    memoryOwner: snapshotOwner,
    authenticatedOwnerId: null,
    generation: 1,
    boundaryInProgress: false,
  };
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured }), true);
  assert.strictEqual(isActiveRepOperationCurrent(captured, {
    ...captured,
    authenticatedOwnerId: 'account-b',
  }), false);

  let restoreCount = 0;
  assert.strictEqual(await restoreActiveRepSnapshotForCurrentOwner({
    snapshotOwner,
    getCacheOwnerId: () => 'legacy-unknown',
    getObservedOwnerId: () => null,
    getLiveOwnerId: async () => null,
    restore: async () => { restoreCount += 1; return true; },
  }), true);
  assert.strictEqual(restoreCount, 1);
});

test('active rep: unknown in-memory ownership never counts as a match for account adoption', () => {
  assert.strictEqual(isActiveRepOwnerKnownAndMatches(undefined, 'account-b'), false);
  assert.strictEqual(isActiveRepOwnerKnownAndMatches('account-b', 'account-b'), true);
  assert.strictEqual(isActiveRepOwnerKnownAndMatches(null, null), true);
});

test('account boundary preserves a matching in-memory rep when its snapshot is absent', () => {
  assert.strictEqual(shouldPreserveInMemoryActiveRepForAccountBoundary('account-a', 'account-a', undefined), true);
  assert.strictEqual(shouldPreserveInMemoryActiveRepForAccountBoundary('account-b', 'account-a', undefined), false);
  assert.strictEqual(shouldPreserveInMemoryActiveRepForAccountBoundary('account-a', 'account-a', 'account-b'), false);
  assert.strictEqual(shouldPreserveInMemoryActiveRepForAccountBoundary('legacy-unknown', 'legacy-unknown', undefined), false);
  assert.strictEqual(shouldPreserveInMemoryActiveRepForAccountBoundary(undefined, 'account-a', undefined), false);
});

test('active rep action guards allow only the same known owner and generation outside a boundary', () => {
  const captured = {
    ownerId: 'account-a',
    memoryOwner: 'account-a',
    authenticatedOwnerId: 'account-a',
    generation: 4,
    boundaryInProgress: false,
  };

  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured }), true);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, boundaryInProgress: true }), false);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, generation: 5 }), false);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, ownerId: 'account-b', memoryOwner: 'account-b' }), false);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, authenticatedOwnerId: 'account-b' }), false);
  assert.strictEqual(isActiveRepOperationCurrent({ ...captured, authenticatedOwnerId: 'account-b' }, { ...captured, authenticatedOwnerId: 'account-b' }), false);
  assert.strictEqual(isActiveRepOperationCurrent({ ...captured, memoryOwner: undefined }, { ...captured, memoryOwner: undefined }), false);
});

test('legacy local reps remain actionable only while signed out and ownership stays unchanged', () => {
  const captured = {
    ownerId: 'legacy-unknown' as const,
    memoryOwner: 'legacy-unknown' as const,
    authenticatedOwnerId: null,
    generation: 7,
    boundaryInProgress: false,
  };

  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured }), true);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, authenticatedOwnerId: 'account-a' }), false);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, generation: 8 }), false);
  assert.strictEqual(isActiveRepOperationCurrent(captured, { ...captured, ownerId: null, memoryOwner: null }), false);
});

test('account-boundary cleanup is current only while observed and live owners match its expected owner', () => {
  assert.strictEqual(isAccountBoundarySessionCurrent('account-b', 'account-b', 'account-b'), true);
  assert.strictEqual(isAccountBoundarySessionCurrent('account-b', 'account-a', 'account-a'), false);
  assert.strictEqual(isAccountBoundarySessionCurrent('account-b', 'account-b', 'account-a'), false);
});

test('superseded boundary restores a snapshot only to its owning live identity', () => {
  assert.strictEqual(shouldRestoreActiveRepAfterBoundarySuperseded('account-a', 'account-a'), true);
  assert.strictEqual(shouldRestoreActiveRepAfterBoundarySuperseded('account-a', 'account-b'), false);
  assert.strictEqual(shouldRestoreActiveRepAfterBoundarySuperseded(null, null), true);
  assert.strictEqual(shouldRestoreActiveRepAfterBoundarySuperseded('legacy-unknown', null), true);
  assert.strictEqual(shouldRestoreActiveRepAfterBoundarySuperseded('legacy-unknown', 'account-a'), false);
});

test('active-rep clear restores the prior snapshot when its owner returns during the async clear', async () => {
  let liveOwner: string | null = 'account-b';
  let startClear!: () => void;
  let finishClear!: () => void;
  const clearStarted = new Promise<void>(resolve => { startClear = resolve; });
  const clearCompletion = new Promise<void>(resolve => { finishClear = resolve; });
  let restoreCount = 0;
  const operation = clearActiveRepSnapshotForCurrentOwner({
    expectedOwnerId: 'account-b',
    getCacheOwnerId: () => 'account-a',
    getObservedOwnerId: () => liveOwner,
    getLiveOwnerId: async () => liveOwner,
    snapshotOwner: 'account-a',
    clear: async () => {
      startClear();
      await clearCompletion;
    },
    restore: async () => { restoreCount += 1; },
  });

  await clearStarted;
  liveOwner = 'account-a';
  finishClear();

  assert.strictEqual(await operation, false);
  assert.strictEqual(restoreCount, 1);
});

test('a legacy-local rep rollback survives account adoption being superseded by sign-out', async () => {
  let liveOwner: string | null = 'account-b';
  let observedOwner: string | null = 'account-b';
  let startClear!: () => void;
  let finishClear!: () => void;
  const clearStarted = new Promise<void>(resolve => { startClear = resolve; });
  const clearCompletion = new Promise<void>(resolve => { finishClear = resolve; });
  let restoreCount = 0;
  const cacheOwner = 'legacy-unknown';
  const snapshotOwner = LEGACY_LOCAL_ACTIVE_REP_OWNER;
  const operation = clearActiveRepSnapshotForCurrentOwner({
    expectedOwnerId: 'account-b',
    getCacheOwnerId: () => cacheOwner,
    getObservedOwnerId: () => observedOwner,
    getLiveOwnerId: async () => liveOwner,
    snapshotOwner,
    clear: async () => {
      startClear();
      await clearCompletion;
    },
    restore: async () => {
      if (!isActiveRepOwnerCurrentForStorageWrite(snapshotOwner, cacheOwner, liveOwner) ||
          !isAccountBoundarySessionCurrent(liveOwner, observedOwner, liveOwner) ||
          !shouldRestoreActiveRepAfterBoundarySuperseded(snapshotOwner, liveOwner)) return false;
      restoreCount += 1;
      return true;
    },
  });

  await clearStarted;
  liveOwner = null;
  observedOwner = null;
  finishClear();

  assert.strictEqual(await operation, false);
  assert.strictEqual(restoreCount, 1);
});

test('active-rep clear does not restore the previous owner snapshot to a third account', async () => {
  let liveOwner: string | null = 'account-b';
  let startClear!: () => void;
  let finishClear!: () => void;
  const clearStarted = new Promise<void>(resolve => { startClear = resolve; });
  const clearCompletion = new Promise<void>(resolve => { finishClear = resolve; });
  let restoreCount = 0;
  const operation = clearActiveRepSnapshotForCurrentOwner({
    expectedOwnerId: 'account-b',
    getCacheOwnerId: () => 'account-a',
    getObservedOwnerId: () => liveOwner,
    getLiveOwnerId: async () => liveOwner,
    snapshotOwner: 'account-a',
    clear: async () => {
      startClear();
      await clearCompletion;
    },
    restore: async () => { restoreCount += 1; },
  });

  await clearStarted;
  liveOwner = 'account-c';
  finishClear();

  assert.strictEqual(await operation, false);
  assert.strictEqual(restoreCount, 0);
});

test('active-rep rollback writes only when cache, observed auth, and live auth match the snapshot owner', async () => {
  const attempt = async ({
    cacheOwner,
    observedOwner,
    liveOwner,
  }: {
    cacheOwner: string | null;
    observedOwner: string | null;
    liveOwner: string | null;
  }) => {
    let restoreCount = 0;
    const restored = await restoreActiveRepSnapshotForCurrentOwner({
      snapshotOwner: 'account-a',
      getCacheOwnerId: () => cacheOwner,
      getObservedOwnerId: () => observedOwner,
      getLiveOwnerId: async () => liveOwner,
      restore: async () => { restoreCount += 1; },
    });
    return { restored, restoreCount };
  };

  assert.deepStrictEqual(await attempt({ cacheOwner: 'account-a', observedOwner: 'account-a', liveOwner: 'account-a' }), {
    restored: true,
    restoreCount: 1,
  });
  assert.deepStrictEqual(await attempt({ cacheOwner: 'account-a', observedOwner: 'account-b', liveOwner: 'account-b' }), {
    restored: false,
    restoreCount: 0,
  });
  assert.deepStrictEqual(await attempt({ cacheOwner: 'account-a', observedOwner: 'account-b', liveOwner: 'account-a' }), {
    restored: false,
    restoreCount: 0,
  });
  assert.deepStrictEqual(await attempt({ cacheOwner: 'account-b', observedOwner: 'account-a', liveOwner: 'account-a' }), {
    restored: false,
    restoreCount: 0,
  });
});

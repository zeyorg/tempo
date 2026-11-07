import {
  commitOwnerChangeAfterCleanup,
  createCloudSyncAuthorization,
  isAuthOwnerLookupCurrent,
  isCurrentAuthorizedUser,
} from '../src/supabase/cloudSyncAuthorization';

test('authorization follows the currently verified account and can be revoked', () => {
  const authorization = createCloudSyncAuthorization();

  assert.strictEqual(authorization.isVerifiedFor('account-a'), false);
  authorization.verify('account-a');
  assert.strictEqual(authorization.isVerifiedFor('account-a'), true);
  assert.strictEqual(authorization.isVerifiedFor('account-b'), false);

  authorization.invalidate();
  assert.strictEqual(authorization.isVerifiedFor('account-a'), false);
});

test('reconciliation revisions become stale after an auth boundary or newer verification', () => {
  const authorization = createCloudSyncAuthorization();
  const initialRevision = authorization.captureRevision();
  assert.strictEqual(authorization.isCurrentRevision(initialRevision), true);

  authorization.invalidate();
  assert.strictEqual(authorization.isCurrentRevision(initialRevision), false);

  const signedOutRevision = authorization.captureRevision();
  authorization.verify('account-b');
  assert.strictEqual(authorization.isCurrentRevision(signedOutRevision), false);
});

test('an async cleanup cannot authorize adoption after the signed-in owner changes', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-a');
  const revision = authorization.captureRevision();
  let resolveOwner!: (ownerId: string | null) => void;
  const currentOwner = new Promise<string | null>(resolve => { resolveOwner = resolve; });
  const check = isCurrentAuthorizedUser(
    authorization,
    revision,
    'account-a',
    () => currentOwner,
  );

  authorization.invalidate();
  resolveOwner('account-a');

  assert.strictEqual(await check, false);
});

test('an async cleanup cannot authorize adoption for a different live owner', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-a');
  const revision = authorization.captureRevision();

  assert.strictEqual(
    await isCurrentAuthorizedUser(authorization, revision, 'account-a', async () => 'account-b'),
    false,
  );
  assert.strictEqual(
    await isCurrentAuthorizedUser(authorization, revision, 'account-a', async () => 'account-a'),
    true,
  );
});

test('account adoption commits only after cleanup finishes and only once', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-b');
  const revision = authorization.captureRevision();
  let startCleanup!: () => void;
  let finishCleanup!: () => void;
  const cleanupStarted = new Promise<void>(resolve => { startCleanup = resolve; });
  const cleanupDelay = new Promise<void>(resolve => { finishCleanup = resolve; });
  let commitCount = 0;

  const operation = commitOwnerChangeAfterCleanup(
    authorization,
    revision,
    'account-b',
    async () => 'account-b',
    async commit => {
      startCleanup();
      await cleanupDelay;
      commit();
      commit();
    },
    () => { commitCount += 1; },
  );
  await cleanupStarted;

  assert.strictEqual(commitCount, 0);
  finishCleanup();
  assert.strictEqual(await operation, true);
  assert.strictEqual(commitCount, 1);
});

test('an owner change that declines the commit must not report a successful adoption', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-b');
  const revision = authorization.captureRevision();
  let commitCalls = 0;
  const committed = await commitOwnerChangeAfterCleanup(
    authorization,
    revision,
    'account-b',
    async () => 'account-b',
    async commit => { commit(); },
    () => { commitCalls += 1; return false; },
  );
  assert.strictEqual(commitCalls, 1);
  assert.strictEqual(committed, false, 'a refused adoption cannot verify the owner');
});

test('a stale owner prevents account cleanup and adoption commit', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-b');
  let cleanupCount = 0;
  let commitCount = 0;

  const committed = await commitOwnerChangeAfterCleanup(
    authorization,
    authorization.captureRevision(),
    'account-b',
    async () => 'account-c',
    async commit => { cleanupCount += 1; commit(); },
    () => { commitCount += 1; },
  );

  assert.strictEqual(committed, false);
  assert.strictEqual(cleanupCount, 0);
  assert.strictEqual(commitCount, 0);
});

test('authorization invalidated while cleanup is pending prevents a late commit', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-b');
  const revision = authorization.captureRevision();
  let finishCleanup!: () => void;
  let cleanupStarted!: () => void;
  const cleanupReached = new Promise<void>(resolve => { cleanupStarted = resolve; });
  const cleanupDelay = new Promise<void>(resolve => { finishCleanup = resolve; });
  let commitCount = 0;

  const pending = commitOwnerChangeAfterCleanup(
    authorization,
    revision,
    'account-b',
    async () => 'account-b',
    async commit => {
      cleanupStarted();
      await cleanupDelay;
      commit();
    },
    () => { commitCount += 1; },
  );
  await cleanupReached;
  authorization.invalidate();
  finishCleanup();

  assert.strictEqual(await pending, false);
  assert.strictEqual(commitCount, 0);
});

test('failed account cleanup cannot run its adoption commit', async () => {
  const authorization = createCloudSyncAuthorization();
  authorization.verify('account-b');
  let commitCount = 0;

  await assert.rejects(commitOwnerChangeAfterCleanup(
    authorization,
    authorization.captureRevision(),
    'account-b',
    async () => 'account-b',
    async () => { throw new Error('cleanup failed'); },
    () => { commitCount += 1; },
  ), /cleanup failed/);
  assert.strictEqual(commitCount, 0);
});

test('a getUser result cannot verify an owner after the auth session changes during lookup', async () => {
  let currentSessionVersion = 4;
  let boundaryInProgress = false;
  let resolveLookup!: (userId: string | null) => void;
  const pendingLookup = new Promise<string | null>(resolve => { resolveLookup = resolve; });
  const lookupSessionVersion = currentSessionVersion;
  const check = pendingLookup.then(resolvedUserId => isAuthOwnerLookupCurrent(
    'account-a',
    resolvedUserId,
    lookupSessionVersion,
    currentSessionVersion,
    boundaryInProgress,
  ));

  currentSessionVersion += 1;
  resolveLookup('account-a');
  assert.strictEqual(await check, false);
  assert.strictEqual(isAuthOwnerLookupCurrent('account-a', 'account-a', 4, 4, true), false);
  assert.strictEqual(isAuthOwnerLookupCurrent('account-a', 'account-b', 4, 4, false), false);
  assert.strictEqual(isAuthOwnerLookupCurrent('account-a', 'account-a', 4, 4, false), true);
});

import { createCloudSyncAuthorization } from '../src/supabase/cloudSyncAuthorization';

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

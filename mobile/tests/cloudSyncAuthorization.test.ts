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

import { canStartActiveRepForCurrentOwner, type ActiveRepOwner } from '../src/shared/lib/activeRepPersistence';
import { getStartRepBlock } from '../src/shared/lib/startRepGate';

// Home's start controls must explain a refused start. The reason may never disagree
// with the guard that actually refuses it.

test('start gate: a signed-out device with no account cache can start a rep', () => {
  assert.strictEqual(getStartRepBlock(null, null, true), null);
  assert.strictEqual(getStartRepBlock('legacy-unknown', null, true), null);
});

test('start gate: a signed-out device whose cache belongs to an account needs sign-in, not a silent refusal', () => {
  assert.strictEqual(getStartRepBlock('acct-a', null, true), 'signInRequired');
});

test('start gate: a signed-in account whose cache is not its own is a named mismatch, never syncing', () => {
  assert.strictEqual(getStartRepBlock('legacy-unknown', 'acct-a', true), 'ownerMismatch');
  assert.strictEqual(getStartRepBlock('acct-b', 'acct-a', true), 'ownerMismatch');
  assert.strictEqual(getStartRepBlock('acct-a', 'acct-a', true), null);
});

test('start gate: an empty cache is not a mismatch -- a signed-in reinstall can start offline', () => {
  // Reinstall keeps the keychain session and deletes the local cache, so the first
  // launch is signed in with no owner tag. Starting must not wait for a cloud pull.
  assert.strictEqual(getStartRepBlock(null, 'acct-a', true), null);
});

test('start gate: an owned account cache still blocks a different signed-in account', () => {
  assert.strictEqual(getStartRepBlock('acct-b', 'acct-a', true), 'ownerMismatch');
});

test('start gate: syncing is reported only while auth identity is unresolved', () => {
  const cacheOwners: ActiveRepOwner[] = [null, 'legacy-unknown', 'acct-a', 'acct-b'];
  const authOwners: Array<string | null> = [null, 'acct-a', 'acct-b'];
  for (const cacheOwner of cacheOwners) {
    for (const authOwner of authOwners) {
      assert.notStrictEqual(
        getStartRepBlock(cacheOwner, authOwner, true),
        'syncing',
        `resolved identity must not report syncing: cache=${String(cacheOwner)} auth=${String(authOwner)}`,
      );
    }
  }
});

test('start gate: unresolved identity is syncing, never a sign-in prompt', () => {
  assert.strictEqual(getStartRepBlock(null, null, false), 'syncing');
  assert.strictEqual(getStartRepBlock('acct-a', null, false), 'syncing');
  assert.strictEqual(getStartRepBlock('acct-a', 'acct-a', false), 'syncing');
});

test('start gate: every block reason agrees with canStartActiveRepForCurrentOwner across all owner states', () => {
  const cacheOwners: ActiveRepOwner[] = [null, 'legacy-unknown', 'acct-a', 'acct-b'];
  const authOwners: Array<string | null> = [null, 'acct-a', 'acct-b'];
  for (const cacheOwner of cacheOwners) {
    for (const authOwner of authOwners) {
      for (const resolved of [true, false]) {
        const allowed = canStartActiveRepForCurrentOwner(cacheOwner, authOwner, resolved);
        const block = getStartRepBlock(cacheOwner, authOwner, resolved);
        assert.strictEqual(
          block === null,
          allowed,
          `cache=${String(cacheOwner)} auth=${String(authOwner)} resolved=${resolved} block=${String(block)}`,
        );
      }
    }
  }
});

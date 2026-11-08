import { clearAnalyticsIdentityForOwner } from '../src/shared/lib/posthog';
import { clearTrialWelcomeOwnerFor, getTrialWelcomeOwner, setTrialWelcomeOwner } from '../src/storage/trialNotices';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const ANALYTICS_KEY = 'tempo_posthog_identity';

function fakeIdentityStorage(initial?: string, options: { failRemove?: boolean } = {}) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(ANALYTICS_KEY, initial);
  return {
    values,
    async getItem(key: string) { return values.get(key) ?? null; },
    async removeItem(key: string) {
      if (options.failRemove) return;
      values.delete(key);
    },
  };
}

test('confirmed deletion removes only the deleted owner analytics identity', async () => {
  const matching = fakeIdentityStorage(JSON.stringify({ user_id: 'account-a', analytics_id: 'id-a' }));
  await clearAnalyticsIdentityForOwner('account-a', matching);
  assert.strictEqual(matching.values.has(ANALYTICS_KEY), false);

  const other = fakeIdentityStorage(JSON.stringify({ user_id: 'account-b', analytics_id: 'id-b' }));
  await clearAnalyticsIdentityForOwner('account-a', other);
  assert.strictEqual(other.values.get(ANALYTICS_KEY), JSON.stringify({ user_id: 'account-b', analytics_id: 'id-b' }));
});

test('confirmed deletion preserves unknown-owner and malformed analytics identities', async () => {
  for (const raw of [
    JSON.stringify({ analytics_id: 'id-a' }),
    JSON.stringify({ user_id: null, analytics_id: 'id-a' }),
    JSON.stringify({ user_id: 'account-b', analytics_id: 'id-a' }),
    'not json',
  ]) {
    const storage = fakeIdentityStorage(raw);
    await clearAnalyticsIdentityForOwner('account-a', storage);
    assert.strictEqual(storage.values.get(ANALYTICS_KEY), raw);
  }
});

test('confirmed deletion verifies analytics identity removal', async () => {
  const storage = fakeIdentityStorage(JSON.stringify({ user_id: 'account-a', analytics_id: 'id-a' }), { failRemove: true });
  await assert.rejects(clearAnalyticsIdentityForOwner('account-a', storage), /analytics identity removal verification failed/);
  assert.strictEqual(storage.values.get(ANALYTICS_KEY), JSON.stringify({ user_id: 'account-a', analytics_id: 'id-a' }));
});

test('confirmed deletion clears only the deleted owner Day 7 welcome record', async () => {
  await setTrialWelcomeOwner('account-a');
  await clearTrialWelcomeOwnerFor('account-a');
  assert.strictEqual(await getTrialWelcomeOwner(), null);

  await setTrialWelcomeOwner('account-b');
  await clearTrialWelcomeOwnerFor('account-a');
  assert.strictEqual(await getTrialWelcomeOwner(), 'account-b');

  await clearTrialWelcomeOwnerFor('account-b');
  assert.strictEqual(await getTrialWelcomeOwner(), null);
});

test('the trial reminder owner is retained by design after account deletion', () => {
  // The reminder owner survives sign-out and account deletion because Apple still
  // bills the Apple ID. Nothing in the confirmed-deletion path clears it.
  const fs = require('node:fs');
  const path = require('node:path');
  const appRoot = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = appRoot.indexOf('const handleDeleteAccount');
  const end = appRoot.indexOf('// Deep-link handler', start);
  assert.ok(start >= 0 && end > start, 'the deletion handler must be present');
  const deletion = appRoot.slice(start, end);
  assert.ok(!deletion.includes('setTrialReminderOwner('));

  // The owner-scoped Day 7 and analytics clears are part of the marker-bound
  // storage cleanup, so a failure leaves a retryable confirmed marker.
  const storageIndex = fs.readFileSync(path.join(__dirname, '../src/storage/index.ts'), 'utf8');
  assert.match(storageIndex, /clearSecondaryCopiesForDeletion: async \(ownerId: string, confirmedMarker: string\) => \{/);
  const markerCheck = storageIndex.indexOf('ACCOUNT_RESET_PENDING_KEY) !== confirmedMarker');
  const analyticsClear = storageIndex.indexOf('clearAnalyticsIdentityForOwner(ownerId)');
  const trialClear = storageIndex.indexOf('clearTrialWelcomeOwnerFor(ownerId)');
  assert.ok(markerCheck >= 0, 'the secondary cleanup must check the confirmed marker');
  assert.ok(analyticsClear > markerCheck && trialClear > analyticsClear, 'the marker check must precede both clears');
});

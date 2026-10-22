import assert from 'assert';
import { createRevenueCatIdentity, type IdentitySdk } from '../src/modules/revenueCat';

declare const test: (name: string, fn: () => void) => void;

// Fake SDK that records each call. `anonymous` tracks the SDK's current identity.
function fakeSdk(options: { anonymous?: boolean; failLogIns?: number } = {}) {
  const calls: string[] = [];
  let anonymous = options.anonymous ?? true;
  let failLogIns = options.failLogIns ?? 0;
  const sdk: IdentitySdk = {
    async logIn(appUserID) {
      calls.push(`logIn:${appUserID}`);
      if (failLogIns > 0) {
        failLogIns -= 1;
        throw new Error('offline');
      }
      anonymous = false;
      return undefined;
    },
    async logOut() {
      calls.push('logOut');
      anonymous = true;
      return undefined;
    },
    async isAnonymous() {
      return anonymous;
    },
  };
  return { sdk, calls };
}

test('signing in logs in once; syncing the same account again does nothing', async () => {
  const { sdk, calls } = fakeSdk();
  const sync = createRevenueCatIdentity(async () => sdk);
  await sync('user-a');
  await sync('user-a');
  assert.deepStrictEqual(calls, ['logIn:user-a']);
});

test('signing out of an identified session logs out', async () => {
  const { sdk, calls } = fakeSdk();
  const sync = createRevenueCatIdentity(async () => sdk);
  await sync('user-a');
  await sync(null);
  assert.deepStrictEqual(calls, ['logIn:user-a', 'logOut']);
});

test('signing out while already anonymous does not call logOut', async () => {
  const { sdk, calls } = fakeSdk();
  const sync = createRevenueCatIdentity(async () => sdk);
  await sync(null);
  assert.deepStrictEqual(calls, []);
});

test('a failed sign-in is retried on the next sync', async () => {
  const { sdk, calls } = fakeSdk({ failLogIns: 1 });
  const sync = createRevenueCatIdentity(async () => sdk);
  await sync('user-a');
  await sync('user-a');
  assert.deepStrictEqual(calls, ['logIn:user-a', 'logIn:user-a']);
});

test('a sign-out queued behind a slow sign-in runs after it', async () => {
  let finishSignIn!: () => void;
  const signInDone = new Promise<void>(resolve => {
    finishSignIn = resolve;
  });
  const calls: string[] = [];
  const sdk: IdentitySdk = {
    async logIn(appUserID) {
      calls.push(`start:${appUserID}`);
      await signInDone;
      calls.push(`end:${appUserID}`);
      return undefined;
    },
    async logOut() {
      calls.push('logOut');
      return undefined;
    },
    async isAnonymous() {
      return false;
    },
  };
  const sync = createRevenueCatIdentity(async () => sdk);
  const signIn = sync('user-a');
  const signOut = sync(null);
  finishSignIn();
  await Promise.all([signIn, signOut]);
  assert.deepStrictEqual(calls, ['start:user-a', 'end:user-a', 'logOut']);
});

test('without an SDK (Android, Expo Go, no key) syncing is a silent no-op', async () => {
  const sync = createRevenueCatIdentity(async () => null);
  await assert.doesNotReject(sync('user-a'));
  await assert.doesNotReject(sync(null));
});

// TEM-316: offline sign-out queues a Live Activity release and sends it after reconnect.
import { createHash } from 'crypto';
import { hashReleaseKey, validateActivityReleasePayload } from '../supabase/functions/_shared/liveActivityGuards';

const Module = require('module');
// A private store, so this file never shares the runner's AsyncStorage stub with other tests.
const disk = new Map<string, string>();
const AsyncStorage = {
  getItem: async (key: string) => disk.get(key) ?? null,
  setItem: async (key: string, value: string) => { disk.set(key, value); },
  removeItem: async (key: string) => { disk.delete(key); },
};

// The Keychain outlives a reinstall; AsyncStorage does not.
const keychainDisk = new Map<string, string>();
const keychain = {
  getItemAsync: async (key: string) => keychainDisk.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => { keychainDisk.set(key, value); },
};

type InvokeResult = { error: null | { context?: { status?: number } } };
const state = {
  invocations: [] as Array<{ name: string; body: Record<string, string> }>,
  respond: (() => ({ error: null })) as () => InvokeResult,
  /** Null means no account is signed in on the device. */
  session: null as null | { user: { id: string } },
};

function loadRelease(): typeof import('../src/supabase/liveActivityRelease') {
  const originalLoad = Module._load;
  Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
    if (/liveActivityRelease\.ts$/.test(parent?.filename ?? '')) {
      if (request === './client') {
        return {
          isSupabaseConfigured: true,
          supabase: { auth: { getSession: async () => ({ data: { session: state.session } }) }, functions: { invoke: async (name: string, options: { body: Record<string, string> }) => {
            state.invocations.push({ name, body: options.body });
            return state.respond();
          } } },
        };
      }
      if (request === '../storage/deviceId') return { getDeviceId: async () => 'device-abcdefgh' };
      // The runner's stub makes a new store per require; share one so a "restart" sees the same disk.
      if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
      if (request === 'expo-secure-store') return keychain;
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve('../src/supabase/liveActivityRelease')];
    return require('../src/supabase/liveActivityRelease');
  } finally {
    Module._load = originalLoad;
  }
}

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

const OFFLINE: InvokeResult = { error: { context: undefined } };
const PENDING = 'tempo.liveActivityPendingReleases.v1';

async function reset() {
  await AsyncStorage.removeItem('tempo.liveActivityReleaseKeys.v1');
  keychainDisk.clear();
  state.invocations = [];
  state.respond = () => ({ error: null });
  state.session = null;
}

async function pending() {
  return JSON.parse((await keychain.getItemAsync(PENDING)) ?? '[]');
}

test('the registered hash is the SHA-256 of the key the release later sends', async () => {
  await reset();
  const release = loadRelease();
  const hash = await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  assert.strictEqual(await release.getLiveActivityReleaseKeyHash('activity-abcdefgh'), hash, 'a resumed rep reuses its key');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  await release.flushLiveActivityReleases();
  const sent = state.invocations[0];
  assert.strictEqual(sent.name, 'release-live-activity-push');
  assert.strictEqual(sent.body.deviceId, 'device-abcdefgh');
  assert.strictEqual(createHash('sha256').update(sent.body.releaseKey).digest('hex'), hash);
  assert.strictEqual(await hashReleaseKey(sent.body.releaseKey), hash, 'server hash matches the device hash');
  assert.ok(validateActivityReleasePayload(sent.body).ok, 'server accepts the payload the device sends');
});

test('a rep with no release key cannot queue, so sign-out still refuses', async () => {
  await reset();
  const release = loadRelease();
  assert.strictEqual(await release.hasLiveActivityReleaseKey('activity-legacy1'), false);
  await assert.rejects(release.queueLiveActivityRelease('activity-legacy1'), /no release key/i);
  assert.deepStrictEqual(await pending(), []);
});

test('reconnect: an offline flush keeps the release and the next flush sends it', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  state.respond = () => OFFLINE;
  await release.flushLiveActivityReleases();
  assert.strictEqual((await pending()).length, 1, 'still queued while offline');
  state.respond = () => ({ error: { context: { status: 500 } } });
  await release.flushLiveActivityReleases();
  assert.strictEqual((await pending()).length, 1, 'a server error retries too');
  state.respond = () => ({ error: null });
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(await pending(), [], 'cleared once the server confirms');
});

test('restart: a release queued before the app restarts is sent by the new process', async () => {
  await reset();
  const before = loadRelease();
  await before.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await before.queueLiveActivityRelease('activity-abcdefgh');
  const after = loadRelease();
  await after.flushLiveActivityReleases();
  assert.strictEqual(state.invocations.length, 1);
  assert.strictEqual(state.invocations[0].body.activityId, 'activity-abcdefgh');
  assert.deepStrictEqual(await pending(), []);
});

test('failed sign-out rollback: a discarded release is never sent', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  await release.discardLiveActivityRelease('activity-abcdefgh');
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(state.invocations, []);
});

test('a rejected payload (400) is dropped instead of retried forever', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  state.respond = () => ({ error: { context: { status: 400 } } });
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(await pending(), []);
});

test('401, 404 and 429 keep the release queued for a retry', async () => {
  for (const status of [401, 404, 429]) {
    await reset();
    const release = loadRelease();
    await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
    await release.queueLiveActivityRelease('activity-abcdefgh');
    state.respond = () => ({ error: { context: { status } } });
    await release.flushLiveActivityReleases();
    assert.strictEqual((await pending()).length, 1, `status ${status} retries`);
  }
});

test('interruption: an unconfirmed release is not sent while the queuing account is still signed in', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  state.session = { user: { id: 'user-a' } };
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(state.invocations, [], 'a retry tick mid sign-out must not kill a row that may be kept');
  assert.strictEqual((await pending()).length, 1);
  state.session = null;
  await release.flushLiveActivityReleases();
  assert.strictEqual(state.invocations.length, 1, 'a crash after local sign-out still releases on the next launch');
});

test('stale owner: a confirmed release is sent even after another account signs in', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await release.queueLiveActivityRelease('activity-abcdefgh');
  await release.confirmLiveActivityRelease('activity-abcdefgh');
  state.session = { user: { id: 'user-b' } };
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(state.invocations.map(call => call.body.activityId), ['activity-abcdefgh']);
  assert.deepStrictEqual(await pending(), []);
});

test('queue writes are serialized: concurrent queues are both kept', async () => {
  await reset();
  const release = loadRelease();
  await release.getLiveActivityReleaseKeyHash('activity-aaaaaaaa');
  await release.getLiveActivityReleaseKeyHash('activity-bbbbbbbb');
  await Promise.all([
    release.queueLiveActivityRelease('activity-aaaaaaaa'),
    release.queueLiveActivityRelease('activity-bbbbbbbb'),
  ]);
  assert.strictEqual((await pending()).length, 2, 'concurrent queues both persist');
});

test('stale owner: each activity has its own key, so one release cannot match another row', async () => {
  await reset();
  const release = loadRelease();
  const oldHash = await release.getLiveActivityReleaseKeyHash('activity-oldowner');
  const newHash = await release.getLiveActivityReleaseKeyHash('activity-newowner');
  assert.notStrictEqual(oldHash, newHash);
  await release.queueLiveActivityRelease('activity-oldowner');
  await release.flushLiveActivityReleases();
  assert.deepStrictEqual(state.invocations.map(call => call.body.activityId), ['activity-oldowner']);
});

test('server guard rejects a malformed release key', () => {
  const base = { activityId: 'activity-abcdefgh', deviceId: 'device-abcdefgh' };
  assert.strictEqual(validateActivityReleasePayload({ ...base }).ok, false);
  assert.strictEqual(validateActivityReleasePayload({ ...base, releaseKey: 'short' }).ok, false);
  assert.strictEqual(validateActivityReleasePayload({ ...base, releaseKey: 'A'.repeat(64) }).ok, false);
  assert.strictEqual(validateActivityReleasePayload({ ...base, releaseKey: 'a'.repeat(64) }).ok, true);
});

test('reinstall: a queued release survives the app data being wiped', async () => {
  await reset();
  const before = loadRelease();
  await before.getLiveActivityReleaseKeyHash('activity-abcdefgh');
  await before.queueLiveActivityRelease('activity-abcdefgh');
  await before.confirmLiveActivityRelease('activity-abcdefgh');
  disk.clear(); // iOS deletes app storage on uninstall but keeps the Keychain.
  const after = loadRelease();
  await after.flushLiveActivityReleases();
  assert.deepStrictEqual(state.invocations.map(call => call.body.activityId), ['activity-abcdefgh']);
});

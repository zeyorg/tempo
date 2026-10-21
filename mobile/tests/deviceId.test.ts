const Module = require('module');
const legacyStorage = new Map();
const secureStorage = new Map();
let generatedIds = 0;
let platform = 'ios';

function createUuid() {
  return `00000000-0000-4000-8000-${String(++generatedIds).padStart(12, '0')}`;
}

function loadDeviceIdModule() {
  const previousLoad = Module._load;
  const modulePath = require.resolve('../src/storage/deviceId');
  const previousModule = require.cache[modulePath];
  Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.endsWith('src\\storage\\deviceId.ts') || parent?.filename.endsWith('src/storage/deviceId.ts')) {
      if (request === '@react-native-async-storage/async-storage') {
        return {
          __esModule: true,
          default: {
            getItem: async (key: string) => legacyStorage.get(key) ?? null,
            setItem: async (key: string, value: string) => { legacyStorage.set(key, value); },
            removeItem: async (key: string) => { legacyStorage.delete(key); },
          },
        };
      }
      if (request === 'expo-crypto') {
        return { randomUUID: createUuid };
      }
      if (request === 'expo-secure-store') {
        return {
          getItemAsync: async (key: string) => secureStorage.get(key) ?? null,
          setItemAsync: async (key: string, value: string) => { secureStorage.set(key, value); },
        };
      }
      if (request === 'react-native') {
        return { Platform: { OS: platform } };
      }
    }
    return previousLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[modulePath];
    return require(modulePath);
  } finally {
    Module._load = previousLoad;
    if (previousModule) require.cache[modulePath] = previousModule;
    else delete require.cache[modulePath];
  }
}

let deviceIdStore = loadDeviceIdModule();

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('device id: concurrent requests share one generated, persisted installation id', async () => {
  const [first, second] = await Promise.all([deviceIdStore.getDeviceId(), deviceIdStore.getDeviceId()]);
  assert.strictEqual(first, second);
  assert.strictEqual(generatedIds, 1);
  assert.strictEqual(secureStorage.get('tempo_live_activity_device_id'), first);
  assert.strictEqual(legacyStorage.has('tempo_live_activity_device_id'), false);
});

test('device id: a relaunch reuses the persisted installation id', async () => {
  deviceIdStore = loadDeviceIdModule();
  assert.strictEqual(await deviceIdStore.getDeviceId(), secureStorage.get('tempo_live_activity_device_id'));
  assert.strictEqual(generatedIds, 1);
});

test('device id: malformed secure identifiers are replaced before server use', async () => {
  secureStorage.set('tempo_live_activity_device_id', 'bad id');
  deviceIdStore = loadDeviceIdModule();
  const fresh = await deviceIdStore.getDeviceId();
  assert.match(fresh, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.strictEqual(secureStorage.get('tempo_live_activity_device_id'), fresh);
  assert.strictEqual(generatedIds, 2);
});

test('device id: migrates the prior AsyncStorage id before using a new capability', async () => {
  const priorId = '11111111-1111-4111-8111-111111111111';
  secureStorage.delete('tempo_live_activity_device_id');
  legacyStorage.set('tempo_live_activity_device_id', priorId);
  deviceIdStore = loadDeviceIdModule();

  assert.strictEqual(await deviceIdStore.getDeviceId(), priorId);
  assert.strictEqual(secureStorage.get('tempo_live_activity_device_id'), priorId);
  assert.strictEqual(legacyStorage.has('tempo_live_activity_device_id'), false);
  assert.strictEqual(generatedIds, 2);
});

test('device id: web keeps its platform fallback in AsyncStorage', async () => {
  platform = 'web';
  secureStorage.delete('tempo_live_activity_device_id');
  legacyStorage.delete('tempo_live_activity_device_id');
  deviceIdStore = loadDeviceIdModule();
  const id = await deviceIdStore.getDeviceId();

  assert.strictEqual(legacyStorage.get('tempo_live_activity_device_id'), id);
  assert.strictEqual(secureStorage.has('tempo_live_activity_device_id'), false);
  assert.strictEqual(generatedIds, 3);
  platform = 'ios';
});

test('device id: test module loading preserves surrounding mocks and the production module cache', () => {
  const modulePath = require.resolve('../src/storage/deviceId');
  const previousLoader = Module._load;
  const previousModule = require.cache[modulePath];

  loadDeviceIdModule();

  assert.strictEqual(Module._load, previousLoader);
  assert.strictEqual(require.cache[modulePath], previousModule);
});

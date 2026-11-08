const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');

// Stub native-only Expo modules so logic that transitively uses them (e.g. createId
// via expo-crypto) is testable under plain Node.
const Module = require('module');
const originalLoad = Module._load;
const linkingMock = {
  calls: [],
  _validateURL(url) { if (!url) throw new Error('invalid URL'); },
  openURL(url) { this._validateURL(url); this.calls.push(url); return Promise.resolve(); },
};
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'expo-crypto') {
    return {
      getRandomBytes: (length) => require('crypto').randomBytes(length),
      CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
      digestStringAsync: async (_algorithm, value) => require('crypto').createHash('sha256').update(value).digest('hex'),
    };
  }
  if (request === 'react-native-url-polyfill/auto') {
    return {};
  }
  if (request === 'react-native') {
    return {
      Alert: { alert: () => {}, prompt: () => {} },
      Linking: linkingMock,
      AppState: { addEventListener: () => ({ remove: () => {} }), currentState: 'active' },
      Platform: { OS: 'ios', select: values => values?.ios ?? values?.default },
    };
  }
  if (request === 'expo-linking') {
    return {
      parse: url => {
        const parsed = new URL(url);
        const hash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
        return { queryParams: Object.fromEntries(new URLSearchParams(parsed.search || hash)) };
      },
      createURL: path => `tempo://${path}`,
    };
  }
  if (request === 'expo-web-browser') {
    return { maybeCompleteAuthSession: () => {}, openAuthSessionAsync: async () => ({ type: 'cancel' }) };
  }
  if (request === '@react-native-async-storage/async-storage') {
    // The real package reaches for `window` and throws under plain Node. An
    // in-memory store keeps native-cancellation retry records testable.
    const store = new Map();
    const asyncStorage = {
      getItem: async key => store.get(key) ?? null,
      setItem: async (key, value) => { store.set(key, String(value)); },
      removeItem: async key => { store.delete(key); },
      getAllKeys: async () => [...store.keys()],
      clear: async () => { store.clear(); },
      multiGet: async keys => keys.map(key => [key, store.get(key) ?? null]),
      multiSet: async pairs => { for (const [key, value] of pairs) store.set(key, String(value)); },
      multiRemove: async keys => { for (const key of keys) store.delete(key); },
    };
    return { __esModule: true, default: asyncStorage, ...asyncStorage };
  }
  if (request === 'expo-secure-store') {
    const store = new Map();
    return {
      getItemAsync: async key => store.get(key) ?? null,
      setItemAsync: async (key, value) => { store.set(key, value); },
      deleteItemAsync: async key => { store.delete(key); },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

require.extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: filename,
  });

  module._compile(output.outputText, filename);
};

// A test that never settles must not end the run quietly: Node exits with code 0
// once nothing is left to wait for, and the tests after it would never run. Each
// test gets this long before it fails by name; the remaining tests still run.
const TEST_TIMEOUT_MS = 30_000;

// Captured before any test runs, so a test that replaces the global timers
// cannot break the runner's own timeouts.
const nativeSetTimeout = globalThis.setTimeout;
const nativeClearTimeout = globalThis.clearTimeout;

// Captured at load, before any test runs. Restored by assignment after each test: on Node 24
// `delete process.env.TZ` leaves the zone unchanged, so a test that changes it would leak into the rest.
const hostTimeZone = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

function withTimeout(promise, name, timeoutMs) {
  let timer;
  const timedOut = new Promise((_, reject) => {
    timer = nativeSetTimeout(() => {
      reject(new Error(`"${name}" did not finish within ${timeoutMs} ms`));
    }, timeoutMs);
  });
  return Promise.race([promise, timedOut]).finally(() => nativeClearTimeout(timer));
}

// Runs tests one at a time, in order -- NOT fired concurrently. Some tests (e.g.
// cloudSync.test.ts) monkey-patch the shared supabase client singleton for the
// duration of the test; running tests concurrently let one test's patch stomp
// another's mid-flight.
/**
 * @param {Array<{ name: string, fn: () => unknown }>} tests
 * @param {{ timeoutMs?: number, log?: Pick<Console, 'log' | 'error'> }} [options]
 */
async function runQueued(tests, { timeoutMs = TEST_TIMEOUT_MS, log = console } = {}) {
  const passed = [];
  const failed = [];
  for (const { name, fn } of tests) {
    try {
      await withTimeout(Promise.resolve().then(fn), name, timeoutMs);
      passed.push(name);
      log.log(`ok - ${name}`);
    } catch (error) {
      failed.push(name);
      log.error(`not ok - ${name}`);
      log.error(error);
    } finally {
      process.env.TZ = hostTimeZone;
    }
  }
  return { passed, failed, total: tests.length };
}

function isTestRunSuccessful({ passed, failed, total }) {
  return total > 0 && failed.length === 0 && passed.length === total;
}

async function main() {
  // Stays 1 unless every test finishes and passes, so an early exit cannot look like a pass.
  process.exitCode = 1;

  // Tests are registered (queued) here at require-time, then run by runQueued.
  const queuedTests = [];
  global.test = (name, fn) => {
    queuedTests.push({ name, fn });
  };
  global.assert = assert;

  const testFiles = fs
    .readdirSync(__dirname)
    .filter(file => file.endsWith('.test.ts') && (!process.env.TEMPO_TEST_FILE || file.includes(process.env.TEMPO_TEST_FILE)))
    .sort();
  for (const file of testFiles) {
    require(path.join(__dirname, file));
  }

  const selectedTests = process.env.TEMPO_TEST_NAME
    ? queuedTests.filter(({ name }) => name.includes(process.env.TEMPO_TEST_NAME))
    : queuedTests;
  const { passed, failed, total } = await runQueued(selectedTests);
  console.log(`\n${passed.length} passed, ${failed.length} failed, ${total} total`);
  if (isTestRunSuccessful({ passed, failed, total })) process.exitCode = 0;
}

module.exports = { isTestRunSuccessful, runQueued };

// Only the entry point runs the suite. Test files that import this module for
// runQueued must not start a second run.
if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

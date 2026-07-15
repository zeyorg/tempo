const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');

// Stub native-only Expo modules so logic that transitively uses them (e.g. createId
// via expo-crypto) is testable under plain Node.
const Module = require('module');
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'expo-crypto') {
    return { getRandomBytes: (length) => require('crypto').randomBytes(length) };
  }
  if (request === 'react-native-url-polyfill/auto') {
    return {};
  }
  if (request === 'react-native') {
    return {
      Alert: { alert: () => {}, prompt: () => {} },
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

// Tests are registered (queued) here at require-time but run one at a time,
// in order, below -- NOT fired concurrently. Some tests (e.g. cloudSync.test.ts)
// monkey-patch the shared supabase client singleton for the duration of the
// test; running tests concurrently let one test's patch stomp another's
// mid-flight (surfaced when a second file started doing the same thing).
const queuedTests = [];
global.test = (name, fn) => {
  queuedTests.push({ name, fn });
};

global.assert = assert;

const testFiles = fs
  .readdirSync(__dirname)
  .filter(file => file.endsWith('.test.ts'))
  .sort();

for (const file of testFiles) {
  require(path.join(__dirname, file));
}

(async () => {
  let failed = false;
  for (const { name, fn } of queuedTests) {
    try {
      await fn();
      console.log(`ok - ${name}`);
    } catch (error) {
      console.error(`not ok - ${name}`);
      console.error(error);
      failed = true;
    }
  }
  if (failed) process.exitCode = 1;
})();

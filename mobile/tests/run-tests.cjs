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

const asyncTests = [];
global.test = (name, fn) => {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      asyncTests.push(result.then(
        () => console.log(`ok - ${name}`),
        error => {
          console.error(`not ok - ${name}`);
          throw error;
        },
      ));
    } else {
      console.log(`ok - ${name}`);
    }
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
};

global.assert = assert;

const testFiles = fs
  .readdirSync(__dirname)
  .filter(file => file.endsWith('.test.ts'))
  .sort();

for (const file of testFiles) {
  require(path.join(__dirname, file));
}

Promise.all(asyncTests).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

const coordinationModule = require('module');
declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

test('backup keep and delete serialize across production storage exports', async () => {
  const values = new Map<string, string>();
  const key = 'tempo_legacy_local_backup';
  values.set(key, JSON.stringify({ version: 1, status: 'pending', ownerId: 'owner', savedAt: 1, missingReps: 0, missingNotes: 0, legacy: { sessions: [], onboardingComplete: true } }));
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  let hold = true;
  const fake = {
    getItem: async (name: string) => {
      const value = values.get(name) ?? null;
      if (name === key && hold) { hold = false; started(); await paused; }
      return value;
    },
    setItem: async (name: string, value: string) => { values.set(name, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (name: string) => { values.delete(name); },
  };
  const original = coordinationModule._load;
  const modulePath = require.resolve('../src/storage/index');
  const cached = require.cache[modulePath];
  coordinationModule._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fake };
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  try { delete require.cache[modulePath]; storage = require(modulePath); }
  finally { coordinationModule._load = original; if (cached) require.cache[modulePath] = cached; else delete require.cache[modulePath]; }
  const keeping = storage.keepLegacyBackup();
  await entered;
  const deleting = storage.deleteLegacyBackup();
  let deleteFinished = false;
  void deleting.then(() => { deleteFinished = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const completedBeforeRelease = deleteFinished;
  release();
  await Promise.all([keeping, deleting]);
  assert.strictEqual(completedBeforeRelease, false, 'delete must wait for in-flight keep');
  assert.strictEqual(values.has(key), false, 'a completed delete must not resurrect the backup');
});

test('reset preparation waits for an in-flight primary save and a failed operation does not poison the queue', async () => {
  const values = new Map<string, string>();
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  let failMarker = false;
  const fake = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (key === 'tempo_user_state') { started(); await paused; }
      if (key === 'tempo_account_reset_pending' && failMarker) throw new Error('synthetic failure');
      values.set(key, value);
    },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const original = coordinationModule._load;
  const modulePath = require.resolve('../src/storage/index');
  const cached = require.cache[modulePath];
  coordinationModule._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename.replace(/\\/g, '/').endsWith('/src/storage/index.ts') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fake };
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  try { delete require.cache[modulePath]; storage = require(modulePath); }
  finally { coordinationModule._load = original; if (cached) require.cache[modulePath] = cached; else delete require.cache[modulePath]; }
  const state = { sessions: [], onboardingComplete: true } as unknown as import('../src/shared/types').UserState;
  const saving = storage.saveUserState(state, 'owner');
  await entered;
  const preparing = storage.prepareLocalAccountReset(state);
  let prepared = false;
  void preparing.then(() => { prepared = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const preparedEarly = prepared;
  release();
  await Promise.all([saving, preparing]);
  assert.strictEqual(preparedEarly, false);
  assert.ok(values.has('tempo_user_state'));
  assert.ok(values.has('tempo_account_reset_pending'));
  failMarker = true;
  const failure = storage.prepareLocalAccountReset(state);
  const next = storage.cancelLocalAccountReset();
  await assert.rejects(failure, /synthetic failure/);
  await next;
  assert.strictEqual(values.has('tempo_account_reset_pending'), false);
});

test('active-rep writes do not wait for the state and backup queue', async () => {
  const values = new Map<string, string>([['tempo_active_rep', 'existing']]);
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { started = resolve; });
  const fake = {
    getItem: async (key: string) => {
      if (key === 'tempo_user_state') { started(); await paused; }
      return values.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const original = coordinationModule._load;
  const paths = [require.resolve('../src/storage/index'), require.resolve('../src/storage/activeRep')];
  const previous = paths.map(path => require.cache[path]);
  coordinationModule._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (paths.includes(parent?.filename ?? '') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fake };
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  let rep: typeof import('../src/storage/activeRep');
  try {
    paths.forEach(path => { delete require.cache[path]; });
    storage = require(paths[0]);
    rep = require(paths[1]);
  } finally {
    coordinationModule._load = original;
    paths.forEach((path, i) => { if (previous[i]) require.cache[path] = previous[i]; else delete require.cache[path]; });
  }
  const loading = storage.loadUserState();
  await entered;
  const clearing = rep.saveActiveRep(null);
  let cleared = false;
  void clearing.then(() => { cleared = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  const clearedWhileBlocked = cleared;
  release();
  await Promise.all([loading, clearing]);
  assert.strictEqual(clearedWhileBlocked, true);
  assert.strictEqual(values.has('tempo_active_rep'), false);
});

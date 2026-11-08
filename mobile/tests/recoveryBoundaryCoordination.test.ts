const recoveryBoundaryModule = require('module');
declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

test('recovery storage path clears active rep and state without hanging', async () => {
  const values = new Map<string, string>([['tempo_active_rep', 'rep bytes'], ['tempo_user_state', 'state bytes']]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const paths = [require.resolve('../src/storage/index'), require.resolve('../src/storage/activeRep')];
  const previous = paths.map(p => require.cache[p]);
  const original = recoveryBoundaryModule._load;
  recoveryBoundaryModule._load = function(request: string, parent: NodeModule | null, main: boolean) {
    if (paths.includes(parent?.filename ?? '') && request === '@react-native-async-storage/async-storage') return { __esModule: true, default: backend };
    return original.call(this, request, parent, main);
  };
  let storage: typeof import('../src/storage/index');
  let rep: typeof import('../src/storage/activeRep');
  try {
    paths.forEach(p => { delete require.cache[p]; });
    storage = require(paths[0]);
    rep = require(paths[1]);
  } finally {
    recoveryBoundaryModule._load = original;
    paths.forEach((p, i) => { if (previous[i]) require.cache[p] = previous[i]; else delete require.cache[p]; });
  }
  const observed = await rep.observeActiveRepForRecovery();
  await Promise.race([
    storage.clearLocalUserStateForRecovery(marker => rep.clearActiveRepForRecovery(observed, marker)),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('recovery deadlocked')), 500)),
  ]);
  assert.strictEqual(values.has('tempo_active_rep'), false);
  assert.strictEqual(values.has('tempo_user_state'), false);
});

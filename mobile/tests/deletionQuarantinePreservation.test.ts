const quarantineModule = require('module');
declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

async function deletionQuarantineFixture(raw: string | null, restart: boolean) {
  const fresh = { sessions: [], onboardingComplete: false } as never;
  const values = new Map<string, string>([
    ['tempo_user_state', JSON.stringify({ version: 2, ownerId: 'account-a', state: { sessions: [], onboardingComplete: true } })],
  ]);
  if (raw !== null) values.set('tempo_user_state_quarantine', raw);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const original = quarantineModule._load;
  const path = require.resolve('../src/storage/index');
  const related = ['../src/storage/index', '../src/storage/activeRep', '../src/storage/userStateStore', '../src/storage/preservedCopies', '../src/storage/legacyBackupStore', '../src/storage/repCoordination']
    .map(specifier => require.resolve(specifier));
  const cached = new Map(related.map(modulePath => [modulePath, require.cache[modulePath]]));
  const relatedSet = new Set(related);
  quarantineModule._load = function(request: string, parent: NodeModule | null, isMain: boolean) {
    if (parent?.filename && relatedSet.has(parent.filename) && request === '@react-native-async-storage/async-storage') {
      return { __esModule: true, default: backend };
    }
    return original.call(this, request, parent, isMain);
  };
  let storage: typeof import('../src/storage/index');
  try {
    for (const modulePath of related) delete require.cache[modulePath];
    storage = require(path);
  }
  finally {
    quarantineModule._load = original;
    for (const modulePath of related) {
      const previous = cached.get(modulePath);
      if (previous) require.cache[modulePath] = previous;
      else delete require.cache[modulePath];
    }
  }
  await storage.prepareLocalAccountReset(fresh, { deletesAccount: true, deletedOwnerId: 'account-a', operationId: 'del-test-operation' });
  if (restart) {
    const pending = JSON.parse(values.get('tempo_account_reset_pending')!);
    values.set('tempo_account_reset_pending', JSON.stringify({ ...pending, deletionConfirmed: true }));
    await storage.loadUserState();
  } else {
    await storage.completeLocalAccountDeletion(fresh, 'del-test-operation');
  }
  return values;
}

test('confirmed deletion preserves malformed quarantine bytes even when owner field matches', async () => {
  const malformed = '{"version":2,"ownerId":"account-a","state":{"sessions":"damaged","onboardingComplete":true}}';
  for (const restart of [false, true]) {
    const values = await deletionQuarantineFixture(malformed, restart);
    assert.strictEqual(values.get('tempo_user_state_quarantine'), malformed);
    assert.strictEqual(values.has('tempo_account_reset_pending'), false);
  }
});

test('confirmed deletion preserves partially valid session recovery bytes', async () => {
  const malformed = '{ "version": 2, "ownerId": "account-a", "state": { "sessions": [{"id":42}], "onboardingComplete": true } }';
  for (const restart of [false, true]) {
    const values = await deletionQuarantineFixture(malformed, restart);
    assert.strictEqual(values.get('tempo_user_state_quarantine'), malformed);
    assert.strictEqual(values.has('tempo_account_reset_pending'), false);
    assert.deepStrictEqual(JSON.parse(values.get('tempo_user_state')!), {
      version: 2, state: { sessions: [], onboardingComplete: false }, ownerId: null,
    });
  }
});

test('confirmed deletion preserves even apparently valid matching-owner quarantine bytes', async () => {
  const valid = '{"version":2,"ownerId":"account-a","state":{"sessions":[],"onboardingComplete":true}}';
  for (const restart of [false, true]) {
    const values = await deletionQuarantineFixture(valid, restart);
    assert.strictEqual(values.get('tempo_user_state_quarantine'), valid);
    assert.strictEqual(values.has('tempo_account_reset_pending'), false);
  }
});

test('confirmed deletion completes normally without a quarantine copy', async () => {
  for (const restart of [false, true]) {
    const values = await deletionQuarantineFixture(null, restart);
    assert.strictEqual(values.has('tempo_user_state_quarantine'), false);
    assert.strictEqual(values.has('tempo_account_reset_pending'), false);
    assert.deepStrictEqual(JSON.parse(values.get('tempo_user_state')!), {
      version: 2, state: { sessions: [], onboardingComplete: false }, ownerId: null,
    });
  }
});

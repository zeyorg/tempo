import type { PersistedActiveRep } from '../src/shared/lib/activeRepPersistence';
const Module = require('module');

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function loadActiveRepModule(storage: {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  getAllKeys?: () => Promise<string[]>;
}) {
  const previousLoad = Module._load;
  const modulePath = require.resolve('../src/storage/activeRep');
  const previousModule = require.cache[modulePath];
  Module._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
    const parentPath = parent?.filename.replace(/\\/g, '/');
    if (parentPath?.endsWith('/src/storage/activeRep.ts')) {
      if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: storage };
      if (request === 'react-native') return { Platform: { OS: 'ios' } };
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

function fixture(initial: Record<string, string>, failArchive = false) {
  const values = new Map(Object.entries(initial));
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (failArchive && key.startsWith('tempo_active_rep_archive')) throw new Error('archive write failed');
      values.set(key, value);
    },
    removeItem: async (key: string) => { values.delete(key); },
    getAllKeys: async () => [...values.keys()],
  };
  return { values, rep: loadActiveRepModule(storage) };
}

function archivedKeys(values: Map<string, string>): string[] {
  return [...values.keys()].filter(key => key.startsWith('tempo_active_rep_archive'));
}

const accountARep = JSON.stringify({
  version: 1, ownerId: 'account-a', screen: 'timer', sessionConfig: { id: 'a' }, repState: 'running',
  accumulatedMs: 0, runStartMs: 1000, pauses: [], pauseStart: null, parkedThoughts: [], targetMinutes: 25,
  liveActivityId: null, idleNudgeId: null, leaveMirrorShown: false, leaveStart: null, selectedCategory: null, savedAt: 1000,
} satisfies PersistedActiveRep);
const guestRep = accountARep.replace('"account-a"', 'null');

test('switching to another account keeps a readable rep owned by the previous account as a verified copy', async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep });
  await rep.archiveActiveRepOwnedByOther('account-b');
  const keys = archivedKeys(values);
  assert.strictEqual(keys.length, 1);
  assert.strictEqual(values.get(keys[0]), accountARep);
  assert.strictEqual(values.get('tempo_active_rep'), accountARep);
});

test('a rep owned by the target account or a sign-out target is not archived', async () => {
  for (const [raw, target] of [[accountARep, 'account-a'], [accountARep, null]] as const) {
    const { values, rep } = fixture({ tempo_active_rep: raw });
    await rep.archiveActiveRepOwnedByOther(target);
    assert.deepStrictEqual(archivedKeys(values), []);
  }
});

// Legacy records have no ownerId key at all; the sentinel is the in-memory quarantine value.
const legacyRep = (() => {
  const value = JSON.parse(accountARep);
  delete value.ownerId;
  return JSON.stringify(value);
})();
const legacyUnknownRep = guestRep.replace('"ownerId":null', '"ownerId":"legacy-unknown"');

test('a null-owner clear archives a readable legacy or unknown-owner rep before removing it', async () => {
  for (const raw of [legacyRep, legacyUnknownRep]) {
    const { values, rep } = fixture({ tempo_active_rep: raw });
    await rep.saveActiveRep(null);
    assert.strictEqual(values.get('tempo_active_rep'), undefined);
    const keys = archivedKeys(values);
    assert.strictEqual(keys.length, 1);
    assert.strictEqual(values.get(keys[0]), raw);
  }
});

test('a null-owner clear still drops a real or explicit local-only owner rep without a copy', async () => {
  for (const raw of [accountARep, guestRep]) {
    const { values, rep } = fixture({ tempo_active_rep: raw });
    await rep.saveActiveRep(null);
    assert.strictEqual(values.get('tempo_active_rep'), undefined);
    assert.deepStrictEqual(archivedKeys(values), []);
  }
});

test('a failed archive refuses a null-owner clear and keeps the legacy rep', async () => {
  const { values, rep } = fixture({ tempo_active_rep: legacyRep }, true);
  await assert.rejects(rep.saveActiveRep(null), /archive write failed/);
  assert.strictEqual(values.get('tempo_active_rep'), legacyRep);
  assert.deepStrictEqual(archivedKeys(values), []);
});

test('a failed account-switch archive throws and leaves the previous account rep in place', async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep }, true);
  await assert.rejects(rep.archiveActiveRepOwnedByOther('account-b'), /archive write failed/);
  assert.strictEqual(values.get('tempo_active_rep'), accountARep);
});

const accountBRep = { ...JSON.parse(accountARep), ownerId: 'account-b' };

test("saving another account's rep archives the previous readable rep before replacing it", async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep });
  await rep.saveActiveRep(accountBRep);
  const keys = archivedKeys(values);
  assert.strictEqual(keys.length, 1);
  assert.strictEqual(values.get(keys[0]), accountARep);
  assert.strictEqual(values.get('tempo_active_rep'), JSON.stringify(accountBRep));
});

test('a failed archive before an overwrite refuses the save and keeps the previous rep', async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep }, true);
  await assert.rejects(rep.saveActiveRep(accountBRep), /archive write failed/);
  assert.strictEqual(values.get('tempo_active_rep'), accountARep);
});

test('same-owner progress saves do not add archive copies', async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep });
  await rep.saveActiveRep({ ...JSON.parse(accountARep), accumulatedMs: 5000 });
  await rep.saveActiveRep({ ...JSON.parse(accountARep), accumulatedMs: 9000 });
  assert.deepStrictEqual(archivedKeys(values), []);
});

test("a guest save over another account's rep archives that rep first", async () => {
  const { values, rep } = fixture({ tempo_active_rep: accountARep });
  await rep.saveActiveRep({ ...JSON.parse(accountARep), ownerId: null });
  assert.strictEqual(archivedKeys(values).length, 1);
});

test('signing in keeps a guest rep as a verified copy before the clear', async () => {
  const { values, rep } = fixture({ tempo_active_rep: guestRep });
  await rep.archiveActiveRepOwnedByOther('account-b');
  const keys = archivedKeys(values);
  assert.strictEqual(keys.length, 1);
  assert.strictEqual(values.get(keys[0]), guestRep);
});

test("saving an account's rep over a guest rep archives the guest rep first", async () => {
  const { values, rep } = fixture({ tempo_active_rep: guestRep });
  await rep.saveActiveRep(JSON.parse(accountARep));
  const keys = archivedKeys(values);
  assert.strictEqual(keys.length, 1);
  assert.strictEqual(values.get(keys[0]), guestRep);
  assert.strictEqual(values.get('tempo_active_rep'), accountARep);
});

test('guest progress saves do not add archive copies', async () => {
  const { values, rep } = fixture({ tempo_active_rep: guestRep });
  await rep.saveActiveRep(JSON.parse(guestRep));
  await rep.saveActiveRep({ ...JSON.parse(guestRep), accumulatedMs: 9000 });
  assert.deepStrictEqual(archivedKeys(values), []);
});

test('the account-boundary clear archives another account rep before it clears the rep', () => {
  const fs = require('fs');
  const path = require('path');
  const text = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  assert.match(text, /await archiveActiveRepOwnedByOther\(targetOwner\);\s*const clearedForOwner = await clearActiveRepSnapshotForCurrentOwner\(/);
});

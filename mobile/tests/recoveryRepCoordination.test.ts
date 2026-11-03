const recoveryModule = require('module');
declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

function recoveryFixture() {
  const values = new Map<string, string>([['tempo_active_rep', 'original rep']]);
  let release!: () => void;
  let entered!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  let hold = false;
  let removeMarkerAfterRead = false;
  const backend = {
    getItem: async (key: string) => {
      const value = values.get(key) ?? null;
      if (key === 'tempo_account_reset_pending' && removeMarkerAfterRead) {
        removeMarkerAfterRead = false;
        values.delete(key);
      }
      return value;
    },
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => {
      if (key === 'tempo_active_rep' && hold) { hold = false; entered(); await blocked; }
      values.delete(key);
    },
  };
  const paths = [require.resolve('../src/storage/index'), require.resolve('../src/storage/activeRep')];
  const previous = paths.map(p => require.cache[p]);
  const original = recoveryModule._load;
  recoveryModule._load = function(request: string, parent: NodeModule | null, main: boolean) {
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
    recoveryModule._load = original;
    paths.forEach((p, i) => { if (previous[i]) require.cache[p] = previous[i]; else delete require.cache[p]; });
  }
  const state = { sessions: [], onboardingComplete: false } as unknown as import('../src/shared/types').UserState;
  return { values, storage, rep, state, hold: () => { hold = true; }, started, release,
    removeMarkerAfterRead: () => { removeMarkerAfterRead = true; } };
}

test('marker-refused rep clear stays refused after the marker disappears', async () => {
  const f = recoveryFixture();
  f.values.set('tempo_account_reset_pending', 'unreadable marker');
  f.removeMarkerAfterRead();
  await assert.rejects(f.rep.saveActiveRep(null), /deletion/i);
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
});

test('marker-refused guarded rep write stays refused after the marker disappears', async () => {
  const f = recoveryFixture();
  const replacement = { ownerId: 'owner-a' } as import('../src/shared/lib/activeRepPersistence').PersistedActiveRep;
  f.values.set('tempo_account_reset_pending', 'unreadable marker');
  f.removeMarkerAfterRead();
  await assert.rejects(f.rep.saveActiveRepIfCurrent(replacement, () => true), /deletion/i);
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
});

const tick = () => new Promise(resolve => setTimeout(resolve, 20));

test('deletion preparation waits for an in-flight active rep clear', async () => {
  const f = recoveryFixture();
  f.hold();
  const clear = f.rep.saveActiveRep(null);
  await f.started;
  let prepared = false;
  const prepare = f.storage.prepareLocalAccountReset(f.state, { deletesAccount: true, deletedOwnerId: 'a' }).then(() => { prepared = true; });
  await tick();
  const early = prepared;
  f.release();
  await Promise.all([clear, prepare]);
  assert.strictEqual(early, false, 'marker must wait until clear finishes');
});

test('active rep clear after deletion preparation preserves the rep', async () => {
  const f = recoveryFixture();
  await f.storage.prepareLocalAccountReset(f.state, { deletesAccount: true, deletedOwnerId: 'a' });
  await assert.rejects(f.rep.saveActiveRep(null), /deletion/i);
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
});

test('active rep clear refuses an unreadable reset marker but permits a normal reset', async () => {
  const f = recoveryFixture();
  f.values.set('tempo_account_reset_pending', 'unreadable marker');
  await assert.rejects(f.rep.saveActiveRep(null), /deletion/i);
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
  f.values.delete('tempo_account_reset_pending');
  await f.storage.prepareLocalAccountReset(f.state);
  await f.rep.saveActiveRep(null);
  assert.strictEqual(f.values.has('tempo_active_rep'), false);
});

test('guarded rep write cannot commit after deletion while its callback enters state storage', async () => {
  const f = recoveryFixture();
  let resume!: () => void;
  let entered!: () => void;
  const paused = new Promise<void>(resolve => { resume = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  let guardFinished = false;
  const write = f.rep.saveActiveRepIfCurrent({} as import('../src/shared/lib/activeRepPersistence').PersistedActiveRep, async () => {
    entered();
    await paused;
    await f.storage.loadLegacyBackup();
    guardFinished = true;
    return true;
  });
  await started;
  let preparedEarly = false;
  const prepare = f.storage.prepareLocalAccountReset(f.state, { deletesAccount: true, deletedOwnerId: 'a' })
    .then(() => { preparedEarly = !guardFinished; });
  await tick();
  resume();
  const [result, preparation] = await Promise.race([
    Promise.allSettled([write, prepare]),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('guard callback deadlocked')), 500)),
  ]);
  assert.strictEqual(preparation.status, 'fulfilled');
  if (preparedEarly) {
    assert.ok(result.status === 'rejected' || result.value === false, 'a rep write must not commit after deletion preparation');
    assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
  }
});

test('guarded rep write refuses an unreadable marker and succeeds without one', async () => {
  const f = recoveryFixture();
  const replacement = { ownerId: 'owner-a' } as import('../src/shared/lib/activeRepPersistence').PersistedActiveRep;
  f.values.set('tempo_account_reset_pending', 'unreadable marker');
  await assert.rejects(f.rep.saveActiveRepIfCurrent(replacement, () => true), /deletion/i);
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
  f.values.delete('tempo_account_reset_pending');
  assert.strictEqual(await f.rep.saveActiveRepIfCurrent(replacement, () => true), true);
  assert.strictEqual(f.values.get('tempo_active_rep'), JSON.stringify(replacement));
});

test('recovery callback can enter state storage while deletion preparation waits', async () => {
  const f = recoveryFixture();
  let entered!: () => void;
  let resume!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const paused = new Promise<void>(resolve => { resume = resolve; });
  const recovery = f.storage.clearLocalUserStateForRecovery(async () => {
    entered();
    await paused;
    await f.storage.loadLegacyBackup();
    await f.rep.saveActiveRep(null);
  });
  await started;
  const prepare = f.storage.prepareLocalAccountReset(f.state, { deletesAccount: true, deletedOwnerId: 'a' });
  resume();
  const results = await Promise.race([
    Promise.allSettled([recovery, prepare]),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('recovery callback deadlocked')), 500)),
  ]);
  assert.strictEqual(results[1].status, 'fulfilled');
  assert.ok(f.values.has('tempo_account_reset_pending'));
});

test('failed recovery rep clear preserves primary state and leaves the state queue usable', async () => {
  const f = recoveryFixture();
  f.values.set('tempo_user_state', 'primary bytes');
  await assert.rejects(f.storage.clearLocalUserStateForRecovery(async () => {
    throw new Error('synthetic rep failure');
  }), /synthetic rep failure/);
  assert.strictEqual(f.values.get('tempo_user_state'), 'primary bytes');
  assert.strictEqual(f.values.get('tempo_active_rep'), 'original rep');
  await f.storage.loadLegacyBackup();
});

test('recovery does not clear a replacement owner rep written while recovery waits', async () => {
  const f = recoveryFixture();
  let resume!: () => void;
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const paused = new Promise<void>(resolve => { resume = resolve; });
  const recovery = f.storage.clearLocalUserStateForRecovery(async () => {
    entered();
    await paused;
    await f.rep.saveActiveRep(null);
  });
  await started;
  const replacement = { ownerId: 'replacement-owner' } as import('../src/shared/lib/activeRepPersistence').PersistedActiveRep;
  await f.rep.saveActiveRep(replacement);
  resume();
  await recovery.catch(() => {});
  assert.strictEqual(f.values.get('tempo_active_rep'), JSON.stringify(replacement));
});

test('recovery clears the active rep without deadlocking and ordinary clears still work', async () => {
  const f = recoveryFixture();
  await f.rep.saveActiveRep(null);
  assert.strictEqual(f.values.has('tempo_active_rep'), false);
  f.values.set('tempo_active_rep', 'original rep');
  await Promise.race([
    f.storage.clearLocalUserStateForRecovery(() => f.rep.saveActiveRep(null)),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('recovery deadlocked')), 500)),
  ]);
  assert.strictEqual(f.values.has('tempo_active_rep'), false);
});

// TEM-325: local recovery must preserve rep ownership and every recovery copy.
// These cover the adverse orders the original three regressions named, plus
// identical-byte (ABA) writes, restart, provenance and callback re-entry.
import {
  ACCOUNT_RESET_PENDING_KEY,
  createUserStateStore,
  LOCAL_RECOVERY_PENDING_KEY,
  UnconfirmedLocalRecoveryError,
  USER_STATE_KEY,
  USER_STATE_QUARANTINE_KEY,
} from '../src/storage/userStateStore';

const recoveryModule = require('module');
declare const test: (name: string, fn: () => Promise<void>) => void;
declare const assert: typeof import('assert');

const REP_KEY = 'tempo_active_rep';
const STATE_ARCHIVE = 'tempo_user_state_archive';
const REP_ARCHIVE = 'tempo_active_rep_archive';

type Rep = import('../src/shared/lib/activeRepPersistence').PersistedActiveRep;

function rep(ownerId: string | null, savedAt = 1): Rep {
  return {
    version: 1,
    ownerId,
    screen: 'timer',
    sessionConfig: { id: `rep-${ownerId}-${savedAt}` },
    repState: 'paused',
    accumulatedMs: 1000,
    runStartMs: null,
    pauses: [],
    pauseStart: null,
    parkedThoughts: [],
    targetMinutes: 25,
    liveActivityId: null,
    savedAt,
  } as unknown as Rep;
}

function fixture() {
  const values = new Map<string, string>();
  const paths = [require.resolve('../src/storage/index'), require.resolve('../src/storage/activeRep')];
  const previous = paths.map(p => require.cache[p]);
  const original = recoveryModule._load;
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const load = () => {
    recoveryModule._load = function(request: string, parent: NodeModule | null, main: boolean) {
      if (paths.includes(parent?.filename ?? '') && request === '@react-native-async-storage/async-storage') {
        return { __esModule: true, default: backend };
      }
      return original.call(this, request, parent, main);
    };
    try {
      paths.forEach(p => { delete require.cache[p]; });
      const storage = require(paths[0]) as typeof import('../src/storage/index');
      const activeRep = require(paths[1]) as typeof import('../src/storage/activeRep');
      return { storage, activeRep };
    } finally {
      recoveryModule._load = original;
      paths.forEach((p, i) => { if (previous[i]) require.cache[p] = previous[i]; else delete require.cache[p]; });
    }
  };
  const modules = load();
  const state = { sessions: [], onboardingComplete: true } as unknown as import('../src/shared/types').UserState;
  return {
    values,
    state,
    ...modules,
    restart: () => load(),
  };
}

const timeout = (label: string) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error(label)), 500));

test('recovery clears only the observed rep and archives its exact bytes', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  f.values.set(USER_STATE_KEY, 'readable state bytes that do not parse as an envelope');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await f.storage.clearLocalUserStateForRecovery(marker => f.activeRep.clearActiveRepForRecovery(observed, marker));
  assert.strictEqual(f.values.has(REP_KEY), false, 'the observed rep is cleared');
  assert.strictEqual(f.values.has(USER_STATE_KEY), false, 'the primary is removed after archiving');
  assert.ok([...f.values].some(([key, value]) => key.startsWith(REP_ARCHIVE) && value === raw), 'the rep bytes are preserved');
  assert.strictEqual(f.values.get(STATE_ARCHIVE), 'readable state bytes that do not parse as an envelope');
  assert.strictEqual(f.values.has(LOCAL_RECOVERY_PENDING_KEY), false, 'a completed recovery clears its marker');
});

test('recovery preserves a replacement owner rep written while recovery waits', async () => {
  const f = fixture();
  f.values.set(REP_KEY, JSON.stringify(rep('account-a')));
  f.values.set(USER_STATE_KEY, 'primary bytes');
  const replacement = JSON.stringify(rep('account-b', 2));
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(async marker => {
      // A different runtime (or any writer that bypasses this in-process queue)
      // replaces the rep between observation and commit.
      f.values.set(REP_KEY, replacement);
      await f.activeRep.clearActiveRepForRecovery(observed, marker);
    }),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get(REP_KEY), replacement, 'the replacement owner rep must survive');
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes', 'state is preserved because recovery did not confirm');
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY), 'the marker stays on an unconfirmed outcome');
});

test('an identical-byte rewrite is still treated as an ambiguous change', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  const observed = await f.activeRep.observeActiveRepForRecovery();
  // A real write attempt occurs, then the exact same bytes are restored (ABA).
  await f.activeRep.saveActiveRep(null);
  f.values.set(REP_KEY, raw);
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(marker => f.activeRep.clearActiveRepForRecovery(observed, marker)),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get(REP_KEY), raw, 'identical bytes are not proof that no writer ran');
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY));
});

test('ordinary rep writes are refused while a recovery marker is pending', async () => {
  const f = fixture();
  const original = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, original);
  f.values.set(LOCAL_RECOVERY_PENDING_KEY, 'marker-1');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await assert.rejects(f.activeRep.saveActiveRep(rep('account-a', 5)), UnconfirmedLocalRecoveryError);
  await assert.rejects(f.activeRep.saveActiveRep(null), UnconfirmedLocalRecoveryError);
  assert.strictEqual(f.values.get(REP_KEY), original, 'a fenced write leaves the bytes alone');
  // The fence runs before the mutation counter, so the observation is still valid.
  await f.activeRep.clearActiveRepForRecovery(observed, 'marker-1');
  assert.strictEqual(f.values.has(REP_KEY), false);
});

test('a clear cannot present a stale or foreign recovery marker', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  f.values.set(LOCAL_RECOVERY_PENDING_KEY, 'marker-current');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await assert.rejects(f.activeRep.clearActiveRepForRecovery(observed, 'marker-stale'), UnconfirmedLocalRecoveryError);
  assert.strictEqual(f.values.get(REP_KEY), raw);
});

test('the recovery callback can re-enter state storage without deadlocking', async () => {
  const f = fixture();
  f.values.set(REP_KEY, JSON.stringify(rep('account-a')));
  f.values.set(USER_STATE_KEY, 'primary bytes');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await Promise.race([
    f.storage.clearLocalUserStateForRecovery(async marker => {
      await f.storage.loadLegacyBackup();
      await f.storage.listLegacyCopies();
      await f.activeRep.clearActiveRepForRecovery(observed, marker);
    }),
    timeout('recovery callback deadlocked on the state queue'),
  ]);
  assert.strictEqual(f.values.has(REP_KEY), false);
  assert.strictEqual(f.values.has(USER_STATE_KEY), false);
  assert.strictEqual(f.values.has(LOCAL_RECOVERY_PENDING_KEY), false);
});

test('concurrent deletion preparation invalidates a reentrant recovery without losing data', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  f.values.set(USER_STATE_KEY, 'primary bytes');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  let enter!: () => void;
  let resume!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const paused = new Promise<void>(resolve => { resume = resolve; });
  const recovery = f.storage.clearLocalUserStateForRecovery(async marker => {
    enter();
    await paused;
    await f.storage.loadLegacyBackup();
    await f.activeRep.clearActiveRepForRecovery(observed, marker);
  });
  await Promise.race([entered, timeout('recovery callback did not start')]);
  const recoveryResult = recovery.then(() => null, error => error);
  let preparationError: unknown;
  try {
    preparationError = await Promise.race([
      f.storage.prepareLocalAccountReset(f.state, {
        deletesAccount: true,
        deletedOwnerId: 'account-a',
        operationId: 'del-test-operation',
      }).then(() => null, error => error),
      timeout('deletion preparation deadlocked behind recovery'),
    ]);
  } finally {
    resume();
  }
  assert.ok(preparationError instanceof UnconfirmedLocalRecoveryError, 'deletion preparation must refuse the pending recovery');
  const recoveryError = await Promise.race([recoveryResult, timeout('reentrant recovery deadlocked after deletion preparation')]);
  assert.ok(recoveryError instanceof UnconfirmedLocalRecoveryError, 'recovery must fail closed after the competing preparation');
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes', 'unconfirmed recovery must preserve primary state');
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY), 'unconfirmed recovery keeps its marker');
  assert.strictEqual(f.values.has(ACCOUNT_RESET_PENDING_KEY), false, 'refused deletion must not create a deletion marker');
  assert.ok(f.values.get(REP_KEY) === raw || [...f.values].some(([key, value]) => key.startsWith(REP_ARCHIVE) && value === raw), 'the original rep remains recoverable');
});

test('an interrupted recovery fails closed on the next launch and keeps every copy', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  f.values.set(USER_STATE_KEY, 'primary bytes');
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(() => { throw new Error('synthetic interruption'); }),
    /synthetic interruption/,
  );
  assert.strictEqual(f.values.get(REP_KEY), raw);
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes');
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY));
  assert.strictEqual(f.values.get(STATE_ARCHIVE), 'primary bytes', 'the archive was durable before the interruption');

  const restarted = f.restart();
  await assert.rejects(restarted.storage.loadUserState(), UnconfirmedLocalRecoveryError);
  await assert.rejects(restarted.storage.saveUserState(f.state, 'account-a'), UnconfirmedLocalRecoveryError);
  await assert.rejects(restarted.activeRep.saveActiveRep(rep('account-a', 9)), UnconfirmedLocalRecoveryError);
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes');
  assert.strictEqual(f.values.get(REP_KEY), raw);
});

test('a state write between phases aborts without deleting the newer state', async () => {
  const f = fixture();
  f.values.set(REP_KEY, JSON.stringify(rep('account-a')));
  f.values.set(USER_STATE_KEY, 'primary bytes');
  const observed = await f.activeRep.observeActiveRepForRecovery();
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(async marker => {
      await f.activeRep.clearActiveRepForRecovery(observed, marker);
      f.values.set(USER_STATE_KEY, 'newer state');
    }),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'newer state');
  assert.strictEqual(f.values.has(REP_KEY), false, 'the observed rep clear already landed and is archived');
  assert.ok([...f.values].some(([key, value]) => key.startsWith(REP_ARCHIVE) && value === JSON.stringify(rep('account-a'))));
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY), 'the marker records the unconfirmed outcome');
});

test('a readable primary owned by another account aborts before any write', async () => {
  const f = fixture();
  const other = JSON.stringify({ version: 2, state: f.state, ownerId: 'account-b' });
  f.values.set(USER_STATE_KEY, other);
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(undefined, { expectedOwnerId: 'account-a' }),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get(USER_STATE_KEY), other);
  assert.strictEqual(f.values.has(LOCAL_RECOVERY_PENDING_KEY), false, 'no marker is written for a refused authority');
  assert.strictEqual(f.values.has(STATE_ARCHIVE), false, 'nothing is archived for a refused authority');
});

test('a readable primary owned by the expected account proceeds', async () => {
  const f = fixture();
  const owned = JSON.stringify({ version: 2, state: f.state, ownerId: 'account-a' });
  f.values.set(USER_STATE_KEY, owned);
  await f.storage.clearLocalUserStateForRecovery(undefined, { expectedOwnerId: 'account-a' });
  assert.strictEqual(f.values.has(USER_STATE_KEY), false);
  assert.strictEqual(f.values.get(STATE_ARCHIVE), owned);
});

test('a readable quarantine copy owned by another account aborts the recovery', async () => {
  const f = fixture();
  const other = JSON.stringify({ version: 2, state: f.state, ownerId: 'account-b' });
  f.values.set('tempo_user_state_quarantine', other);
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(undefined, { expectedOwnerId: 'account-a' }),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get('tempo_user_state_quarantine'), other);
  assert.strictEqual(f.values.has(LOCAL_RECOVERY_PENDING_KEY), false);
});

test('a primary replacement between prepare and finish fails the commit', async () => {
  const values = new Map<string, string>([[USER_STATE_KEY, 'primary bytes']]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createUserStateStore(backend);
  const snapshot = await store.prepareRecovery();
  values.set(USER_STATE_KEY, 'replacement');
  await assert.rejects(store.finishRecovery(snapshot), UnconfirmedLocalRecoveryError);
  assert.strictEqual(values.get(USER_STATE_KEY), 'replacement');
  assert.ok(values.has(LOCAL_RECOVERY_PENDING_KEY));
});

test('a rep owned by another account is refused before any state change', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-b'));
  f.values.set(REP_KEY, raw);
  f.values.set(USER_STATE_KEY, 'primary bytes');
  await assert.rejects(
    f.activeRep.observeActiveRepForRecovery({ expectedOwnerId: 'account-a' }),
    UnconfirmedLocalRecoveryError,
  );
  assert.strictEqual(f.values.get(REP_KEY), raw);
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes');
  assert.strictEqual(f.values.has(LOCAL_RECOVERY_PENDING_KEY), false);
});

test('a rep with no owner is refused when an account owner is expected', async () => {
  const f = fixture();
  f.values.set(REP_KEY, JSON.stringify(rep(null)));
  await assert.rejects(
    f.activeRep.observeActiveRepForRecovery({ expectedOwnerId: 'account-a' }),
    UnconfirmedLocalRecoveryError,
  );
});

test('an unreadable rep has no provable owner and is still archived before removal', async () => {
  const f = fixture();
  const raw = 'unreadable rep bytes';
  f.values.set(REP_KEY, raw);
  const observed = await f.activeRep.observeActiveRepForRecovery({ expectedOwnerId: 'account-a' });
  assert.strictEqual(observed.raw, raw);
  await f.storage.clearLocalUserStateForRecovery(marker => f.activeRep.clearActiveRepForRecovery(observed, marker), {
    expectedOwnerId: 'account-a',
  });
  assert.strictEqual(f.values.has(REP_KEY), false);
  assert.ok([...f.values].some(([key, value]) => key.startsWith(REP_ARCHIVE) && value === raw));
});

test('an account marker that appears between phases aborts the commit', async () => {
  const values = new Map<string, string>([[USER_STATE_KEY, 'primary bytes']]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createUserStateStore(backend);
  const snapshot = await store.prepareRecovery();
  values.set(ACCOUNT_RESET_PENDING_KEY, JSON.stringify({ version: 1, status: 'cancelled' }));
  await assert.rejects(store.finishRecovery(snapshot), UnconfirmedLocalRecoveryError);
  assert.strictEqual(values.get(USER_STATE_KEY), 'primary bytes');
  assert.ok(values.has(ACCOUNT_RESET_PENDING_KEY), 'a marker recovery did not observe is never deleted');
});

test('a failed quarantine removal leaves the primary intact and the marker set', async () => {
  const values = new Map<string, string>([[USER_STATE_QUARANTINE_KEY, 'quarantine bytes']]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => {
      if (key === USER_STATE_QUARANTINE_KEY) throw new Error('synthetic quarantine removal failure');
      values.delete(key);
    },
  };
  const store = createUserStateStore(backend);
  await assert.rejects(store.clearForRecovery(), /synthetic quarantine removal failure/);
  assert.strictEqual(values.get(USER_STATE_QUARANTINE_KEY), 'quarantine bytes');
  assert.strictEqual(values.get(STATE_ARCHIVE), 'quarantine bytes');
  assert.ok(values.has(LOCAL_RECOVERY_PENDING_KEY), 'the marker keeps the outcome fail-closed');
});

test('a failed account-marker removal is reported after the primary clear', async () => {
  const cancelled = JSON.stringify({ version: 1, status: 'cancelled' });
  const values = new Map<string, string>([[USER_STATE_KEY, 'primary bytes'], [ACCOUNT_RESET_PENDING_KEY, cancelled]]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => {
      if (key === ACCOUNT_RESET_PENDING_KEY) throw new Error('synthetic marker removal failure');
      values.delete(key);
    },
  };
  const store = createUserStateStore(backend);
  await assert.rejects(store.clearForRecovery(), /synthetic marker removal failure/);
  assert.strictEqual(values.has(USER_STATE_KEY), false);
  assert.strictEqual(values.get(STATE_ARCHIVE), 'primary bytes');
  assert.strictEqual(values.get(ACCOUNT_RESET_PENDING_KEY), cancelled);
});

test('restart after the rep clear but before state finish stays fail-closed', async () => {
  const f = fixture();
  const raw = JSON.stringify(rep('account-a'));
  f.values.set(REP_KEY, raw);
  f.values.set(USER_STATE_KEY, 'primary bytes');
  const observed = await f.activeRep.observeActiveRepForRecovery({ expectedOwnerId: 'account-a' });
  await assert.rejects(
    f.storage.clearLocalUserStateForRecovery(async marker => {
      await f.activeRep.clearActiveRepForRecovery(observed, marker);
      throw new Error('synthetic interruption after the rep clear');
    }, { expectedOwnerId: 'account-a' }),
    /synthetic interruption after the rep clear/,
  );
  assert.strictEqual(f.values.has(REP_KEY), false);
  assert.ok([...f.values].some(([key, value]) => key.startsWith(REP_ARCHIVE) && value === raw));
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes');
  assert.ok(f.values.has(LOCAL_RECOVERY_PENDING_KEY));

  const restarted = f.restart();
  await assert.rejects(restarted.storage.loadUserState(), UnconfirmedLocalRecoveryError);
  await assert.rejects(restarted.storage.saveUserState(f.state, 'account-a'), UnconfirmedLocalRecoveryError);
  assert.strictEqual(f.values.get(USER_STATE_KEY), 'primary bytes');
});

test('a legacy rep has no provable owner and follows the state owner policy', async () => {
  const legacy = JSON.stringify({ ...rep('account-a'), ownerId: undefined });
  const guest = fixture();
  guest.values.set(REP_KEY, legacy);
  const observed = await guest.activeRep.observeActiveRepForRecovery({ expectedOwnerId: null });
  assert.strictEqual(observed.ownerId, null);
  await assert.rejects(
    guest.activeRep.clearActiveRepForRecovery(observed, 'no-marker'),
    UnconfirmedLocalRecoveryError,
  );

  const account = fixture();
  account.values.set(REP_KEY, legacy);
  await assert.rejects(
    account.activeRep.observeActiveRepForRecovery({ expectedOwnerId: 'account-a' }),
    UnconfirmedLocalRecoveryError,
  );
});

test('the store-level recovery wrapper forwards the trusted owner', async () => {
  const values = new Map<string, string>([[USER_STATE_KEY, JSON.stringify({ version: 2, state: { sessions: [], onboardingComplete: true }, ownerId: 'account-b' })]]);
  const backend = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => { values.set(key, value); },
    getAllKeys: async () => [...values.keys()],
    removeItem: async (key: string) => { values.delete(key); },
  };
  const store = createUserStateStore(backend);
  await assert.rejects(store.clearForRecovery(undefined, { expectedOwnerId: 'account-a' }), UnconfirmedLocalRecoveryError);
  assert.ok(values.has(USER_STATE_KEY));
  assert.strictEqual(values.has(LOCAL_RECOVERY_PENDING_KEY), false);
});

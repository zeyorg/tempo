import { mergeState, mergeSessions } from '../src/supabase/merge';
import { applyShutdownCompletion, applyShutdownUndo } from '../src/shared/lib/shutdownCompletion';
import {
  categoryToRow,
  rowToCategory,
  rowToSessionTombstone,
  sessionToRow,
  sessionTombstoneToRow,
  rowToSession,
  stateToProfile,
  profileToState,
} from '../src/supabase/mapper';
import {
  getQuickRepDefaults,
  getRecommendedSession,
  sortSessionsChronologically,
} from '../src/shared/lib/recommendation';
import { RepCategory, SessionData, SessionTombstone, UserState } from '../src/shared/types';
import { isSameCacheOwner } from '../src/supabase/sync';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function emptyPlannedRepQuery(readResult: () => { data: never[] | null; error: { message: string } | null }) {
  return { select: () => ({ eq: (column: string, userId: string) => {
    assert.strictEqual(column, "user_id");
    assert.ok(userId);
    return { order: (orderColumn: string, options: { ascending: boolean }) => {
      assert.strictEqual(orderColumn, "id");
      assert.deepStrictEqual(options, { ascending: true });
      return { limit: (limit: number) => {
        assert.strictEqual(limit, 1000);
        return Promise.resolve(readResult());
      } };
    } };
  } }) };
}

function rep(id: string, extra: Partial<SessionData> = {}): SessionData {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1000,
    endTime: 2000,
    durationSeconds: 1000,
    goal: 'write',
    ...extra,
  };
}

test('only explicit local-only or matching ownership can merge into an account', () => {
  assert.strictEqual(isSameCacheOwner(null, 'account-b'), true);
  assert.strictEqual(isSameCacheOwner('account-b', 'account-b'), true);
  assert.strictEqual(isSameCacheOwner('account-a', 'account-b'), false);
  assert.strictEqual(isSameCacheOwner('legacy-unknown', 'account-b'), false);
});

test('getSyncUserId rejects a failed session refresh instead of reporting signed-out', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const refreshError = new Error('session refresh failed');
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: null }, error: refreshError }) },
  };

  try {
    const { getSyncUserId } = require('../src/supabase/sync');
    await assert.rejects(getSyncUserId(), error => error === refreshError);
    client.supabase.auth.getSession = async () => ({ data: { session: null }, error: null });
    assert.strictEqual(await getSyncUserId(), null);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('mergeSessions keeps the newest semantic edit on conflict', () => {
  const local = [rep('a', { goal: 'local-a', updatedAt: 2_000 }), rep('b')];
  const remote = [rep('a', { goal: 'remote-a', updatedAt: 3_000 }), rep('c')];
  const merged = mergeSessions(local, remote);
  const ids = merged.map(s => s.id).sort();
  assert.deepStrictEqual(ids, ['a', 'b', 'c']);
  assert.strictEqual(merged.find(s => s.id === 'a')!.goal, 'remote-a');
});

test('mergeSessions uses endTime then startTime as the legacy edit fallback', () => {
  const local = rep('legacy', { goal: 'older', startTime: 1_000, endTime: 2_000 });
  const remote = rep('legacy', { goal: 'newer', startTime: 1_500, endTime: 2_500 });
  assert.strictEqual(mergeSessions([local], [remote])[0].goal, 'newer');

  const noEndLocal = rep('no-end', { goal: 'older-start', startTime: 10, endTime: undefined as never });
  const noEndRemote = rep('no-end', { goal: 'newer-start', startTime: 20, endTime: undefined as never });
  assert.strictEqual(mergeSessions([noEndLocal], [noEndRemote])[0].goal, 'newer-start');
});

test('mergeSessions treats the pulled server row as authoritative on an equal edit clock', () => {
  const local = rep('tie', { goal: 'local', updatedAt: 5_000 });
  const remote = rep('tie', { goal: 'remote', updatedAt: 5_000 });
  assert.strictEqual(mergeSessions([local], [remote])[0].goal, 'remote');
});

test('a remote session tombstone suppresses the stale local session and remains durable', () => {
  const tombstone: SessionTombstone = { id: 'deleted-elsewhere', deletedAt: 5_000 };
  const merged = mergeState(
    { sessions: [rep('deleted-elsewhere', { updatedAt: 2_000 })], onboardingComplete: true },
    { sessions: [], sessionTombstones: [tombstone], onboardingComplete: true },
  );
  assert.deepStrictEqual(merged.sessions, []);
  assert.deepStrictEqual(merged.sessionTombstones, [tombstone]);
});

test('a local session tombstone suppresses a stale remote session', () => {
  const tombstone: SessionTombstone = { id: 'deleted-here', deletedAt: 5_000 };
  const merged = mergeState(
    { sessions: [], sessionTombstones: [tombstone], onboardingComplete: true },
    { sessions: [rep('deleted-here', { updatedAt: 2_000 })], onboardingComplete: true },
  );
  assert.deepStrictEqual(merged.sessions, []);
  assert.deepStrictEqual(merged.sessionTombstones, [tombstone]);
});

test('mergeState keeps local data and pulls cloud-only sessions', () => {
  const local: UserState = {
    sessions: [rep('a')],
    onboardingComplete: true,
    preferences: { soundEnabled: true },
  };
  const remote: UserState = {
    sessions: [rep('a'), rep('z')],
    onboardingComplete: false,
    preferences: { soundEnabled: false },
    lastShutdownDate: '2026-06-19',
  };
  const merged = mergeState(local, remote);
  assert.strictEqual(merged.sessions.length, 2); // a + z
  assert.strictEqual(merged.onboardingComplete, true); // true wins
  assert.strictEqual(merged.preferences!.soundEnabled, true); // local preferred
  assert.strictEqual(merged.lastShutdownDate, '2026-06-19'); // filled from cloud
});

test('mergeState falls back to cloud when local is empty', () => {
  const local: UserState = { sessions: [], onboardingComplete: false };
  const remote: UserState = {
    sessions: [rep('a')],
    onboardingComplete: true,
    preferences: { notificationsEnabled: true },
  };
  const merged = mergeState(local, remote);
  assert.strictEqual(merged.sessions.length, 1);
  assert.strictEqual(merged.onboardingComplete, true);
  assert.strictEqual(merged.preferences!.notificationsEnabled, true);
});

test('session row round-trips through mapper with nested data intact', () => {
  const original = rep('x', {
    rating: { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
    pauses: [{ type: 'urge', startTime: 1500, durationSeconds: 30 }],
    reflectionTags: ['Clear goal', 'Good momentum'],
    actualEscapeRoutes: ['Phone', 'Email'],
    outcome: 'returned',
    updatedAt: 1_765_432_100_000,
    category: 'Study',
  });
  const row = { ...sessionToRow(original), user_id: 'u1' };
  const back = rowToSession(row as never);
  assert.strictEqual(back.id, 'x');
  assert.strictEqual(back.outcome, 'returned');
  assert.deepStrictEqual(back.rating, original.rating);
  assert.deepStrictEqual(back.pauses, original.pauses);
  assert.deepStrictEqual(back.reflectionTags, original.reflectionTags);
  assert.deepStrictEqual(back.actualEscapeRoutes, original.actualEscapeRoutes);
  assert.strictEqual(back.updatedAt, original.updatedAt);
  assert.strictEqual(back.category, 'Study');
});

test('optional null columns do not become keys on the way back', () => {
  const back = rowToSession({ ...sessionToRow(rep('y')), user_id: 'u1' } as never);
  assert.ok(!('reflectionNote' in back));
  assert.ok(!('rating' in back));
});

test('session tombstones round-trip their stable id and deletion clock', () => {
  const original: SessionTombstone = { id: 'gone', deletedAt: 7_000 };
  const row = { ...sessionTombstoneToRow(original), user_id: 'u1' };
  assert.deepStrictEqual(rowToSessionTombstone(row as never), original);
});

// A selected plan is preference data, not proof of an active RevenueCat entitlement.
test('mergeState: production keeps a fresh local free choice over a remote plan choice', () => {
  const local: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'free' },
  };
  const remote: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'annual' },
  };
  const merged = mergeState(local, remote, false);
  assert.strictEqual(merged.preferences!.onboardingPaywallChoice, 'free');
});

test('mergeState: beta keeps an account premium unlock when a fresh device chooses free', () => {
  const local: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'free' },
  };
  const remote: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'annual' },
  };

  const merged = mergeState(local, remote, true);

  assert.strictEqual(merged.preferences!.onboardingPaywallChoice, 'annual');
});

test('mergeState: local plan choice still wins a normal field-level tie', () => {
  const local: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'monthly' },
  };
  const remote: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { onboardingPaywallChoice: 'free' },
  };
  const merged = mergeState(local, remote);
  assert.strictEqual(merged.preferences!.onboardingPaywallChoice, 'monthly');
});

test('mergeState: preferences merge is field-level -- a local-only field does not erase a remote-only field', () => {
  const local: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { soundEnabled: false },
  };
  const remote: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { notificationsEnabled: true, onboardingPaywallChoice: 'weekly' },
  };
  const merged = mergeState(local, remote);
  assert.strictEqual(merged.preferences!.soundEnabled, false);
  assert.strictEqual(merged.preferences!.notificationsEnabled, true);
  assert.strictEqual(merged.preferences!.onboardingPaywallChoice, 'weekly');
});

test('newer per-key preference clocks win without dropping independent local edits', () => {
  const local: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { notificationsEnabled: false, soundEnabled: false },
    syncMetadata: {
      preferenceUpdatedAt: { notificationsEnabled: 100, soundEnabled: 400 },
    },
  };
  const remote: UserState = {
    sessions: [],
    onboardingComplete: true,
    preferences: { notificationsEnabled: true, soundEnabled: true },
    syncMetadata: {
      preferenceUpdatedAt: { notificationsEnabled: 300, soundEnabled: 200 },
    },
  };
  const merged = mergeState(local, remote);
  assert.deepStrictEqual(merged.preferences, {
    notificationsEnabled: true,
    soundEnabled: false,
  });
  assert.deepStrictEqual(merged.syncMetadata?.preferenceUpdatedAt, {
    notificationsEnabled: 300,
    soundEnabled: 400,
  });
});

test('a newer Tomorrow clear wins over a stale device task', () => {
  const merged = mergeState(
    {
      sessions: [],
      onboardingComplete: true,
      tomorrowsTask: { text: 'Old task', shutdownDate: '2026-09-10', createdAt: 100 },
      syncMetadata: { tomorrowsTaskUpdatedAt: 200 },
    },
    {
      sessions: [],
      onboardingComplete: true,
      tomorrowsTask: undefined,
      syncMetadata: { tomorrowsTaskUpdatedAt: 300 },
    },
  );
  assert.strictEqual(merged.tomorrowsTask, undefined);
  assert.strictEqual(merged.syncMetadata?.tomorrowsTaskUpdatedAt, 300);
});

test('completed challenge membership removes the same id from stale active state', () => {
  const merged = mergeState(
    {
      sessions: [],
      onboardingComplete: true,
      activeChallenges: [{ id: 'starter-3day', startDate: '2026-09-01', progress: 1 }],
      completedChallenges: [],
    },
    {
      sessions: [],
      onboardingComplete: true,
      activeChallenges: [],
      completedChallenges: [{ id: 'starter-3day', startDate: '2026-09-01', progress: 3, completedAt: 300 }],
    },
  );
  assert.deepStrictEqual(merged.activeChallenges, []);
  assert.deepStrictEqual(merged.completedChallenges?.map(challenge => challenge.id), ['starter-3day']);
});

test('profile sync metadata round-trips through the profile mapper', () => {
  const state: UserState = {
    sessions: [],
    onboardingComplete: true,
    syncMetadata: {
      preferenceUpdatedAt: { notificationsEnabled: 300 },
      tomorrowsTaskUpdatedAt: 400,
    },
  };
  const row = { ...stateToProfile(state), id: 'u1' };
  assert.deepStrictEqual(profileToState(row as never).syncMetadata, state.syncMetadata);
});

// ── Finding #4: custom categories must cloud-sync ────────────────────────────
// Old behavior: repCategories was absent from the profile mapper and from
// mergeState, so custom categories vanished on reinstall / another device.

function cat(id: string, name: string, color: string, sortOrder = 0, updatedAt = 1_000, deletedAt?: number): RepCategory {
  return { id, name, color, sortOrder, updatedAt, ...(deletedAt === undefined ? {} : { deletedAt }) };
}

function stateWith(repCategories?: RepCategory[]): UserState {
  return { sessions: [], onboardingComplete: true, repCategories };
}

test('#4 dedicated category rows round-trip ids, names, colors, order, clocks and tombstones', () => {
  const repCategories = [cat('c1', 'Study', '#aa0000'), cat('c2', 'Work', '#00bb00'), cat('c3', 'Admin', '#0000cc')];
  const back = repCategories.map(category => rowToCategory({ ...categoryToRow(category), user_id: 'u1' } as never));
  assert.deepStrictEqual(back, repCategories);
});

test('#4 a cloud pull restores categories onto empty local state (remote-only)', () => {
  const remoteCats = [cat('c1', 'Study', '#aa0000')];
  const merged = mergeState(stateWith([]), stateWith(remoteCats));
  assert.deepStrictEqual(merged.repCategories, remoteCats);
});

test('#4 both sides empty stays empty', () => {
  assert.deepStrictEqual(mergeState(stateWith([]), stateWith([])).repCategories, []);
});

test('#4 local-only categories survive a merge against a category-less cloud', () => {
  const localCats = [cat('c1', 'Study', '#aa0000')];
  assert.deepStrictEqual(mergeState(stateWith(localCats), stateWith(undefined)).repCategories, localCats);
});

test('#4 category records merge newest edit per stable id and sort by sortOrder', () => {
  const local = [cat('c2', 'Work', '#111111', 0, 4_000), cat('c1', 'Studying', '#222222', 1, 2_000)];
  const remote = [cat('c1', 'Study', '#aa0000', 1, 3_000), cat('c2', 'Old work', '#00bb00', 0, 1_000)];
  const merged = mergeState(stateWith(local), stateWith(remote)).repCategories!;
  assert.deepStrictEqual(merged.map(category => category.id), ['c2', 'c1']);
  assert.strictEqual(merged.find(category => category.id === 'c1')!.name, 'Study');
  assert.strictEqual(merged.find(category => category.id === 'c2')!.color, '#111111');
});

test('#4 a category deleted locally does not come back from the cloud', () => {
  const local = [cat('c1', 'Study', '#aa0000', 0, 1_000), cat('c2', 'Work', '#00bb00', 1, 3_000, 3_000)];
  const remote = [cat('c1', 'Study', '#aa0000', 0, 1_000), cat('c2', 'Work', '#00bb00', 1, 2_000)];
  const merged = mergeState(stateWith(local), stateWith(remote));
  assert.strictEqual(merged.repCategories!.find(c => c.id === 'c2')!.deletedAt, 3_000);
});

test('#4 category deletion wins an equal-timestamp tie', () => {
  const active = cat('c1', 'Study', '#aa0000', 0, 5_000);
  const deleted = cat('c1', 'Study', '#aa0000', 0, 5_000, 5_000);
  const merged = mergeState(stateWith([active]), stateWith([deleted]));
  assert.strictEqual(merged.repCategories![0].deletedAt, 5_000);
});

test('#4 legacy categories backfill stable order and edit clocks from the array', () => {
  const legacy = [
    { id: 'c2', name: 'Work', color: '#111111' },
    { id: 'c1', name: 'Study', color: '#222222' },
  ] as RepCategory[];
  const row = {
    ...stateToProfile(stateWith(undefined)),
    id: 'u1',
    rep_categories: legacy,
  };
  const back = profileToState(row as never).repCategories!;
  assert.deepStrictEqual(back.map(category => category.id), ['c2', 'c1']);
  assert.deepStrictEqual(back.map(category => category.sortOrder), [0, 1]);
  assert.ok(back.every(category => Number.isFinite(category.updatedAt)));
});

test('#4 profile pushes no longer include the legacy whole-array category field', () => {
  const profile = stateToProfile(stateWith([cat('c1', 'Study', '#aa0000')]));
  assert.ok(!('rep_categories' in profile));
});

test('#4 merging never duplicates a category id', () => {
  const local = [cat('c1', 'Study', '#aa0000'), cat('c2', 'Work', '#00bb00')];
  const remote = [cat('c1', 'Study renamed', '#ffffff'), cat('c2', 'Work', '#00bb00')];
  const ids = mergeState(stateWith(local), stateWith(remote)).repCategories!.map(c => c.id);
  assert.deepStrictEqual(ids, [...new Set(ids)]);
});

// ── Finding #8: one chronological ordering contract for UserState.sessions ───
// Old behavior: merged sessions kept whatever order Postgres returned, while
// recommendation logic used slice(-10) / [length-1] as if it were sorted.

function repAt(id: string, startTime: number, extra: Partial<SessionData> = {}): SessionData {
  return rep(id, { startTime, endTime: startTime + 1000, ...extra });
}

test('#8 shuffled remote sessions merge into chronological order', () => {
  const local = [repAt('l1', 300), repAt('l2', 100)];
  const remote = [repAt('r1', 400), repAt('r2', 50), repAt('r3', 200)];
  const merged = mergeSessions(local, remote);
  assert.deepStrictEqual(merged.map(s => s.id), ['r2', 'l2', 'r3', 'l1', 'r1']);
  assert.deepStrictEqual(merged.map(s => s.startTime), [...merged.map(s => s.startTime)].sort((a, b) => a - b));
});

test('#8 duplicate ids with an equal legacy clock resolve to the pulled server row', () => {
  const merged = mergeSessions(
    [repAt('a', 100, { goal: 'local-a' })],
    [repAt('a', 100, { goal: 'remote-a' }), repAt('b', 50)],
  );
  assert.deepStrictEqual(merged.map(s => s.id), ['b', 'a']);
  assert.strictEqual(merged.find(s => s.id === 'a')!.goal, 'remote-a');
});

test('#8 equal timestamps keep a stable relative order', () => {
  const merged = mergeSessions([repAt('l1', 100), repAt('l2', 100)], [repAt('r1', 100)]);
  assert.deepStrictEqual(merged.map(s => s.id), ['r1', 'l1', 'l2']);
});

test('#8 recommendation helpers read the newest sessions even from a shuffled array', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  // Six 20-minute Light reps (oldest → newest), then a shuffled copy.
  const ordered = Array.from({ length: 6 }, (_, i) =>
    repAt(`s${i}`, now - (6 - i) * day, {
      mode: 'Light' as const,
      durationSeconds: 20 * 60,
      targetDurationMinutes: 20,
      outcome: 'completed' as const,
      rating: { focus: 'Strong', energyAfter: 'Stable', distraction: 'Low' },
    }),
  );
  const shuffled = [ordered[3], ordered[0], ordered[5], ordered[2], ordered[1], ordered[4]];

  const orderedQuick = getQuickRepDefaults({ sessions: ordered, onboardingComplete: true }, true);
  const shuffledQuick = getQuickRepDefaults({ sessions: shuffled, onboardingComplete: true }, true);
  assert.deepStrictEqual(shuffledQuick, orderedQuick);

  const orderedRec = getRecommendedSession({ sessions: ordered, onboardingComplete: true }, true);
  const shuffledRec = getRecommendedSession({ sessions: shuffled, onboardingComplete: true }, true);
  assert.deepStrictEqual(shuffledRec, orderedRec);

  // And the helper itself puts a shuffled array back in contract order.
  assert.deepStrictEqual(
    sortSessionsChronologically(shuffled).map(s => s.id),
    ordered.map(s => s.id),
  );
});

test('pushState never restores physical replace deletion after a newer pull', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let resolveSessionUpsert: (value: { error: null }) => void;
  let signalSessionUpsert: () => void;
  const sessionUpsert = new Promise<{ error: null }>(resolve => { resolveSessionUpsert = resolve; });
  const sessionUpsertStarted = new Promise<void>(resolve => { signalSessionUpsert = resolve; });
  let deleteCalls = 0;
  const sessionQuery = {
    // .eq() is awaitable AND chainable into .order() — the pull path now asks
    // Postgres for an explicit start_time order rather than trusting row order.
    select: () => ({
      eq: () => {
        const result = { data: [], error: null };
        return Object.assign(Promise.resolve(result), { order: async () => result });
      },
    }),
    delete: () => {
      deleteCalls += 1;
      return { eq: () => ({ not: async () => ({ error: null }) }) };
    },
  };
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
          upsert: async () => ({ error: null }),
        }
      : table === "planned_reps" ? emptyPlannedRepQuery(() => ({ data: [], error: null })) : sessionQuery,
    rpc: (name: string) => {
      if (name === 'upsert_sessions_lww') {
        signalSessionUpsert();
        return sessionUpsert;
      }
      return Promise.resolve({ error: null });
    },
  };

  try {
    const { pullState, pushState } = require('../src/supabase/sync');
    await pullState();
    const push = pushState({ sessions: [rep('local')], onboardingComplete: true }, 'u1');
    await sessionUpsertStarted;
    await pullState();
    resolveSessionUpsert!({ error: null });
    await push;
    assert.strictEqual(deleteCalls, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('a failed same-account pull cannot restore physical replace deletion', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let readsFail = false;
  let deleteCalls = 0;
  const readResult = () => readsFail
    ? { data: null, error: { message: 'offline' } }
    : { data: [], error: null };

  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? {
          select: () => ({ eq: () => ({ maybeSingle: async () => readsFail
            ? { data: null, error: { message: 'offline' } }
            : { data: null, error: null } }) }),
          upsert: async () => ({ error: null }),
        }
      : table === 'planned_reps' ? emptyPlannedRepQuery(readResult)
      : table === 'sessions'
        ? {
            select: () => ({ eq: () => ({ order: async () => readResult() }) }),
            delete: () => {
              deleteCalls += 1;
              return { eq: () => ({ not: async () => ({ error: null }) }) };
            },
          }
        : { select: () => ({ eq: () => ({ order: async () => readResult() }) }) },
    rpc: async () => ({ error: null }),
  };

  try {
    const { invalidateCloudSyncAuthorization, pullState, pushState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    await pullState();
    readsFail = true;
    await assert.rejects(pullState(), /offline/);
    readsFail = false;
    await pushState({ sessions: [rep('stale-local')], onboardingComplete: true }, 'u1');
    assert.strictEqual(deleteCalls, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('account reconciliation rejects a remote snapshot if auth changes while it is loading', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let authRead = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: {
      id: authRead++ === 0 ? 'account-a' : 'account-b',
      is_anonymous: false,
    } } } }) },
    from: (table: string) => table === 'profiles'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }
      : table === "planned_reps" ? emptyPlannedRepQuery(() => ({ data: [], error: null }))
      : { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) },
  };

  try {
    const { fetchAccountReconciliation, invalidateCloudSyncAuthorization } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const result = await fetchAccountReconciliation('account-a');
    assert.deepStrictEqual(result, { verified: false });
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('overlapping pushes are serialized so the older snapshot finishes first', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const rpcSnapshots: string[][] = [];
  let releaseFirst: (() => void) | undefined;
  const firstRpcBlocked = new Promise<void>(resolve => { releaseFirst = resolve; });
  let signalFirstStarted: (() => void) | undefined;
  const firstStarted = new Promise<void>(resolve => { signalFirstStarted = resolve; });

  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async () => ({ error: null }) }
      : { delete: () => ({ eq: () => ({ not: async () => ({ error: null }) }) }) },
    rpc: async (_name: string, args: { p_sessions: { id: string }[] }) => {
      rpcSnapshots.push(args.p_sessions.map(row => row.id));
      if (rpcSnapshots.length === 1) {
        signalFirstStarted?.();
        await firstRpcBlocked;
      }
      return { error: null };
    },
  };

  try {
    const { invalidateCloudSyncAuthorization, pushState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const first = pushState({ sessions: [rep('a')], onboardingComplete: true }, 'u1');
    await firstStarted;
    const second = pushState({ sessions: [rep('a'), rep('b')], onboardingComplete: true }, 'u1');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepStrictEqual(rpcSnapshots, [['a']]);
    releaseFirst?.();
    await Promise.all([first, second]);
    assert.deepStrictEqual(rpcSnapshots, [['a'], ['a', 'b']]);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('a failed profile push rejects and stops all later sync stages', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let rpcCalls = 0;
  let deleteCalls = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async () => ({ error: { message: 'profile offline' } }) }
      : {
          delete: () => {
            deleteCalls += 1;
            return { eq: () => ({ not: async () => ({ error: null }) }) };
          },
        },
    rpc: async () => {
      rpcCalls += 1;
      return { error: null };
    },
  };

  try {
    const { invalidateCloudSyncAuthorization, pushState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    await assert.rejects(
      pushState({
        sessions: [rep('a')],
        sessionTombstones: [{ id: 'gone', deletedAt: 2 }],
        onboardingComplete: true,
        repCategories: [{ id: 'cat', name: 'Study', color: '#123456', sortOrder: 0, updatedAt: 1 }],
      }, 'u1'),
      /profile offline/,
    );
    assert.strictEqual(rpcCalls, 0);
    assert.strictEqual(deleteCalls, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('pushState transports session tombstones and never performs physical replace deletion', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const rpcNames: string[] = [];
  let deleteCalls = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async () => ({ error: null }) }
      : {
          delete: () => {
            deleteCalls += 1;
            return { eq: () => ({ not: async () => ({ error: null }) }) };
          },
        },
    rpc: async (name: string) => {
      rpcNames.push(name);
      return { error: null };
    },
  };

  try {
    const { invalidateCloudSyncAuthorization, pushState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    await pushState({
      sessions: [rep('keep')],
      sessionTombstones: [{ id: 'gone', deletedAt: 9_000 }],
      onboardingComplete: true,
    }, 'u1');
    assert.deepStrictEqual(rpcNames, ['upsert_sessions_lww', 'upsert_session_tombstones']);
    assert.strictEqual(deleteCalls, 0);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('pullState restores session tombstones beside visible sessions', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => {
      if (table === 'profiles') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
      }
      if (table === 'planned_reps') return emptyPlannedRepQuery(() => ({ data: [], error: null }));
      const data = table === 'sessions'
        ? [{ ...sessionToRow(rep('visible')), user_id: 'u1' }]
        : table === 'session_tombstones'
          ? [{ id: 'gone', user_id: 'u1', deleted_at: 9_000 }]
          : [];
      return { select: () => ({ eq: () => ({ order: async () => ({ data, error: null }) }) }) };
    },
  };

  try {
    const { invalidateCloudSyncAuthorization, pullState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const state = await pullState();
    assert.deepStrictEqual(state?.sessions.map((session: SessionData) => session.id), ['visible']);
    assert.deepStrictEqual(state?.sessionTombstones, [{ id: 'gone', deletedAt: 9_000 }]);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('pushState sends semantic edit clocks through the conditional LWW RPC', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const rpcCalls: { name: string; args: any }[] = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async () => ({ error: null }) }
      : { delete: () => ({ eq: () => ({ not: async () => ({ error: null }) }) }) },
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      return { error: null };
    },
  };

  try {
    const { pushState } = require('../src/supabase/sync');
    await pushState({
      sessions: [rep('edited', { updatedAt: 9_000 })],
      onboardingComplete: true,
      repCategories: [cat('category', 'Study', '#aa0000', 0, 8_000)],
    }, 'u1');
    const sessionsCall = rpcCalls.find(call => call.name === 'upsert_sessions_lww')!;
    const categoriesCall = rpcCalls.find(call => call.name === 'upsert_rep_categories_lww')!;
    assert.strictEqual(sessionsCall.args.p_sessions[0].client_updated_at, 9_000);
    assert.strictEqual(categoriesCall.args.p_categories[0].client_updated_at, 8_000);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('pushState retries a batch RPC once when Postgres aborts it for a deadlock', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let sessionAttempts = 0;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async () => ({ error: null }) }
      : { delete: () => ({ eq: () => ({ not: async () => ({ error: null }) }) }) },
    rpc: async (name: string) => {
      if (name !== 'upsert_sessions_lww') return { error: null };
      sessionAttempts += 1;
      return sessionAttempts === 1
        ? { error: { code: '40P01', message: 'deadlock detected' } }
        : { error: null };
    },
  };

  try {
    const { pushState } = require('../src/supabase/sync');
    await pushState({ sessions: [rep('retry-me')], onboardingComplete: true }, 'u1');
    assert.strictEqual(sessionAttempts, 2);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('foreground reconciliation returns a verified pull without pushing a captured local snapshot', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const events: string[] = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? {
          select: () => ({ eq: () => ({ maybeSingle: async () => {
            events.push('pull-profile');
            return { data: null, error: null };
          } }) }),
          upsert: async () => {
            events.push('push-profile');
            return { error: null };
          },
        }
      : table === 'planned_reps' ? emptyPlannedRepQuery(() => ({ data: [], error: null }))
      : table === 'sessions' ? {
          select: () => ({ eq: () => ({ order: async () => {
            events.push('pull-sessions');
            return { data: [{ ...sessionToRow(rep('remote', { updatedAt: 7_000 })), user_id: 'u1' }], error: null };
          } }) }),
          delete: () => ({ eq: () => ({ not: async () => ({ error: null }) }) }),
        } : {
          select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
        },
    rpc: async () => {
      events.push('push-sessions');
      return { error: null };
    },
  };

  try {
    const { reconcileForegroundState } = require('../src/supabase/sync');
    const result = await reconcileForegroundState('u1');
    assert.strictEqual(result.verified, true);
    if (!result.verified) throw new Error('expected verified foreground pull');
    assert.deepStrictEqual(result.remote.sessions.map((session: SessionData) => session.id), ['remote']);
    assert.deepStrictEqual(events.filter(event => event.startsWith('push-')), []);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

// mergeState used to silently drop tomorrowsTaskBeforeShutdown (it built a
// brand-new UserState field-by-field and simply never listed it), so a cloud
// merge landing between a shutdown and its Undo -- e.g. the AppState
// foreground reconciliation in sync.ts -- would erase the pending Undo
// snapshot without any error, defeating F-026/F-031's whole point via a sync
// event instead of a second shutdown.

test('mergeState preserves the pending Undo Shutdown snapshot across a cloud merge', () => {
  const beforeShutdown: UserState = { sessions: [], onboardingComplete: true, shutdownNotes: [] };
  const completion = applyShutdownCompletion(beforeShutdown, '', 'Clear inbox', '2026-09-15', () => 'note-1', 1000);
  const localAfterShutdown: UserState = { ...beforeShutdown, ...completion };
  assert.strictEqual(localAfterShutdown.tomorrowsTaskBeforeShutdown, undefined, 'this was the very first shutdown');

  // Simulate an older task that a PRIOR shutdown had already snapshotted, so
  // there is something real for a merge to either preserve or destroy.
  const localWithPendingUndo: UserState = {
    ...localAfterShutdown,
    tomorrowsTaskBeforeShutdown: { text: 'Draft outline', shutdownDate: '2026-09-14', createdAt: 500 },
  };

  const remote: UserState = { sessions: [], onboardingComplete: true };
  const merged = mergeState(localWithPendingUndo, remote);

  assert.deepStrictEqual(
    merged.tomorrowsTaskBeforeShutdown,
    localWithPendingUndo.tomorrowsTaskBeforeShutdown,
    'a cloud merge must not silently drop the pending Undo snapshot',
  );

  // And Undo, run against the merged (post-sync) state, must still restore
  // the real snapshot rather than finding it wiped to undefined.
  const undo = applyShutdownUndo(merged);
  assert.deepStrictEqual(undo.tomorrowsTask, localWithPendingUndo.tomorrowsTaskBeforeShutdown);
});

test('session history reset watermark round-trips through the account profile row', () => {
  const profile = stateToProfile({
    sessions: [],
    onboardingComplete: true,
    sessionHistoryResetAt: 9_000,
  });
  assert.strictEqual(profile.session_history_reset_at, 9_000);
  assert.strictEqual(
    profileToState({ ...profile, id: 'u1' } as never).sessionHistoryResetAt,
    9_000,
  );
});

test('profile pushes omit an unset reset watermark for compatibility with an unmigrated database', () => {
  const profile = stateToProfile({ sessions: [], onboardingComplete: true });
  assert.strictEqual(
    Object.prototype.hasOwnProperty.call(profile, 'session_history_reset_at'),
    false,
  );
});

test('pushState sends the reset watermark with the profile before session rows', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  const calls: { kind: string; value: any }[] = [];
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { upsert: async (row: any) => { calls.push({ kind: 'profile', value: row }); return { error: null }; } }
      : {},
    rpc: async (name: string) => { calls.push({ kind: 'rpc', value: name }); return { error: null }; },
  };

  try {
    const { pushState } = require('../src/supabase/sync');
    await pushState({
      sessions: [rep('new-rep', { startTime: 10_000 })],
      onboardingComplete: true,
      sessionHistoryResetAt: 9_000,
    }, 'u1');
    assert.strictEqual(calls[0].kind, 'profile');
    assert.strictEqual(calls[0].value.session_history_reset_at, 9_000);
    assert.deepStrictEqual(calls.slice(1).map(call => call.value), ['upsert_sessions_lww']);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

test('pullState restores the account-wide history reset watermark', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', is_anonymous: false } } } }) },
    from: (table: string) => table === 'profiles'
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({
          data: { id: 'u1', session_history_reset_at: 9_000 }, error: null,
        }) }) }) }
      : table === 'planned_reps' ? emptyPlannedRepQuery(() => ({ data: [], error: null }))
      : { select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) },
  };

  try {
    const { invalidateCloudSyncAuthorization, pullState } = require('../src/supabase/sync');
    invalidateCloudSyncAuthorization();
    const state = await pullState();
    assert.strictEqual(state?.sessionHistoryResetAt, 9_000);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

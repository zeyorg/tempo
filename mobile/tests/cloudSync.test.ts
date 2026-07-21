import { mergeState, mergeSessions } from '../src/supabase/merge';
import { sessionToRow, rowToSession, stateToProfile, profileToState } from '../src/supabase/mapper';
import {
  getQuickRepDefaults,
  getRecommendedSession,
  sortSessionsChronologically,
} from '../src/shared/lib/recommendation';
import { RepCategory, SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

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

test('mergeSessions unions by id, local wins on conflict', () => {
  const local = [rep('a', { goal: 'local-a' }), rep('b')];
  const remote = [rep('a', { goal: 'remote-a' }), rep('c')];
  const merged = mergeSessions(local, remote);
  const ids = merged.map(s => s.id).sort();
  assert.deepStrictEqual(ids, ['a', 'b', 'c']);
  assert.strictEqual(merged.find(s => s.id === 'a')!.goal, 'local-a');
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
  });
  const row = { ...sessionToRow(original), user_id: 'u1' };
  const back = rowToSession(row as never);
  assert.strictEqual(back.id, 'x');
  assert.strictEqual(back.outcome, 'returned');
  assert.deepStrictEqual(back.rating, original.rating);
  assert.deepStrictEqual(back.pauses, original.pauses);
  assert.deepStrictEqual(back.reflectionTags, original.reflectionTags);
  assert.deepStrictEqual(back.actualEscapeRoutes, original.actualEscapeRoutes);
});

test('optional null columns do not become keys on the way back', () => {
  const back = rowToSession({ ...sessionToRow(rep('y')), user_id: 'u1' } as never);
  assert.ok(!('reflectionNote' in back));
  assert.ok(!('rating' in back));
});

// Regression: a reinstall's fresh onboarding ("Continue Free") must never
// silently overwrite a real paid entitlement already synced to the cloud --
// mergeState's whole-object preferences merge used to let this happen.
test('mergeState: a freshly-onboarded free local preference does not clobber a remote paid entitlement', () => {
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
  const merged = mergeState(local, remote);
  assert.strictEqual(merged.preferences!.onboardingPaywallChoice, 'annual');
});

test('mergeState: local premium still wins over a remote free/unset entitlement', () => {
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

// ── Finding #4: custom categories must cloud-sync ────────────────────────────
// Old behavior: repCategories was absent from the profile mapper and from
// mergeState, so custom categories vanished on reinstall / another device.

function cat(id: string, name: string, color: string): RepCategory {
  return { id, name, color };
}

function stateWith(repCategories?: RepCategory[]): UserState {
  return { sessions: [], onboardingComplete: true, repCategories };
}

test('#4 profile round-trips rep categories with ids, names, colors and order intact', () => {
  const repCategories = [cat('c1', 'Study', '#aa0000'), cat('c2', 'Work', '#00bb00'), cat('c3', 'Admin', '#0000cc')];
  const row = { ...stateToProfile(stateWith(repCategories)), id: 'u1' };
  const back = profileToState(row as never);
  assert.deepStrictEqual(back.repCategories, repCategories);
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

test('#4 conflicting lists: local order, names and colors are authoritative', () => {
  // Documented merge rule (supabase/merge.ts): a non-empty local list wins whole.
  const local = [cat('c2', 'Work', '#111111'), cat('c1', 'Studying', '#222222')];
  const remote = [cat('c1', 'Study', '#aa0000'), cat('c2', 'Work', '#00bb00')];
  assert.deepStrictEqual(mergeState(stateWith(local), stateWith(remote)).repCategories, local);
});

test('#4 a category deleted locally does not come back from the cloud', () => {
  const local = [cat('c1', 'Study', '#aa0000')];
  const remote = [cat('c1', 'Study', '#aa0000'), cat('c2', 'Work', '#00bb00')];
  const merged = mergeState(stateWith(local), stateWith(remote));
  assert.deepStrictEqual(merged.repCategories!.map(c => c.id), ['c1']);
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

test('#8 duplicate ids still resolve local-wins after sorting', () => {
  const merged = mergeSessions(
    [repAt('a', 100, { goal: 'local-a' })],
    [repAt('a', 100, { goal: 'remote-a' }), repAt('b', 50)],
  );
  assert.deepStrictEqual(merged.map(s => s.id), ['b', 'a']);
  assert.strictEqual(merged.find(s => s.id === 'a')!.goal, 'local-a');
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

  const orderedQuick = getQuickRepDefaults({ sessions: ordered, onboardingComplete: true });
  const shuffledQuick = getQuickRepDefaults({ sessions: shuffled, onboardingComplete: true });
  assert.deepStrictEqual(shuffledQuick, orderedQuick);

  const orderedRec = getRecommendedSession({ sessions: ordered, onboardingComplete: true });
  const shuffledRec = getRecommendedSession({ sessions: shuffled, onboardingComplete: true });
  assert.deepStrictEqual(shuffledRec, orderedRec);

  // And the helper itself puts a shuffled array back in contract order.
  assert.deepStrictEqual(
    sortSessionsChronologically(shuffled).map(s => s.id),
    ordered.map(s => s.id),
  );
});

test('pushState skips stale delete reconciliation after a newer pull', async () => {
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
    upsert: () => {
      signalSessionUpsert();
      return sessionUpsert;
    },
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
      : sessionQuery,
  };

  try {
    const { pullState, pushState } = require('../src/supabase/sync');
    await pullState();
    const push = pushState({ sessions: [rep('local')], onboardingComplete: true });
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

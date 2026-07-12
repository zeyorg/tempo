import { mergeState, mergeSessions } from '../src/supabase/merge';
import { sessionToRow, rowToSession } from '../src/supabase/mapper';
import { SessionData, UserState } from '../src/shared/types';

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
    select: () => ({ eq: async () => ({ data: [], error: null }) }),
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

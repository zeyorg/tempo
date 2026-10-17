import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void | Promise<void>) => void;
declare const assert: typeof import('assert');

function rep(id: string): SessionData {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1000,
    endTime: 2000,
    durationSeconds: 1000,
    goal: 'write',
  };
}

test('a queued push built for one account never writes after another account signs in', async () => {
  const client = require('../src/supabase/client');
  const originalSupabase = client.supabase;
  const originalConfigured = client.isSupabaseConfigured;
  let signedInUserId = 'account-a';
  const profileWrites: string[] = [];
  const sessionWrites: Array<{ id: string; user_id: string }> = [];
  let sessionWriteCount = 0;
  let releaseFirstSessionWrite: () => void = () => {};
  let firstSessionWriteStarted: () => void = () => {};
  const firstSessionWriteStartedPromise = new Promise<void>(resolve => { firstSessionWriteStarted = resolve; });

  client.isSupabaseConfigured = true;
  client.supabase = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: signedInUserId, is_anonymous: false } } } }),
    },
    from: (table: string) => {
      if (table !== 'profiles') throw new Error(`unexpected table ${table}`);
      return {
        upsert: async (row: { id: string }) => {
          profileWrites.push(row.id);
          return { error: null };
        },
      };
    },
    rpc: (name: string, args: { p_sessions?: Array<{ id: string; user_id: string }> }) => {
      if (name !== 'upsert_sessions_lww') return Promise.resolve({ error: null });
      sessionWriteCount += 1;
      sessionWrites.push(...(args.p_sessions ?? []).map(row => ({ id: row.id, user_id: row.user_id })));
      if (sessionWriteCount > 1) return Promise.resolve({ error: null });
      firstSessionWriteStarted();
      return new Promise<{ error: null }>(resolve => { releaseFirstSessionWrite = () => resolve({ error: null }); });
    },
  };

  try {
    const { pushState } = require('../src/supabase/sync');
    const first = pushState({ sessions: [rep('first-rep')], onboardingComplete: true } as UserState, 'account-a');
    await firstSessionWriteStartedPromise;
    const second = pushState({ sessions: [rep('second-rep')], onboardingComplete: true } as UserState, 'account-a');
    signedInUserId = 'account-b';
    releaseFirstSessionWrite();
    await first;
    await second;
    assert.deepStrictEqual(profileWrites, ['account-a']);
    assert.deepStrictEqual(sessionWrites, [{ id: 'first-rep', user_id: 'account-a' }]);
  } finally {
    client.supabase = originalSupabase;
    client.isSupabaseConfigured = originalConfigured;
  }
});

import { mergeState } from '../src/supabase/merge';
import {
  clearSessionHistory,
  getSessionHistoryResetScope,
} from '../src/shared/lib/sessionTombstones';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function rep(id: string, startTime = 1_000): SessionData {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: 2000,
    durationSeconds: 1000,
    goal: 'write',
  };
}

function state(overrides: Partial<UserState> = {}): UserState {
  return { sessions: [], onboardingComplete: true, ...overrides } as UserState;
}

test('history reset only targets a verified cache owner, or stays local when signed out', () => {
  assert.deepStrictEqual([
    getSessionHistoryResetScope('u1', 'u1'),
    getSessionHistoryResetScope('u1', null),
    getSessionHistoryResetScope(null, null),
    getSessionHistoryResetScope(null, 'u1'),
    getSessionHistoryResetScope('legacy-unknown', 'u1'),
    getSessionHistoryResetScope('u1', 'u2'),
  ], [
    'account',
    'account',
    'local-only',
    'blocked',
    'blocked',
    'blocked',
  ]);
});

test('clearing training history removes every rep and records a deletion for each one', () => {
  const cleared = clearSessionHistory(state({ sessions: [rep('a'), rep('b')] }), 9_000);
  assert.deepStrictEqual(cleared.sessions, []);
  assert.deepStrictEqual(
    cleared.sessionTombstones?.map(tombstone => [tombstone.id, tombstone.deletedAt]),
    [['a', 9_000], ['b', 9_000]],
  );
});

test('clearing training history keeps a later deletion time that was already recorded', () => {
  const cleared = clearSessionHistory(
    state({ sessions: [rep('a')], sessionTombstones: [{ id: 'a', deletedAt: 12_000 }] }),
    9_000,
  );
  assert.deepStrictEqual(cleared.sessionTombstones, [{ id: 'a', deletedAt: 12_000 }]);
});

test('a cloud copy of reps cleared by a reset does not come back on the next pull', () => {
  const cleared = clearSessionHistory(state({ sessions: [rep('a'), rep('b')] }), 9_000);
  const merged = mergeState(cleared, state({ sessions: [rep('a'), rep('b')] }));
  assert.deepStrictEqual(merged.sessions, []);
});

test('an account-scoped history reset records a monotonic account-wide watermark', () => {
  const cleared = clearSessionHistory(
    state({ sessions: [rep('known', 8_000)], sessionHistoryResetAt: 9_000 }),
    8_000,
    { syncAcrossDevices: true },
  );
  assert.strictEqual(cleared.sessionHistoryResetAt, 9_001);
});

test('a local-only history clear does not create a cloud reset watermark', () => {
  const cleared = clearSessionHistory(state({ sessions: [rep('local')] }), 9_000);
  assert.strictEqual(cleared.sessionHistoryResetAt, undefined);
});

test('a reset filters an unseen pre-reset rep from another device but keeps a post-reset rep', () => {
  const cleared = clearSessionHistory(state({ sessions: [rep('known', 5_000)] }), 9_000, {
    syncAcrossDevices: true,
  });
  const merged = mergeState(cleared, state({
    sessions: [rep('unseen-old', 8_000), rep('created-after-reset', 10_000)],
    sessionHistoryResetAt: cleared.sessionHistoryResetAt,
  }));
  assert.deepStrictEqual(merged.sessions.map(session => session.id), ['created-after-reset']);
  assert.strictEqual(merged.sessionHistoryResetAt, 9_000);
});

test('the newest account reset watermark wins and filters stale local sessions', () => {
  const merged = mergeState(
    state({
      sessions: [rep('stale-local', 10_000), rep('new-local', 13_000)],
      sessionHistoryResetAt: 10_000,
    }),
    state({ sessions: [], sessionHistoryResetAt: 12_000 }),
  );
  assert.strictEqual(merged.sessionHistoryResetAt, 12_000);
  assert.deepStrictEqual(merged.sessions.map(session => session.id), ['new-local']);
});

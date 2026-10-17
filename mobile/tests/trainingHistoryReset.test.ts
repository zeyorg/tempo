import { mergeState } from '../src/supabase/merge';
import { clearSessionHistory } from '../src/shared/lib/sessionTombstones';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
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

function state(overrides: Partial<UserState> = {}): UserState {
  return { sessions: [], onboardingComplete: true, ...overrides } as UserState;
}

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

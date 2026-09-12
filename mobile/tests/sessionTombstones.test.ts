import { recordSessionDeletion } from '../src/shared/lib/sessionTombstones';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function rep(id: string): SessionData {
  return {
    id,
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime: 1_000,
    endTime: 2_000,
    durationSeconds: 1_000,
    goal: 'write',
  };
}

test('recordSessionDeletion removes the visible rep and durably records its id', () => {
  const state: UserState = {
    sessions: [rep('keep'), rep('delete')],
    onboardingComplete: true,
  };
  const next = recordSessionDeletion(state, 'delete', 5_000);
  assert.deepStrictEqual(next.sessions.map(session => session.id), ['keep']);
  assert.deepStrictEqual(next.sessionTombstones, [{ id: 'delete', deletedAt: 5_000 }]);
  assert.deepStrictEqual(state.sessions.map(session => session.id), ['keep', 'delete']);
  assert.strictEqual(state.sessionTombstones, undefined);
});

test('recordSessionDeletion never moves an existing tombstone clock backwards', () => {
  const state: UserState = {
    sessions: [],
    sessionTombstones: [{ id: 'delete', deletedAt: 6_000 }],
    onboardingComplete: true,
  };
  assert.deepStrictEqual(
    recordSessionDeletion(state, 'delete', 5_000).sessionTombstones,
    [{ id: 'delete', deletedAt: 6_000 }],
  );
});

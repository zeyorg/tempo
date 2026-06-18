import { appendReps, buildLoggedRep, buildSeededReps, buildStateAtLevel } from '../src/shared/lib/devTools';
import { getStaminaTracking, STAMINA_LEVELS } from '../src/shared/lib/stamina';
import { getRepStatus } from '../src/shared/lib/trainingMetrics';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

const baseState: UserState = { sessions: [], onboardingComplete: true };

test('buildStateAtLevel lands on every target level 1..9', () => {
  for (let lvl = 1; lvl <= STAMINA_LEVELS.length; lvl++) {
    const state = buildStateAtLevel(baseState, lvl);
    const derived = getStaminaTracking(state.sessions).level;
    assert.strictEqual(derived, lvl, `target ${lvl} should derive level ${lvl}, got ${derived}`);
  }
});

test('buildStateAtLevel(1) needs no reps and preserves preferences', () => {
  const withPrefs: UserState = { sessions: [{ id: 'x' } as SessionData], onboardingComplete: true, preferences: { soundEnabled: false } };
  const state = buildStateAtLevel(withPrefs, 1);
  assert.strictEqual(state.sessions.length, 0);
  assert.strictEqual(state.preferences?.soundEnabled, false);
});

test('buildStateAtLevel lands at level 2 with zero progress into it', () => {
  const tracking = getStaminaTracking(buildStateAtLevel(baseState, 2).sessions);
  assert.strictEqual(tracking.level, 2);
  assert.strictEqual(tracking.completionsHit, 0);
});

test('buildSeededReps respects count and outcome mapping', () => {
  const clean = buildSeededReps({ count: 3, durationMinutes: 30, outcome: 'clean', urges: 0 });
  assert.strictEqual(clean.length, 3);
  assert.ok(clean.every(r => getRepStatus(r) === 'completed'));

  const returned = buildSeededReps({ count: 2, durationMinutes: 30, outcome: 'returned', urges: 1 });
  assert.ok(returned.every(r => getRepStatus(r) === 'returned'));

  const escaped = buildSeededReps({ count: 2, durationMinutes: 30, outcome: 'escaped', urges: 1 });
  assert.ok(escaped.every(r => getRepStatus(r) === 'failed'));
});

test('escaped reps end early and earn no level credit', () => {
  const before = getStaminaTracking([]).completionsHit;
  const escaped = buildSeededReps({ count: 5, durationMinutes: 15, outcome: 'escaped', urges: 1 });
  assert.ok(escaped.every(r => r.durationSeconds < r.targetDurationMinutes! * 60));
  const after = getStaminaTracking(escaped).completionsHit;
  assert.strictEqual(after, before);
});

test('urge count matches attached urge pause blocks', () => {
  const reps = buildSeededReps({ count: 1, durationMinutes: 30, outcome: 'clean', urges: 4 });
  const urgeBlocks = (reps[0].pauses || []).filter(p => p.type === 'urge');
  assert.strictEqual(urgeBlocks.length, 4);
});

test('buildLoggedRep returns a single rep', () => {
  const rep = buildLoggedRep({ durationMinutes: 30, outcome: 'clean', urges: 2 });
  assert.strictEqual(rep.type, 'Focus');
  assert.strictEqual((rep.pauses || []).filter(p => p.type === 'urge').length, 2);
});

test('appendReps preserves existing sessions', () => {
  const existing: UserState = { sessions: buildSeededReps({ count: 2, durationMinutes: 30, outcome: 'clean', urges: 0 }), onboardingComplete: true };
  const next = appendReps(existing, buildSeededReps({ count: 3, durationMinutes: 30, outcome: 'clean', urges: 0 }));
  assert.strictEqual(next.sessions.length, 5);
});

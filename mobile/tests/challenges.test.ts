import { CHALLENGES, getChallengeById, startChallenge, syncChallengeProgress } from '../src/shared/lib/challenges';
import { todayKeyFromTime } from '../src/shared/lib/dateTime';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function keyDaysAgo(days: number): string {
  return todayKeyFromTime(Date.now() - days * 24 * 60 * 60 * 1000);
}

let seq = 0;
function session(overrides: Partial<SessionData> = {}): SessionData {
  seq += 1;
  const start = overrides.startTime ?? Date.now();
  const durationSeconds = overrides.durationSeconds ?? 15 * 60;
  return {
    id: `chal-s-${seq}`,
    type: 'Focus',
    mode: 'Light',
    depth: 'Deep',
    startTime: start,
    endTime: start + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: 15,
    goal: 'challenge test rep',
    pauses: [],
    ...overrides,
  };
}

function baseUserState(overrides: Partial<UserState> = {}): UserState {
  return {
    sessions: [],
    onboardingComplete: true,
    ...overrides,
  };
}

test('CHALLENGES has no duplicate ids (F-110)', () => {
  const ids = CHALLENGES.map(c => c.id);
  assert.strictEqual(new Set(ids).size, ids.length, `duplicate challenge ids found: ${ids.join(', ')}`);
});

test('an incomplete challenge past its window is dropped from active, not marked completed (F-018)', () => {
  const staleStart = keyDaysAgo(10); // starter-3day's window (durationDays: 3) is long past
  const state = baseUserState({
    activeChallenges: [{ id: 'starter-3day', startDate: staleStart, progress: 0 }],
    sessions: [], // no qualifying sessions -- it never completed
  });
  const { state: synced, newlyCompleted } = syncChallengeProgress(state);
  assert.strictEqual(synced.activeChallenges?.length, 0, 'expired incomplete challenge must be removed from active');
  assert.ok(
    !(synced.completedChallenges || []).some(c => c.id === 'starter-3day'),
    'an expired challenge did not complete -- it must not land in completedChallenges',
  );
  assert.strictEqual(newlyCompleted.length, 0);
});

test('a challenge still inside its window is kept active even without progress (F-018 does not fire early)', () => {
  const freshStart = todayKeyFromTime(Date.now());
  const state = baseUserState({
    activeChallenges: [{ id: 'starter-3day', startDate: freshStart, progress: 0 }],
    sessions: [],
  });
  const { state: synced } = syncChallengeProgress(state);
  assert.strictEqual(synced.activeChallenges?.length, 1, 'a challenge still inside its window must not be dropped');
});

test('startChallenge refuses to restart an already-completed challenge id (F-109)', () => {
  const state = baseUserState({
    completedChallenges: [{ id: 'starter-3day', startDate: keyDaysAgo(5), progress: 3, completedAt: Date.now() }],
  });
  const next = startChallenge(state, 'starter-3day');
  assert.strictEqual(next, state, 'starting an already-completed challenge must be a no-op');
  assert.ok(!(next.activeChallenges || []).some(c => c.id === 'starter-3day'));
});

test('syncChallengeProgress never appends a duplicate completion for an already-completed id (F-109)', () => {
  const startDate = keyDaysAgo(1);
  const liveReturn = () => session({
    outcome: 'returned',
    pauses: [{
      type: 'urge',
      startTime: Date.now() - 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 60,
      returnedToFocusAtElapsedSeconds: 400,
    }],
  });
  const state = baseUserState({
    // An active duplicate for an id already present in completedChallenges
    // shouldn't normally arise now that startChallenge guards against it, but
    // syncChallengeProgress must defend against it independently too.
    activeChallenges: [{ id: 'return-trio', startDate, progress: 3 }],
    completedChallenges: [{ id: 'return-trio', startDate, progress: 3, completedAt: Date.now() - 1000 }],
    sessions: [liveReturn(), liveReturn(), liveReturn()],
  });
  const { state: synced, newlyCompleted } = syncChallengeProgress(state);
  const completedEntries = (synced.completedChallenges || []).filter(c => c.id === 'return-trio');
  assert.strictEqual(completedEntries.length, 1, 'must not duplicate an already-completed challenge id');
  assert.strictEqual(newlyCompleted.length, 0, 'an already-completed challenge must not celebrate again');
  assert.strictEqual(synced.activeChallenges?.length, 0, 'the stale active duplicate must still be cleared out');
});

test('manual-only sessions do not complete the starter-3day challenge (F-129)', () => {
  const def = getChallengeById('starter-3day')!;
  const startDate = todayKeyFromTime(Date.now());
  const manualSessions = [0, 1, 2].map(daysAgo => session({
    startTime: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
    isManual: true,
  }));
  assert.strictEqual(def.computeProgress(manualSessions, startDate), 0, 'manual-only days must not count toward starter-3day');
});

test('mixing manual and live sessions only counts the live ones toward starter-3day (F-129)', () => {
  const def = getChallengeById('starter-3day')!;
  const startDate = todayKeyFromTime(Date.now());
  // The challenge window runs forward from startDate (today) for 3 days, so both
  // fixtures must fall on/after today, not before it.
  const sessions = [
    session({ startTime: Date.now(), isManual: true }), // manual today -- must not count
    session({ startTime: Date.now() + 1 * 24 * 60 * 60 * 1000, isManual: false }), // live tomorrow -- counts
  ];
  assert.strictEqual(def.computeProgress(sessions, startDate), 1);
});

test('manual returns do not complete return-trio (F-129)', () => {
  const def = getChallengeById('return-trio')!;
  const startDate = todayKeyFromTime(Date.now());
  const manualReturns = [0, 1, 2].map(() => session({
    outcome: 'returned',
    isManual: true,
    pauses: [{
      type: 'urge',
      startTime: Date.now() - 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 60,
      returnedToFocusAtElapsedSeconds: 400,
    }],
  }));
  assert.strictEqual(def.computeProgress(manualReturns, startDate), 0);
});

test('a manual deep-cut rep does not complete deep-cut (F-129)', () => {
  const def = getChallengeById('deep-cut')!;
  const startDate = todayKeyFromTime(Date.now());
  const manualDeepCut = [session({
    outcome: 'completed',
    durationSeconds: 50 * 60,
    isManual: true,
  })];
  assert.strictEqual(def.computeProgress(manualDeepCut, startDate), 0);
});

test('Return Trio ignores a sub-60s returned rep', () => {
  const startDate = keyDaysAgo(1);
  const shortReturn = session({
    outcome: 'returned',
    durationSeconds: 45,
    pauses: [{ type: 'urge', startTime: Date.now() - 30 * 1000, durationSeconds: 10, pausedAtElapsedSeconds: 10, returnedToFocusAtElapsedSeconds: 20 }],
  });
  assert.strictEqual(getChallengeById('return-trio')!.computeProgress([shortReturn], startDate), 0);
});

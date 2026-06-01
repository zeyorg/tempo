import { getDailyCapacityRemaining } from '../src/shared/lib/load';
import { getFrictionActionsForRoute } from '../src/shared/constants/friction';
import { getVisibleLogSessions } from '../src/shared/lib/logFilters';
import { getRecommendedSession } from '../src/shared/lib/recommendation';
import { getStaminaTracking } from '../src/shared/lib/stamina';
import { getFocusRepMetrics, getRepStatus, getReviewDisclosure, hasMeaningfulReturn } from '../src/shared/lib/trainingMetrics';
import { getWeeklyPrescription } from '../src/shared/lib/weeklyPrescription';
import { SessionData, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();

  return {
    id: overrides.id || `session-${now}-${Math.random()}`,
    type: overrides.type || 'Problem Solving',
    mode: overrides.mode || 'Light',
    depth: overrides.depth || 'Deep',
    startTime: overrides.startTime || now - 15 * 60 * 1000,
    endTime: overrides.endTime || now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 15,
    goal: overrides.goal || 'Test one focused rep',
    pauses: overrides.pauses || [],
    rating: overrides.rating || {
      effort: 'Medium',
      focus: 'Strong',
      difficulty: 'Normal',
      energyAfter: 'Stable',
      distraction: 'Low',
    },
    ...overrides,
  };
}

test('completed reps count as successful focus reps', () => {
  const completed = session({ outcome: 'completed' });
  assert.strictEqual(getRepStatus(completed), 'completed');

  const metrics = getFocusRepMetrics([completed]);
  assert.strictEqual(metrics.totalReps, 1);
  assert.strictEqual(metrics.completedReps, 1);
  assert.strictEqual(metrics.failedReps, 0);
});

test('returned reps require meaningful focus after the urge', () => {
  const returned = session({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    outcome: 'returned',
    pauses: [
      {
        type: 'urge',
        startTime: Date.now() - 9 * 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 6 * 60,
      },
    ],
  });

  assert.strictEqual(hasMeaningfulReturn(returned), true);
  assert.strictEqual(getRepStatus(returned), 'returned');
});

test('stamina advances after enough clean target completions', () => {
  const sessions = [
    session({ startTime: 1, endTime: 1 + 15 * 60 * 1000, targetDurationMinutes: 15, durationSeconds: 15 * 60 }),
    session({ startTime: 2, endTime: 2 + 15 * 60 * 1000, targetDurationMinutes: 15, durationSeconds: 15 * 60 }),
  ];

  const stamina = getStaminaTracking(sessions);
  assert.strictEqual(stamina.level, 2);
  assert.strictEqual(stamina.currentDurationTarget, 20);
});

test('low capacity recommends recovery', () => {
  const now = Date.now();
  const heavySessions = Array.from({ length: 6 }, (_, index) =>
    session({
      id: `heavy-${index}`,
      startTime: now - (index + 1) * 60 * 1000,
      endTime: now - index * 60 * 1000,
      mode: 'Intense',
      targetDurationMinutes: 60,
      durationSeconds: 60 * 60,
      rating: {
        effort: 'High',
        focus: 'Strong',
        difficulty: 'Hard',
        energyAfter: 'Drained',
        distraction: 'Low',
      },
    })
  );
  const userState: UserState = {
    trainingGoal: 'Hard Work',
    sessions: heavySessions,
    onboardingComplete: true,
  };

  assert.strictEqual(getDailyCapacityRemaining(heavySessions), 0);
  assert.strictEqual(getRecommendedSession(userState).kind, 'recovery');
});

test('sub-minute attempts do not trigger reset recommendations', () => {
  const now = Date.now();
  const userState: UserState = {
    trainingGoal: 'Hard Work',
    onboardingComplete: true,
    sessions: [
      session({
        id: 'countable-failure',
        startTime: now - 10 * 60 * 1000,
        endTime: now - 9 * 60 * 1000,
        durationSeconds: 5 * 60,
        targetDurationMinutes: 15,
        outcome: 'failed',
        actualEscapeRoute: 'Phone',
      }),
      session({
        id: 'too-short-attempt',
        startTime: now - 30 * 1000,
        endTime: now - 25 * 1000,
        durationSeconds: 5,
        targetDurationMinutes: 15,
        outcome: 'failed',
        actualEscapeRoute: 'Phone',
        reflectionTags: ['Low energy'],
      }),
    ],
  };

  assert.notStrictEqual(getRecommendedSession(userState).kind, 'recovery');
});

test('review disclosure stays simple before three live focus reps', () => {
  const metrics = getFocusRepMetrics([
    session({ id: 'live-1' }),
    session({ id: 'live-2' }),
  ]);
  const disclosure = getReviewDisclosure(metrics);

  assert.strictEqual(disclosure.level, 'simple');
  assert.strictEqual(disclosure.showPatternHints, false);
  assert.strictEqual(disclosure.showFullAnalytics, false);
});

test('review disclosure shows pattern hints at three live focus reps', () => {
  const metrics = getFocusRepMetrics([
    session({ id: 'live-1' }),
    session({ id: 'live-2' }),
    session({ id: 'live-3' }),
  ]);
  const disclosure = getReviewDisclosure(metrics);

  assert.strictEqual(disclosure.level, 'partial');
  assert.strictEqual(disclosure.showPatternHints, true);
  assert.strictEqual(disclosure.showFullAnalytics, false);
});

test('review disclosure shows full analytics at five live focus reps', () => {
  const metrics = getFocusRepMetrics(Array.from({ length: 5 }, (_, index) => session({ id: `live-${index}` })));
  const disclosure = getReviewDisclosure(metrics);

  assert.strictEqual(disclosure.level, 'full');
  assert.strictEqual(disclosure.showPatternHints, true);
  assert.strictEqual(disclosure.showFullAnalytics, true);
});

test('emergency urges recovery and manual logs do not unlock review analytics', () => {
  const metrics = getFocusRepMetrics([
    session({ id: 'live-1' }),
    session({ id: 'manual-1', isManual: true }),
    session({ id: 'manual-2', isManual: true }),
    session({ id: 'recovery-1', mode: 'Recovery', type: 'Walk', depth: 'Shallow' }),
    session({ id: 'urge-1', isEmergencyUrge: true, type: 'Admin', depth: 'Shallow', targetDurationMinutes: 0, durationSeconds: 30 }),
  ]);
  const disclosure = getReviewDisclosure(metrics);

  assert.strictEqual(metrics.totalReps, 3);
  assert.strictEqual(metrics.liveFocusReps, 1);
  assert.strictEqual(metrics.manualFocusReps, 2);
  assert.strictEqual(disclosure.level, 'simple');
  assert.strictEqual(disclosure.showPatternHints, false);
  assert.strictEqual(disclosure.showFullAnalytics, false);
});

test('returned outcome wins even when an actual route was logged', () => {
  const returned = session({
    outcome: 'returned',
    actualEscapeRoute: 'Phone',
    unloggedEscape: 'No',
    pauses: [
      {
        type: 'urge',
        startTime: Date.now() - 8 * 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 6 * 60,
      },
    ],
  });

  assert.strictEqual(getRepStatus(returned), 'returned');
});

test('friction actions persist on a protected rep and count in analytics', () => {
  const action = getFrictionActionsForRoute('Phone')[0];
  const protectedSession = session({
    predictedEscapeRoute: 'Phone',
    protectedRep: true,
    frictionActions: [{ id: action.id, completed: true, value: 'Across the room' }],
  });

  const metrics = getFocusRepMetrics([protectedSession]);
  assert.strictEqual(protectedSession.frictionActions?.[0].value, 'Across the room');
  assert.strictEqual(metrics.protectedReps, 1);
});

test('weekly prescription recommends a route-specific friction action and duration', () => {
  const sessions = [
    session({ id: 'one', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'YouTube', targetDurationMinutes: 10 }),
    session({ id: 'two', predictedEscapeRoute: 'YouTube', actualEscapeRoute: 'YouTube', targetDurationMinutes: 10 }),
    session({ id: 'three', predictedEscapeRoute: 'Phone', actualEscapeRoute: 'Phone', targetDurationMinutes: 15 }),
  ];

  const prescription = getWeeklyPrescription(sessions);
  assert.strictEqual(prescription.route, 'YouTube');
  assert.strictEqual(prescription.recommendedDurationMinutes, 12);
  assert.ok(prescription.frictionActionLabel?.includes('Close'));
});

test('log filters keep emergency urges visible in the user story', () => {
  const rep = session({ id: 'rep' });
  const urge = session({ id: 'urge', isEmergencyUrge: true, durationSeconds: 30, targetDurationMinutes: 0 });
  const reset = session({ id: 'reset', mode: 'Recovery', type: 'Walk', depth: 'Shallow' });

  assert.deepStrictEqual(getVisibleLogSessions([rep, urge, reset], 'urges').map(s => s.id), ['urge']);
  assert.deepStrictEqual(getVisibleLogSessions([rep, urge, reset], 'resets').map(s => s.id), ['reset']);
  assert.deepStrictEqual(getVisibleLogSessions([rep, urge, reset], 'all').map(s => s.id), ['rep', 'urge', 'reset']);
});

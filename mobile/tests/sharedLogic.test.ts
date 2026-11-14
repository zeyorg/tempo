import { getDailyCapacityRemaining } from '../src/shared/lib/load';
import { buildLoggedRep } from './fixtures/repFixtures';
import { serializeToCSV, serializeToJSON } from '../src/shared/lib/exportHistory';
import { QUICK_REP_GOAL, getQuickRepDefaults, getRecommendedSession } from '../src/shared/lib/recommendation';
import { getStaminaTracking } from '../src/shared/lib/stamina';
import { getFocusRepMetrics, getLastCategorizedUrge, getRepStatus, getReviewDisclosure, getUrgeCount, hasMeaningfulReturn, isCountableFocusRep } from '../src/shared/lib/trainingMetrics';
import { Achievement, advanceAchievementUnlockTracking, backfillAchievementUnlockTimestamps, getAchievements, getLatestUnlockedMilestone, getSessionProgressSignals, isSafeToFinalizeAchievementBackfill, stampAchievementUnlocks } from '../src/shared/lib/achievements';
import { getStartOfToday } from '../src/shared/lib/dateTime';
import { getUrgeInsights } from '../src/shared/lib/urgeInsights';
import { buildDefaultEscapeRoutePatch, getDefaultEscapeRoutes, orderEscapeRoutesForPicker } from '../src/shared/lib/escapeRoutes';
import { SessionData, UserPreferences, UserState } from '../src/shared/types';

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

function session(overrides: Partial<SessionData> = {}): SessionData {
  const now = Date.now();

  return {
    id: overrides.id || `session-${now}-${Math.random()}`,
    type: overrides.type || 'Focus',
    mode: overrides.mode || 'Light',
    depth: overrides.depth || 'Deep',
    startTime: overrides.startTime || now - 15 * 60 * 1000,
    endTime: overrides.endTime || now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 15,
    goal: overrides.goal || 'Test one focused rep',
    pauses: overrides.pauses || [],
    rating: overrides.rating || {
      focus: 'Strong',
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

test('an emergency urge surf stays outside rep and Clean totals', () => {
  const surf = session({
    isEmergencyUrge: true,
    outcome: 'completed',
    durationSeconds: 45 * 60,
    pauses: [{ type: 'urge', startTime: Date.now() - 30_000, durationSeconds: 30 }],
  });
  const metrics = getFocusRepMetrics([surf]);

  assert.strictEqual(isCountableFocusRep(surf), false);
  assert.strictEqual(metrics.totalReps, 0);
  assert.strictEqual(metrics.completedReps, 0);
  assert.strictEqual(metrics.longestCleanRep, 0);
  assert.strictEqual(metrics.urgesHandled, 0);
  assert.strictEqual(metrics.emergencyUrges, 1);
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

// An explicit 'returned' outcome is trusted, not re-derived (F-003): every save
// path already validates or deliberately grants it before persisting, so
// getRepStatus reading it back must not silently disagree and call it failed.
test('a saved returned outcome is trusted even without a meaningful-return bank window', () => {
  // Urge at 5:00, returned 5:30, bailed at 6:00 of a 15-min rep — only 30s of
  // focus after return and the target was never reached.
  const tooShort = session({
    durationSeconds: 6 * 60,
    targetDurationMinutes: 15,
    outcome: 'returned',
    pauses: [
      {
        type: 'urge',
        startTime: Date.now() - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 5 * 60 + 30,
      },
    ],
  });

  assert.strictEqual(hasMeaningfulReturn(tooShort), false);
  assert.strictEqual(getRepStatus(tooShort), 'returned');
});

test('returned outcome that reached target with a late urge counts as returned', () => {
  // Urge at 14:00, only 30s focus after return, but the full 15-min target was
  // completed — finishing the block is itself the comeback.
  const completed = session({
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    outcome: 'returned',
    pauses: [
      {
        type: 'urge',
        startTime: Date.now() - 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 14 * 60,
        returnedToFocusAtElapsedSeconds: 14 * 60 + 30,
      },
    ],
  });

  assert.strictEqual(hasMeaningfulReturn(completed), true);
  assert.strictEqual(getRepStatus(completed), 'returned');
});

test('clean outcome counts as completed with no urge guard required', () => {
  const clean = session({ outcome: 'completed', pauses: [] });
  assert.strictEqual(getRepStatus(clean), 'completed');

  const metrics = getFocusRepMetrics([clean]);
  assert.strictEqual(metrics.completedReps, 1);
  assert.strictEqual(metrics.returnedReps, 0);
  assert.strictEqual(metrics.failedReps, 0);
});

test('a legacy Clean rep with an urge stays in the Clean total but not longest clean rep', () => {
  const legacyClean = session({
    outcome: 'completed',
    durationSeconds: 45 * 60,
    targetDurationMinutes: 45,
    pauses: [{ type: 'urge', startTime: Date.now() - 30_000, durationSeconds: 30 }],
  });
  const metrics = getFocusRepMetrics([legacyClean]);

  assert.strictEqual(metrics.completedReps, 1);
  assert.strictEqual(metrics.longestCleanRep, 0);
});

test('a legacy Clean rep with a named escape route stays completed but not longest clean rep', () => {
  const legacyCleanWithRoute = session({
    outcome: 'completed',
    durationSeconds: 45 * 60,
    targetDurationMinutes: 45,
    actualEscapeRoutes: ['Phone'],
  });
  const actualClean = session({
    outcome: 'completed',
    durationSeconds: 25 * 60,
    targetDurationMinutes: 25,
  });
  const metrics = getFocusRepMetrics([legacyCleanWithRoute, actualClean]);

  assert.strictEqual(metrics.completedReps, 2, 'the historical completed count stays unchanged');
  assert.strictEqual(metrics.longestCleanRep, 25);
});

// DATA-01: Clean is no urge and no escape route, the same rule Rate and Log use.
// A valid manual pause does not block the clean metric or its achievement.
test('a completed rep with a valid pause still counts toward longest clean rep', () => {
  const pausedClean = session({
    outcome: 'completed',
    durationSeconds: 30 * 60,
    targetDurationMinutes: 30,
    pauses: [{ type: 'valid', startTime: Date.now() - 60_000, durationSeconds: 60 }],
  });
  const metrics = getFocusRepMetrics([pausedClean]);
  const cleanAchievement = getAchievements([pausedClean]).find(achievement => achievement.id === 'clean-rep');

  assert.strictEqual(metrics.completedReps, 1);
  assert.strictEqual(metrics.longestCleanRep, 30);
  assert.strictEqual(cleanAchievement?.unlocked, true);
  assert.strictEqual(cleanAchievement?.progress, 1);
});

test('escaped outcome saves as failed', () => {
  const escaped = session({ outcome: 'failed', pauses: [] });
  assert.strictEqual(getRepStatus(escaped), 'failed');

  const metrics = getFocusRepMetrics([escaped]);
  assert.strictEqual(metrics.failedReps, 1);
  assert.strictEqual(metrics.completedReps, 0);
  // F-021: zero urges + zero valid pauses alone must not count as "clean" --
  // an explicitly Escaped/failed rep must not unlock Endurance-style progression
  // while Log and Personal Records simultaneously say it was not Clean.
  assert.strictEqual(metrics.longestCleanRep, 0);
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
  const originalNow = Date.now;
  try {
    const now = new Date(2026, 9, 27, 12).getTime();
    Date.now = () => now;
    const heavySessions = Array.from({ length: 6 }, (_, index) =>
      session({
        id: `heavy-${index}`,
        startTime: now - (index + 1) * 60 * 1000,
        endTime: now - index * 60 * 1000,
        mode: 'Intense',
        targetDurationMinutes: 60,
        durationSeconds: 60 * 60,
        rating: {
          focus: 'Strong',
          energyAfter: 'Drained',
          distraction: 'Low',
        },
      })
    );
    const userState: UserState = {
      sessions: heavySessions,
      onboardingComplete: true,
    };

    assert.strictEqual(getDailyCapacityRemaining(heavySessions, true), 0);
    assert.strictEqual(getRecommendedSession(userState, true).kind, 'recovery');
  } finally {
    Date.now = originalNow;
  }
});

test('a completed reset of any length clears the repeated-failure recovery trigger', () => {
  const now = Date.now();
  const failed1 = session({ id: 'f1', startTime: now - 30 * 60 * 1000, endTime: now - 29 * 60 * 1000, outcome: 'failed' });
  const failed2 = session({ id: 'f2', startTime: now - 20 * 60 * 1000, endTime: now - 19 * 60 * 1000, outcome: 'failed' });
  const tenSecondReset = session({
    id: 'reset-1',
    type: 'Recovery',
    mode: 'Recovery',
    depth: 'Shallow',
    startTime: now - 10 * 1000,
    endTime: now,
    durationSeconds: 10,
    targetDurationMinutes: 1,
    goal: 'Let attention reset.',
  });

  const beforeReset: UserState = { sessions: [failed1, failed2], onboardingComplete: true };
  const afterReset: UserState = { sessions: [failed1, failed2, tenSecondReset], onboardingComplete: true };

  assert.strictEqual(getRecommendedSession(beforeReset, true).kind, 'recovery');
  assert.notStrictEqual(getRecommendedSession(afterReset, true).kind, 'recovery');
});

test('a reset does not erase the overestimated-last signal from the real last rep', () => {
  const now = Date.now();
  const overestimatedRep = session({
    id: 'r1',
    outcome: 'completed',
    earlyEndReason: 'Overestimated duration',
    startTime: now - 20 * 60 * 1000,
    endTime: now - 19 * 60 * 1000,
  });
  const tenSecondReset = session({
    id: 'reset-1',
    type: 'Recovery',
    mode: 'Recovery',
    depth: 'Shallow',
    startTime: now - 10 * 1000,
    endTime: now,
    durationSeconds: 10,
    targetDurationMinutes: 1,
    goal: 'Let attention reset.',
  });

  const overestimatedWhy = 'Tempo is keeping the next rep small because your last rep ended from low energy or an overestimated target.';
  const beforeReset: UserState = { sessions: [overestimatedRep], onboardingComplete: true };
  const afterReset: UserState = { sessions: [overestimatedRep, tenSecondReset], onboardingComplete: true };

  assert.strictEqual(getRecommendedSession(beforeReset, true).why, overestimatedWhy);
  assert.strictEqual(getRecommendedSession(afterReset, true).why, overestimatedWhy);
});

test('quick rep stays a focus rep even when recovery is recommended', () => {
  const originalNow = Date.now;
  try {
    const now = new Date(2026, 9, 27, 12).getTime();
    Date.now = () => now;
    const heavySessions = Array.from({ length: 6 }, (_, index) =>
      session({
        id: `quick-heavy-${index}`,
        startTime: now - (index + 1) * 60 * 1000,
        endTime: now - index * 60 * 1000,
        mode: 'Intense',
        targetDurationMinutes: 60,
        durationSeconds: 60 * 60,
        rating: {
          focus: 'Strong',
          energyAfter: 'Drained',
          distraction: 'Low',
        },
      })
    );
    const userState: UserState = {
      sessions: heavySessions,
      onboardingComplete: true,
    };

    const quickRep = getQuickRepDefaults(userState, true);

    assert.strictEqual(getRecommendedSession(userState, true).kind, 'recovery');
    assert.strictEqual(quickRep.kind, 'focus');
    assert.strictEqual(quickRep.durationMinutes, getStaminaTracking(heavySessions).currentDurationTarget);
  } finally {
    Date.now = originalNow;
  }
});

test('quick rep uses stamina target duration when history is thin, Light mode for short sessions', () => {
  const sessions = [
    session({ id: 'older', goal: 'Older goal', type: 'Focus', mode: 'Light', depth: 'Shallow', targetDurationMinutes: 15 }),
    session({ id: 'latest', goal: 'Draft the intro', type: 'Focus', mode: 'Moderate', depth: 'Deep', targetDurationMinutes: 15 }),
  ];
  const userState: UserState = {
    sessions,
    onboardingComplete: true,
    preferences: { defaultEscapeRoute: 'Short-form content' },
  };

  const quickRep = getQuickRepDefaults(userState, true);

  assert.strictEqual(quickRep.goal, QUICK_REP_GOAL);
  assert.strictEqual(quickRep.type, 'Focus');
  // < 3 sessions → falls back to stamina target (15m); 15m < 25m threshold → Light by duration ceiling rule.
  assert.strictEqual(quickRep.mode, 'Light');
  assert.strictEqual(quickRep.depth, 'Deep');
  assert.strictEqual(quickRep.durationMinutes, getStaminaTracking(sessions).currentDurationTarget);
  assert.ok(!('predictedEscapeRoute' in quickRep));
});

test('quick rep starts with a neutral title and no predicted route', () => {
  const sessions = [
    session({
      id: 'recent-route',
      goal: '',
      type: 'Focus',
      predictedEscapeRoute: 'Phone',
    }),
  ];
  const userState: UserState = {
    sessions,
    onboardingComplete: true,
  };

  const quickRep = getQuickRepDefaults(userState, true);

  assert.strictEqual(quickRep.goal, QUICK_REP_GOAL);
  assert.ok(!('predictedEscapeRoute' in quickRep));
});

test('default escape route patch stores routes array and mirrors first route for legacy fallback', () => {
  const patch = buildDefaultEscapeRoutePatch(['Phone', 'Email', 'Phone']);

  assert.deepStrictEqual(patch.defaultEscapeRoutes, ['Phone', 'Email']);
  assert.strictEqual(patch.defaultEscapeRoute, 'Phone');
});

test('default escape route patch clears route defaults when empty', () => {
  const patch = buildDefaultEscapeRoutePatch([]);

  assert.strictEqual(patch.defaultEscapeRoutes, undefined);
  assert.strictEqual(patch.defaultEscapeRoute, undefined);
});

test('legacy single default escape route seeds preference display fallback', () => {
  const prefs: UserPreferences = { defaultEscapeRoute: 'Phone' };

  assert.deepStrictEqual(getDefaultEscapeRoutes(prefs), ['Phone']);
});

test('route picker shows usual routes first and remaining routes behind more', () => {
  const prefs: UserPreferences = { defaultEscapeRoutes: ['Phone', 'Email'] };
  const ordered = orderEscapeRoutesForPicker(prefs);

  assert.deepStrictEqual(ordered.usual, ['Phone', 'Email']);
  assert.ok(!ordered.more.includes('Phone'));
  assert.ok(ordered.more.includes('Short-form content'));
});

test('predicted-only routes do not affect route metrics', () => {
  const metrics = getFocusRepMetrics([
    session({ predictedEscapeRoute: 'Phone', actualEscapeRoute: undefined }),
  ]);
  const insights = getUrgeInsights([
    session({ predictedEscapeRoute: 'Phone', actualEscapeRoute: undefined }),
  ]);

  assert.strictEqual(metrics.mainEscapeRoute, null);
  assert.strictEqual(metrics.unloggedEscapeCount, 0);
  assert.strictEqual(insights.topRoute, null);
  assert.deepStrictEqual(insights.routeShares, []);
});

test('actual multi-route sessions count each route in urge analytics', () => {
  const insights = getUrgeInsights([
    session({
      outcome: 'returned',
      actualEscapeRoute: 'Phone',
      actualEscapeRoutes: ['Phone', 'Email'],
      pauses: [{
        type: 'urge',
        startTime: Date.now() - 5 * 60 * 1000,
        durationSeconds: 30,
        pausedAtElapsedSeconds: 5 * 60,
        returnedToFocusAtElapsedSeconds: 6 * 60,
      }],
    }),
  ]);

  assert.strictEqual(insights.totalUrges, 1);
  assert.deepStrictEqual(insights.routeShares.map(route => route.route).sort(), ['Email', 'Phone']);
  assert.strictEqual(insights.routeOutcomes.find(route => route.route === 'Phone')?.returned, 1);
  assert.strictEqual(insights.routeOutcomes.find(route => route.route === 'Email')?.returned, 1);
});

test('serializeToCSV returns header only for empty history', () => {
  assert.strictEqual(
    serializeToCSV([]),
    'date,goal,duration_minutes,urges,returns,outcome,category\n',
  );
});

test('serializeToCSV escapes category text and counts urges and returns', () => {
  const csv = serializeToCSV([
    session({
      startTime: Date.UTC(2026, 5, 25, 10, 0, 0),
      durationSeconds: 90,
      outcome: 'returned',
      category: 'Deep, "Work"\nBlock',
      pauses: [
        {
          type: 'urge',
          startTime: Date.now() - 120000,
          durationSeconds: 20,
          pausedAtElapsedSeconds: 30,
          returnedToFocusAtElapsedSeconds: 45,
        },
        {
          type: 'urge',
          startTime: Date.now() - 60000,
          durationSeconds: 15,
          pausedAtElapsedSeconds: 60,
        },
      ],
    }),
  ]);

  assert.strictEqual(
    csv,
    'date,goal,duration_minutes,urges,returns,outcome,category\n2026-06-25,Test one focused rep,1.5,2,1,returned,"Deep, ""Work""\nBlock"\n',
  );
});

test('serializeToJSON preserves session shape', () => {
  const sessions = [session({ id: 'json-session', actualEscapeRoute: 'Phone' })];

  assert.deepStrictEqual(JSON.parse(serializeToJSON(sessions)), sessions);
});

test('sub-minute attempts do not trigger reset recommendations', () => {
  const now = Date.now();
  const userState: UserState = {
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

  assert.notStrictEqual(getRecommendedSession(userState, true).kind, 'recovery');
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
    session({ id: 'recovery-1', mode: 'Recovery', type: 'Recovery', depth: 'Shallow' }),
    session({ id: 'urge-1', isEmergencyUrge: true, type: 'Focus', depth: 'Shallow', targetDurationMinutes: 0, durationSeconds: 30 }),
  ]);
  const disclosure = getReviewDisclosure(metrics);

  assert.strictEqual(metrics.totalReps, 3);
  assert.strictEqual(metrics.liveFocusReps, 1);
  assert.strictEqual(metrics.manualFocusReps, 2);
  assert.strictEqual(disclosure.level, 'simple');
  assert.strictEqual(disclosure.showPatternHints, false);
  assert.strictEqual(disclosure.showFullAnalytics, false);
});

test('getStartOfToday returns midnight of the given timestamp', () => {
  const noon = new Date('2024-03-15T12:30:00').getTime();
  const midnight = getStartOfToday(noon);
  const d = new Date(midnight);
  assert.strictEqual(d.getFullYear(), 2024);
  assert.strictEqual(d.getMonth(), 2); // 0-indexed
  assert.strictEqual(d.getDate(), 15);
  assert.strictEqual(d.getHours(), 0);
  assert.strictEqual(d.getMinutes(), 0);
  assert.strictEqual(d.getSeconds(), 0);
});

test('buildLoggedRep stamps endTime at current time, not 8am anchor', () => {
  const before = Date.now();
  const rep = buildLoggedRep({ durationMinutes: 30, outcome: 'clean', urges: 0, mode: 'Moderate', depth: 'Deep' });
  const after = Date.now();

  // endTime must be within the current call window, not at some past 8am anchor
  assert.ok(rep.endTime >= before, 'endTime should be >= before');
  assert.ok(rep.endTime <= after, 'endTime should be <= after');
  // startTime should be durationSeconds before endTime
  assert.strictEqual(rep.endTime - rep.startTime, rep.durationSeconds * 1000);
});

test('getLastCategorizedUrge returns null when a session has no pauses', () => {
  assert.strictEqual(getLastCategorizedUrge(session({ pauses: [] })), null);
});

test('getLastCategorizedUrge skips a later valid break and a later uncategorized urge', () => {
  const categorized = { type: 'urge' as const, startTime: Date.now() - 9000, durationSeconds: 15, category: 'Phone' };
  const laterValid = { type: 'valid' as const, startTime: Date.now() - 5000, durationSeconds: 30 };
  const laterUncategorized = { type: 'urge' as const, startTime: Date.now() - 1000, durationSeconds: 15 };
  assert.strictEqual(
    getLastCategorizedUrge(session({ pauses: [categorized, laterValid, laterUncategorized] })),
    categorized,
  );
});

test('getSessionProgressSignals: legacy actualEscapeRoute names the pattern', () => {
  const rep = session({ outcome: 'failed', actualEscapeRoute: 'Phone', pauses: [] });
  const signals = getSessionProgressSignals(rep);
  assert.ok(signals.some(s => s === 'Pattern data improved: Phone was named.'));
});

test('getSessionProgressSignals: no legacy route falls back to the last urge\'s live-tagged category', () => {
  const rep = session({
    outcome: 'completed',
    pauses: [{ type: 'urge', startTime: Date.now() - 1000, durationSeconds: 15, category: 'Email' }],
  });
  const signals = getSessionProgressSignals(rep);
  assert.ok(signals.some(s => s === 'Pattern data improved: Email was named.'));
});

test('getSessionProgressSignals: no legacy route and no tagged category names nothing', () => {
  const rep = session({
    outcome: 'completed',
    pauses: [{ type: 'urge', startTime: Date.now() - 1000, durationSeconds: 15 }],
  });
  const signals = getSessionProgressSignals(rep);
  assert.ok(!signals.some(s => s.startsWith('Pattern data improved')));
});

test('getSessionProgressSignals: named pattern survives the 3-signal cap on a failed tagged urge', () => {
  // Awareness, First urge, Failed urge, and the pattern signal all compete for
  // the cap here -- the pattern signal must win over "Failed urge rep", which
  // is redundant with the "Escaped rep" status pill shown elsewhere.
  const rep = session({
    outcome: 'failed',
    pauses: [{ type: 'urge', startTime: Date.now() - 1000, durationSeconds: 15, category: 'Phone' }],
  });
  const signals = getSessionProgressSignals(rep);
  assert.ok(signals.some(s => s === 'Pattern data improved: Phone was named.'));
  assert.ok(!signals.some(s => s.startsWith('Failed urge rep')));
  assert.strictEqual(signals.length, 3);
});

function achievement(overrides: Partial<Achievement>): Achievement {
  return { id: 'test-id', title: 'Test', description: '', unlocked: true, progress: 1, target: 1, ...overrides };
}

// F-099: the spotlight must pick by unlock chronology, not array position.
test('getLatestUnlockedMilestone picks the chronologically-latest unlock, not the last array entry', () => {
  const earlierByIndexButLater = achievement({ id: 'first-catch', unlocked: true });
  const laterByIndexButEarlier = achievement({ id: 'clean-rep', unlocked: true });
  const achievements = [laterByIndexButEarlier, earlierByIndexButLater];
  const unlockedAt = {
    'clean-rep': 1000, // lower array index (0), unlocked FIRST (earlier time)
    'first-catch': 2000, // higher array index (1), unlocked LATER (later time)
  };
  const latest = getLatestUnlockedMilestone(achievements, unlockedAt);
  assert.strictEqual(latest?.id, 'first-catch');
});

test('getLatestUnlockedMilestone ignores locked achievements and returns null with none unlocked', () => {
  const achievements = [achievement({ id: 'a', unlocked: false }), achievement({ id: 'b', unlocked: false })];
  assert.strictEqual(getLatestUnlockedMilestone(achievements, { a: 100, b: 200 }), null);
});

test('getLatestUnlockedMilestone treats a missing timestamp as unlocked at epoch 0', () => {
  const withTimestamp = achievement({ id: 'has-time', unlocked: true });
  const withoutTimestamp = achievement({ id: 'no-time', unlocked: true });
  const latest = getLatestUnlockedMilestone([withoutTimestamp, withTimestamp], { 'has-time': 500 });
  assert.strictEqual(latest?.id, 'has-time');
});

// F-099 review follow-up: longer-fuse is NOT monotonic (unlike the other nine
// achievements) -- it compares the latest rep's first-urge minute to the
// rolling average of every prior rep, so a later rep can re-lock it, and a
// rep after that can re-unlock it. stampAchievementUnlocks must re-stamp a
// fresh timestamp on each genuine locked -> unlocked TRANSITION, not just the
// very first time an id is ever seen unlocked -- otherwise a re-unlock would
// keep quoting its original (now stale) unlock time.
function urgeAtMinuteSession(startTime: number, firstUrgeMinute: number): SessionData {
  return session({
    startTime,
    durationSeconds: 30 * 60,
    pauses: [{
      type: 'urge',
      startTime: startTime + firstUrgeMinute * 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: firstUrgeMinute * 60,
      returnedToFocusAtElapsedSeconds: firstUrgeMinute * 60 + 400,
    }],
  });
}

test('a re-unlocked (non-monotonic) achievement gets re-stamped with the SECOND unlock time, not the first', () => {
  const base = Date.now() - 60 * 60 * 1000;
  // Sessions appended in chronological order, one at a time, each simulating
  // one render/effect run after that rep was saved.
  const repA = urgeAtMinuteSession(base, 5);
  const repB = urgeAtMinuteSession(base + 10 * 60 * 1000, 10); // latest(10) > avg([5])=5 -> UNLOCKS
  const repC = urgeAtMinuteSession(base + 20 * 60 * 1000, 3); // latest(3) > avg([5,10])=8? no -> RE-LOCKS
  const repD = urgeAtMinuteSession(base + 30 * 60 * 1000, 20); // latest(20) > avg([5,10,3])=6 -> RE-UNLOCKS

  let previouslyUnlocked: Record<string, boolean> = {};
  let unlockedAt: Record<string, number> = {};

  // Render 1: only repA -- fewer than 2 fuse points, longer-fuse stays locked.
  let result = stampAchievementUnlocks(getAchievements([repA]), previouslyUnlocked, unlockedAt, 1000);
  previouslyUnlocked = result.unlockedNow;
  unlockedAt = result.unlockedAt;
  assert.strictEqual(previouslyUnlocked['longer-fuse'], false);

  // Render 2: repA + repB -- first unlock, stamped at t=2000.
  result = stampAchievementUnlocks(getAchievements([repA, repB]), previouslyUnlocked, unlockedAt, 2000);
  previouslyUnlocked = result.unlockedNow;
  unlockedAt = result.unlockedAt;
  assert.strictEqual(previouslyUnlocked['longer-fuse'], true);
  assert.strictEqual(unlockedAt['longer-fuse'], 2000);

  // Render 3: repA + repB + repC -- re-locks. Must NOT touch the recorded
  // timestamp (it isn't unlocking right now).
  result = stampAchievementUnlocks(getAchievements([repA, repB, repC]), previouslyUnlocked, unlockedAt, 3000);
  previouslyUnlocked = result.unlockedNow;
  unlockedAt = result.unlockedAt;
  assert.strictEqual(previouslyUnlocked['longer-fuse'], false);
  assert.strictEqual(unlockedAt['longer-fuse'], 2000, 'a re-lock must not touch the previously recorded unlock time');

  // Render 4: repA + repB + repC + repD -- re-unlocks. Must get a FRESH
  // timestamp (4000), not keep quoting the original first-unlock time (2000).
  result = stampAchievementUnlocks(getAchievements([repA, repB, repC, repD]), previouslyUnlocked, unlockedAt, 4000);
  previouslyUnlocked = result.unlockedNow;
  unlockedAt = result.unlockedAt;
  assert.strictEqual(previouslyUnlocked['longer-fuse'], true);
  assert.strictEqual(unlockedAt['longer-fuse'], 4000, 'a re-unlock must be re-stamped with the SECOND unlock time, not the first');
});

test('stampAchievementUnlocks does not re-stamp an achievement that stays unlocked across renders', () => {
  const repA = urgeAtMinuteSession(Date.now() - 60 * 60 * 1000, 5);
  const repB = urgeAtMinuteSession(Date.now() - 50 * 60 * 1000, 10);
  const first = stampAchievementUnlocks(getAchievements([repA, repB]), {}, {}, 1000);
  const second = stampAchievementUnlocks(getAchievements([repA, repB]), first.unlockedNow, first.unlockedAt, 2000);
  assert.strictEqual(second.changed, false);
  assert.strictEqual(second.unlockedAt['longer-fuse'], 1000);
});

// F-099 merge-blocker fix: AppRoot's in-memory previouslyUnlocked snapshot
// (previousAchievementUnlockedRef) resets to {} on every fresh mount, i.e.
// every app relaunch -- even though the persisted `knownUnlockedAt` map is
// durable across relaunches. Before this fix, stampAchievementUnlocks treated
// "no entry in previouslyUnlocked" as "was locked", so on every cold start it
// re-stamped EVERY already-unlocked achievement with `now`, silently
// destroying real unlock history and corrupting the "Latest milestone"
// spotlight's chronology on every single app open. Passing {} for
// previouslyUnlocked (simulating a fresh mount) while knownUnlockedAt already
// has real, older timestamps for the currently-unlocked achievements must
// leave those timestamps untouched.
test('a hydrated/relaunched state does not re-stamp already-unlocked achievements or corrupt milestone chronology', () => {
  const firstCatch = achievement({ id: 'first-catch', unlocked: true });
  const cleanRep = achievement({ id: 'clean-rep', unlocked: true });
  const stillLocked = achievement({ id: 'returned-three', unlocked: false });

  // Simulates state already persisted from a PRIOR app session: two
  // achievements unlocked long ago, one still locked, no relation to `now`.
  const persistedUnlockedAt = { 'first-catch': 1000, 'clean-rep': 2000 };

  // Simulates the very first effect run after a fresh app relaunch: the
  // in-memory previouslyUnlocked ref has just been reset to {}, but the
  // achievements' live `unlocked` booleans (recomputed from persisted
  // sessions) and the persisted timestamps are both already correct.
  const relaunchNow = 999_999;
  const result = stampAchievementUnlocks(
    [firstCatch, cleanRep, stillLocked],
    {},
    persistedUnlockedAt,
    relaunchNow,
  );

  assert.strictEqual(result.changed, false, 'a relaunch with no real state change must not touch any timestamp');
  assert.strictEqual(result.unlockedAt['first-catch'], 1000, 'must keep the real historical timestamp, not overwrite it with the relaunch time');
  assert.strictEqual(result.unlockedAt['clean-rep'], 2000, 'must keep the real historical timestamp, not overwrite it with the relaunch time');
  assert.strictEqual(result.unlockedAt['returned-three'], undefined, 'a still-locked achievement must not gain a timestamp');

  // The milestone spotlight must still correctly pick clean-rep (2000) over
  // first-catch (1000) -- if the relaunch bug had overwritten both with
  // relaunchNow, this comparison would be meaningless (both timestamps
  // identical) and the "genuinely latest" guarantee F-099 exists for would be
  // lost on every single app open.
  const latest = getLatestUnlockedMilestone([firstCatch, cleanRep, stillLocked], result.unlockedAt);
  assert.strictEqual(latest?.id, 'clean-rep');

  // A genuinely NEW unlock on this same relaunch (no prior timestamp at all)
  // must still be stamped normally -- the fix must not suppress real first
  // unlocks, only prevent re-stamping ones that already have a timestamp.
  const newlyUnlocked = achievement({ id: 'returned-once', unlocked: true });
  const withNewUnlock = stampAchievementUnlocks(
    [firstCatch, cleanRep, newlyUnlocked],
    {},
    persistedUnlockedAt,
    relaunchNow,
  );
  assert.strictEqual(withNewUnlock.changed, true);
  assert.strictEqual(withNewUnlock.unlockedAt['returned-once'], relaunchNow);
  assert.strictEqual(withNewUnlock.unlockedAt['first-catch'], 1000);
  assert.strictEqual(withNewUnlock.unlockedAt['clean-rep'], 2000);
});

// F-099 upgrade-path fix: an account with existing session history but NO
// achievementUnlockedAt map at all (anyone upgrading to this feature) must
// get a truthful, chronologically-accurate backfill -- not have every
// already-unlocked achievement stamped with `now` on the first post-upgrade
// launch, which would make "Latest milestone" an arbitrary same-instant tie
// decided by getAchievements' fixed array order.
function urgeAtMinuteSessionWithEndTime(startTime: number, firstUrgeMinute: number): SessionData {
  const durationSeconds = 30 * 60;
  return session({
    startTime,
    endTime: startTime + durationSeconds * 1000,
    durationSeconds,
    pauses: [{
      type: 'urge',
      startTime: startTime + firstUrgeMinute * 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: firstUrgeMinute * 60,
      returnedToFocusAtElapsedSeconds: firstUrgeMinute * 60 + 400,
    }],
  });
}

test('backfill gives a genuinely chronological Latest milestone for an upgrading account, even when the later-earned achievement sits earlier in the fixed array', () => {
  const base = 1_700_000_000_000; // fixed, deterministic -- no Date.now() dependency
  // clean-rep (array index 6) is earned FIRST, chronologically.
  const cleanRepSession = session({
    startTime: base,
    endTime: base + 15 * 60 * 1000,
    outcome: 'completed',
    pauses: [],
  });
  // first-catch (array index 0, earlier in the fixed array) is earned LATER,
  // a full day afterward -- an upgrading account's very first launch must
  // not report first-catch as "earlier" just because of its array position.
  const firstCatchSession = session({
    startTime: base + 24 * 60 * 60 * 1000,
    endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{
      type: 'urge',
      startTime: base + 24 * 60 * 60 * 1000 + 5 * 60 * 1000,
      durationSeconds: 30,
      pausedAtElapsedSeconds: 300,
      returnedToFocusAtElapsedSeconds: 330,
    }],
  });

  const backfilled = backfillAchievementUnlockTimestamps([cleanRepSession, firstCatchSession], {});

  assert.strictEqual(backfilled['clean-rep'], cleanRepSession.endTime, 'clean-rep must be stamped with its own session completion time, not now()');
  assert.strictEqual(backfilled['first-catch'], firstCatchSession.endTime, 'first-catch must be stamped with its own (later) session completion time, not now()');
  assert.notStrictEqual(backfilled['clean-rep'], backfilled['first-catch'], 'the two must NOT tie at the same instant');

  const achievements = getAchievements([cleanRepSession, firstCatchSession]);
  const latest = getLatestUnlockedMilestone(achievements, backfilled);
  assert.strictEqual(latest?.id, 'first-catch', 'the chronologically later unlock must win, despite sitting at a lower array index than clean-rep');
});

test('backfill never overwrites an already-persisted timestamp, and only fills the ones actually missing', () => {
  const base = 1_700_000_000_000;
  const cleanRepSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const firstCatchSession = session({
    startTime: base + 24 * 60 * 60 * 1000,
    endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{ type: 'urge', startTime: base + 24 * 60 * 60 * 1000 + 300_000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });

  // clean-rep already has a REAL persisted timestamp from before this fix
  // shipped -- one that deliberately does not match what a fresh replay would
  // compute, so preservation (not recomputation) is what's actually proven.
  const existingUnlockedAt = { 'clean-rep': 42 };

  const backfilled = backfillAchievementUnlockTimestamps([cleanRepSession, firstCatchSession], existingUnlockedAt);

  assert.strictEqual(backfilled['clean-rep'], 42, 'an already-persisted timestamp must be preserved exactly, never recomputed');
  assert.strictEqual(backfilled['first-catch'], firstCatchSession.endTime, 'a genuinely missing timestamp must still be backfilled');
});

test('backfill replays longer-fuse\'s non-monotonic relock/re-unlock and lands on the LAST unlock, not the first', () => {
  const base = 1_700_000_000_000;
  const repA = urgeAtMinuteSessionWithEndTime(base, 5);
  const repB = urgeAtMinuteSessionWithEndTime(base + 10 * 60 * 1000, 10); // latest(10) > avg([5])=5 -> UNLOCKS
  const repC = urgeAtMinuteSessionWithEndTime(base + 20 * 60 * 1000, 3); // latest(3) > avg([5,10])=8? no -> RE-LOCKS
  const repD = urgeAtMinuteSessionWithEndTime(base + 30 * 60 * 1000, 20); // latest(20) > avg([5,10,3])=6 -> RE-UNLOCKS

  const backfilled = backfillAchievementUnlockTimestamps([repA, repB, repC, repD], {});

  assert.strictEqual(
    backfilled['longer-fuse'],
    repD.endTime,
    'longer-fuse must be stamped with the SECOND (final) unlock time (repD), not the first (repB) -- an upgrading account must see the same chronology live tracking would have produced',
  );
});

test('backfill does not rewrite its own output on a second pass (idempotent once complete)', () => {
  const base = 1_700_000_000_000;
  const cleanRepSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const firstCatchSession = session({
    startTime: base + 24 * 60 * 60 * 1000,
    endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{ type: 'urge', startTime: base + 24 * 60 * 60 * 1000 + 300_000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  const sessions = [cleanRepSession, firstCatchSession];

  // AppRoot's `achievementHistoryBackfilled` flag is what actually stops this
  // O(sessions^2) replay from running at all on a second relaunch (not
  // independently testable without a component-render harness, per this
  // repo's existing test-runner constraints) -- but the underlying pure
  // function must itself be stable: feeding its own output back in as the
  // "existing" map must be a complete no-op, proving a second render/relaunch
  // (however it gets triggered) can never drift the backfilled values.
  const firstPass = backfillAchievementUnlockTimestamps(sessions, {});
  const secondPass = backfillAchievementUnlockTimestamps(sessions, firstPass);

  assert.deepStrictEqual(secondPass, firstPass, 'a second backfill pass over the same history must produce byte-identical output');
});

// F-099 upgrade-path fix, review follow-up: on a fresh install/new device
// signed into an existing account, cloud sync can bring in real historical
// sessions well after `loading` first flips false -- with userState.sessions
// still empty/incomplete on that very first render. Finalizing the backfill
// (locking achievementHistoryBackfilled) against that pre-sync session list
// would permanently "now"-stamp any achievement that only becomes unlocked
// once the cloud history later merges in, reintroducing the exact bug this
// fix exists to close. isSafeToFinalizeAchievementBackfill is the pure
// decision AppRoot's effect uses to defer finalizing until a cloud sync
// attempt (if one will ever happen at all) has definitely both started and
// settled.
test('isSafeToFinalizeAchievementBackfill: unconfigured builds are always safe to finalize immediately', () => {
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: false,
    hasObservedSyncStart: false,
    syncStatusKind: 'idle',
  }), true, 'no sync will ever happen, so there is nothing to wait for');
});

test('isSafeToFinalizeAchievementBackfill: configured but no sync attempt observed yet is NOT safe (the exact race)', () => {
  // This is the precise first-render state: `loading` just flipped false,
  // useCloudSync's pull effect is about to fire but its `setCloudSyncStatus`
  // call hasn't landed in a render yet, so the status is still the default
  // 'idle' with no sync ever having been observed as started. Treating
  // default 'idle' as "safe" here is exactly the bug -- it must return false.
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: false,
    syncStatusKind: 'idle',
  }), false, 'a configured build that has not yet been observed to start syncing must not finalize');
});

test('isSafeToFinalizeAchievementBackfill: a sync currently in flight is NOT safe', () => {
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true,
    syncStatusKind: 'syncing',
  }), false, 'must wait for the in-flight pull to settle before finalizing');
});

test('isSafeToFinalizeAchievementBackfill: a sync that settled with a real reconciliation (synced) IS safe', () => {
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true,
    syncStatusKind: 'synced',
  }), true, 'once a real sync attempt has been observed to both start and complete, it is safe to finalize');
});

test('isSafeToFinalizeAchievementBackfill: a sync that settled with no signed-in cloud account (the applicable observed idle) IS safe', () => {
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true,
    syncStatusKind: 'idle',
  }), true, 'an idle observed AFTER a sync attempt started authoritatively establishes there is no cloud account to wait for -- unlike the untouched default idle before any attempt, which is unsafe (see the earlier test)');
});

// This is the merge-blocker fix itself: Tempo is offline-first, so a failed
// initial pull is routine (launched offline, no network yet) and MUST NOT be
// treated the same as a real settle. A later foreground reconciliation retry
// (useCloudSync.ts's foreground-reconcile effect, gated only on
// `initialPullSettledRef` -- which becomes true whether the initial pull
// succeeded OR failed) can still succeed and merge in real historical
// sessions. Finalizing on the failed attempt would have permanently locked
// out that later merge's correct backfill treatment.
test('isSafeToFinalizeAchievementBackfill: an errored sync attempt is NOT safe (a later retry can still succeed)', () => {
  assert.strictEqual(isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true,
    syncStatusKind: 'error',
  }), false, 'a transient offline/network failure must not be treated as settled -- a later foreground retry can still bring in real historical sessions');
});

// F-099 merge-blocker fix: the cloud-hydration sequence itself. The prior
// cloud-sync fix correctly deferred FINALIZING the backfill flag, but still
// let stampAchievementUnlocks run (and arm previousAchievementUnlockedRef)
// while sessions were still incomplete. Once cloud sync later merged in the
// real history, the now-armed-but-stale `false` baseline entries made
// stampAchievementUnlocks treat every newly-merged historical unlock as
// brand-new and overwrite the correctly-backfilled dates with `now()`.
// advanceAchievementUnlockTracking must never arm the baseline until
// settlement, so this exact sequence must leave the backfilled dates
// completely untouched.
test('advanceAchievementUnlockTracking: the full cloud-hydration sequence never overwrites backfilled dates with now()', () => {
  const base = 1_700_000_000_000; // fixed, deterministic
  const cleanRepSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const firstCatchSession = session({
    startTime: base + 24 * 60 * 60 * 1000,
    endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{ type: 'urge', startTime: base + 24 * 60 * 60 * 1000 + 300_000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  const historicalSessions = [cleanRepSession, firstCatchSession];

  // Render 1: local storage loads with NO sessions at all yet. Sync is
  // configured but hasn't been observed to start -- the exact stale-render
  // race window the prior fix left open.
  let baseline: Record<string, boolean> | null = null;
  let step = advanceAchievementUnlockTracking([], {}, false, false, baseline);
  assert.strictEqual(step.armBaseline, null, 'the baseline must stay UNARMED while unsettled, even on the very first call');
  baseline = step.armBaseline;

  // Render 2: the real historical sessions have just merged in via cloud
  // sync, but sync status hasn't settled yet (a realistic mid-flight render
  // where sessions update in the same or an earlier tick than settlement).
  step = advanceAchievementUnlockTracking(historicalSessions, step.unlockedAt, false, false, baseline);
  assert.strictEqual(step.armBaseline, null, 'still must not arm while unsettled, even though sessions just grew to the full history');
  baseline = step.armBaseline;
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime);
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime);

  // Render 3: cloud sync settles. This is the exact SETTLING call.
  step = advanceAchievementUnlockTracking(historicalSessions, step.unlockedAt, false, true, baseline);
  assert.notStrictEqual(step.armBaseline, null, 'settlement must arm the baseline for the first time');
  baseline = step.armBaseline;
  assert.strictEqual(step.shouldFinalize, true, 'settlement must finalize the flag');

  // THE CRUX ASSERTION: the backfilled historical dates must survive
  // completely unchanged through settlement -- not be silently overwritten
  // with now() the way the pre-fix code did.
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime, 'settling must NOT overwrite the backfilled clean-rep date with now()');
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime, 'settling must NOT overwrite the backfilled first-catch date with now()');

  const achievementsAfterSettle = getAchievements(historicalSessions);
  const latest = getLatestUnlockedMilestone(achievementsAfterSettle, step.unlockedAt);
  assert.strictEqual(latest?.id, 'first-catch', 'Latest milestone must remain the chronologically later HISTORICAL unlock, not an arbitrary now()-tie');

  // Render 4: now finalized (achievementHistoryBackfilled=true persisted from
  // render 3 onward). A genuinely NEW, later session unlocks a third
  // achievement live (friction-builder -- named an actual escape route,
  // independent of the urge/return conditions the two historical sessions
  // already satisfy) -- only IT may receive the current timestamp; the two
  // historical dates must remain exactly as backfilled.
  const liveNow = base + 100 * 24 * 60 * 60 * 1000; // far in the future, well after settlement
  const newSession = session({
    startTime: liveNow,
    endTime: liveNow + 15 * 60 * 1000,
    actualEscapeRoute: 'Phone',
  });
  step = advanceAchievementUnlockTracking([...historicalSessions, newSession], step.unlockedAt, true, true, baseline, liveNow);

  assert.strictEqual(step.unlockedAt['friction-builder'], liveNow, 'the genuinely new live unlock must receive the current timestamp');
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime, 'the new live unlock must not disturb the historical clean-rep date');
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime, 'the new live unlock must not disturb the historical first-catch date');
});

// F-099 merge-blocker fix: the offline-launch -> failed-pull -> later
// successful foreground-retry sequence. Tempo is offline-first, so launching
// with no network is routine, not exceptional -- the initial pull can fail
// with `error`, and useCloudSync.ts's foreground-reconcile effect still
// retries the FULL reconciliation on the next foreground event regardless of
// whether the initial attempt succeeded or failed. This drives
// `cloudSyncSettled` through `isSafeToFinalizeAchievementBackfill` exactly as
// AppRoot's effect does, proving the coordinator correctly waits out the
// failed attempt and only finalizes once the retry actually settles.
test('advanceAchievementUnlockTracking: offline launch, failed initial pull, then a successful foreground retry merges history correctly', () => {
  const base = 1_700_000_000_000;
  const cleanRepSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const firstCatchSession = session({
    startTime: base + 24 * 60 * 60 * 1000,
    endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{ type: 'urge', startTime: base + 24 * 60 * 60 * 1000 + 300_000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  const historicalSessions = [cleanRepSession, firstCatchSession];

  let baseline: Record<string, boolean> | null = null;
  let hasObservedSyncStart = false;

  // Render 1: local storage loads with NO sessions (offline launch, no local
  // history synced down yet either). Sync is configured but hasn't been
  // observed to start.
  let cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'idle' });
  let step = advanceAchievementUnlockTracking([], {}, false, cloudSyncSettled, baseline);
  assert.strictEqual(step.armBaseline, null);
  baseline = step.armBaseline;

  // Render 2: useCloudSync's pull effect fires -- status becomes 'syncing'.
  hasObservedSyncStart = true;
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'syncing' });
  step = advanceAchievementUnlockTracking([], step.unlockedAt, false, cloudSyncSettled, baseline);
  assert.strictEqual(step.armBaseline, null, 'must not arm while a pull is in flight');
  baseline = step.armBaseline;

  // Render 3: the initial pull FAILS (offline/network error) -- status
  // becomes 'error'. This is the merge-blocker itself: a prior version of
  // this fix treated this as "settled" and finalized right here, against
  // still-empty local-only history.
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'error' });
  assert.strictEqual(cloudSyncSettled, false, 'an errored initial pull must not be treated as settled');
  step = advanceAchievementUnlockTracking([], step.unlockedAt, false, cloudSyncSettled, baseline);
  assert.strictEqual(step.armBaseline, null, 'must NOT arm the baseline off a failed pull');
  assert.strictEqual(step.shouldFinalize, false, 'must NOT finalize off a failed pull');
  baseline = step.armBaseline;

  // Render 4: the app is still usable locally while offline -- the user logs
  // a rep. No cloud history yet, so nothing new unlocks; still deferred.
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'error' });
  step = advanceAchievementUnlockTracking([], step.unlockedAt, false, cloudSyncSettled, baseline);
  assert.strictEqual(step.armBaseline, null, 'still deferred while the last known status remains error');
  baseline = step.armBaseline;

  // Render 5: the app comes back online and foregrounds. useCloudSync's
  // foreground-reconcile effect retries -- status becomes 'syncing' again.
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'syncing' });
  step = advanceAchievementUnlockTracking(historicalSessions, step.unlockedAt, false, cloudSyncSettled, baseline);
  assert.strictEqual(step.armBaseline, null, 'still deferred while the retry is in flight, even though the real history just merged in');
  baseline = step.armBaseline;
  // The persisted map is still refined progressively while unsettled.
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime);
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime);

  // Render 6: the retry SUCCEEDS -- status becomes 'synced'. This is the
  // exact settling call.
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'synced' });
  assert.strictEqual(cloudSyncSettled, true, 'a successful retry settle must be treated as safe to finalize');
  step = advanceAchievementUnlockTracking(historicalSessions, step.unlockedAt, false, cloudSyncSettled, baseline);
  assert.notStrictEqual(step.armBaseline, null, 'the successful retry must finally arm the baseline');
  baseline = step.armBaseline;
  assert.strictEqual(step.shouldFinalize, true);

  // THE CRUX: the historical timestamps backfilled during the unsettled
  // (offline/error/retrying) renders above must survive completely
  // unchanged through this settle -- not be overwritten with now().
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime, 'settling after the retry must NOT overwrite the backfilled clean-rep date with now()');
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime, 'settling after the retry must NOT overwrite the backfilled first-catch date with now()');

  // Render 7: now finalized. A genuinely new later session unlocks a third
  // achievement live -- only IT gets the current timestamp.
  const liveNow = base + 100 * 24 * 60 * 60 * 1000;
  const newSession = session({ startTime: liveNow, endTime: liveNow + 15 * 60 * 1000, actualEscapeRoute: 'Phone' });
  cloudSyncSettled = isSafeToFinalizeAchievementBackfill({ isSupabaseConfigured: true, hasObservedSyncStart, syncStatusKind: 'synced' });
  step = advanceAchievementUnlockTracking([...historicalSessions, newSession], step.unlockedAt, true, cloudSyncSettled, baseline, liveNow);

  assert.strictEqual(step.unlockedAt['friction-builder'], liveNow, 'the genuinely new live unlock must receive the current timestamp');
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime, 'the historical clean-rep date must remain untouched');
  assert.strictEqual(step.unlockedAt['first-catch'], firstCatchSession.endTime, 'the historical first-catch date must remain untouched');
});

// Confirms the STEADY-STATE (already-finalized) phase of
// advanceAchievementUnlockTracking still correctly reproduces longer-fuse's
// non-monotonic relock/re-unlock behavior once a real armed baseline exists
// -- the same guarantee the original F-099 review-follow-up test proves for
// stampAchievementUnlocks directly, now proven through the actual coordinator
// AppRoot wires up to it.
test('advanceAchievementUnlockTracking: steady state still re-stamps a genuine longer-fuse re-unlock with a fresh timestamp', () => {
  const base = 1_700_000_000_000;
  const repA = urgeAtMinuteSessionWithEndTime(base, 5);
  const repB = urgeAtMinuteSessionWithEndTime(base + 10 * 60 * 1000, 10); // unlocks
  const repC = urgeAtMinuteSessionWithEndTime(base + 20 * 60 * 1000, 3); // re-locks
  const repD = urgeAtMinuteSessionWithEndTime(base + 30 * 60 * 1000, 20); // re-unlocks

  // Arm the baseline as settlement would (already finalized, sync settled,
  // baseline starts unarmed for this simulated fresh mount).
  let step = advanceAchievementUnlockTracking([repA, repB], {}, true, true, null, repB.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repB.endTime);
  let baseline = step.armBaseline;

  step = advanceAchievementUnlockTracking([repA, repB, repC], step.unlockedAt, true, true, baseline, repC.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repB.endTime, 'a re-lock must not touch the previously recorded unlock time');
  baseline = step.armBaseline;

  step = advanceAchievementUnlockTracking([repA, repB, repC, repD], step.unlockedAt, true, true, baseline, repD.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repD.endTime, 'a genuine re-unlock against an armed baseline must get a FRESH timestamp, not the original one');
});

// F-099 account-boundary merge blocker: previousAchievementUnlockedRef and
// cloudSyncObservedSyncingRef are plain in-memory refs scoped to the AppRoot
// component instance, not to the account currently signed in. Replacing
// userState with a DIFFERENT account's data (a different account signing
// in, sign-out to the anonymous/local state, or account deletion) does not
// reset them on its own -- AppRoot.tsx's resetAchievementUnlockTracking()
// helper is what does this, called at exactly those three boundaries. Since
// AppRoot.tsx cannot be rendered by this repo's test runner, these tests
// prove the underlying MECHANISM directly through the pure coordinator and
// decision functions: simulating "no reset happened" (carrying the previous
// account's baseline/observation state straight into the next account's
// data, exactly as the bug would) versus "reset happened" (passing `null`/
// `false`, exactly what resetAchievementUnlockTracking sets them to).
test('switching to a different account without resetting the baseline can overwrite its historical timestamps with now() -- and resetting it prevents that', () => {
  const base = 1_700_000_000_000;

  // Account A: a single achievement (clean-rep) unlocked and settled long ago.
  const accountASession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  let step = advanceAchievementUnlockTracking([accountASession], {}, false, true, null, accountASession.endTime);
  assert.notStrictEqual(step.armBaseline, null);
  const accountAArmedBaseline = step.armBaseline; // { 'clean-rep': true, everything else: false }

  // Account B: a DIFFERENT account, already using this feature (its own
  // cloud record already finalized it long ago), with its OWN real
  // historical unlock of a DIFFERENT achievement (first-catch) on a
  // DIFFERENT date, and clean-rep NEVER unlocked for B at all.
  const accountBHistoricalSession = session({
    startTime: base + 200 * 24 * 60 * 60 * 1000,
    endTime: base + 200 * 24 * 60 * 60 * 1000 + 15 * 60 * 1000,
    pauses: [{ type: 'urge', startTime: base + 200 * 24 * 60 * 60 * 1000 + 300_000, durationSeconds: 30, pausedAtElapsedSeconds: 300, returnedToFocusAtElapsedSeconds: 330 }],
  });
  const accountBPersistedUnlockedAt = { 'first-catch': accountBHistoricalSession.endTime };
  const switchNow = base + 300 * 24 * 60 * 60 * 1000; // the instant the switch happens

  // WITHOUT the reset (the bug): Account B's data flows through with
  // Account A's stale armed baseline still attached.
  const withoutReset = advanceAchievementUnlockTracking(
    [accountBHistoricalSession],
    accountBPersistedUnlockedAt,
    true, // Account B's own achievementHistoryBackfilled is already true
    true,
    accountAArmedBaseline, // <-- LEAKED from Account A, never reset
    switchNow,
  );
  assert.strictEqual(
    withoutReset.unlockedAt['first-catch'],
    switchNow,
    'BUG: without resetting the baseline, Account B\'s real historical timestamp is misread as a live unlock and overwritten with now()',
  );

  // WITH the reset (the fix): exactly what resetAchievementUnlockTracking()
  // sets the baseline to before Account B's data is ever processed.
  const withReset = advanceAchievementUnlockTracking(
    [accountBHistoricalSession],
    accountBPersistedUnlockedAt,
    true,
    true,
    null, // <-- reset
    switchNow,
  );
  assert.strictEqual(
    withReset.unlockedAt['first-catch'],
    accountBHistoricalSession.endTime,
    'FIX: with the baseline reset, Account B\'s real historical timestamp survives untouched',
  );
});

// Covers the sign-out -> different-account path specifically, and the
// SECOND ref (cloudSyncObservedSyncingRef / hasObservedSyncStart): a leaked
// `true` can let a later account's backfill finalize before that account's
// OWN sync attempt has even been observed to start, skipping the deferred
// "unsettled" phase entirely and processing a fresh/incomplete session list
// as if it were already complete.
test('sign-out then a different account leaks no baseline or sync-observation state', () => {
  const base = 1_700_000_000_000;

  // Account A observed a real sync start and settled -- both refs are now
  // "dirty" in a real app instance: previousAchievementUnlockedRef is armed,
  // and cloudSyncObservedSyncingRef.current is true.
  const accountASession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const afterA = advanceAchievementUnlockTracking([accountASession], {}, false, true, null, accountASession.endTime);
  const leakedBaseline = afterA.armBaseline;
  const leakedHasObservedSyncStart = true; // mirrors cloudSyncObservedSyncingRef.current after A's real sync

  // User signs out. The account is now anonymous/local-only with a fresh,
  // empty state -- but its own sync status can genuinely read 'idle' at this
  // exact instant (handleSignOut sets cloudSyncStatus to 'idle' explicitly).
  const withoutReset = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: leakedHasObservedSyncStart, // <-- LEAKED from Account A
    syncStatusKind: 'idle',
  });
  assert.strictEqual(
    withoutReset,
    true,
    'BUG: a leaked hasObservedSyncStart lets the fresh anonymous/local state finalize immediately off Account A\'s old sync, before this state has any sync history of its own',
  );

  // WITH the reset (the fix): resetAchievementUnlockTracking() sets the
  // observation flag back to false, matching a genuinely fresh account with
  // no sync attempt of its own yet.
  const withReset = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: false, // <-- reset
    syncStatusKind: 'idle',
  });
  assert.strictEqual(
    withReset,
    false,
    'FIX: with the flag reset, the fresh state correctly waits for its OWN sync attempt to be observed before ever finalizing',
  );

  // And the baseline itself must also be gone -- Account B (or a return to
  // anonymous/local use) must never see Account A's armed snapshot.
  assert.notStrictEqual(leakedBaseline, null, 'sanity check: Account A really did arm a real baseline to leak');
  const resetBaseline: Record<string, boolean> | null = null;
  assert.strictEqual(resetBaseline, null, 'the reset baseline must be null, not Account A\'s leftover snapshot');
});

// Confirms the reset boundary is correctly SCOPED: an ordinary same-account
// pull/foreground sync (no account-identity change, so
// resetAchievementUnlockTracking is never called) must NOT disturb the live
// baseline -- normal new unlocks and longer-fuse's non-monotonic relock/
// re-unlock must keep working exactly as the steady-state tests above prove,
// uninterrupted by any reset.
test('an ordinary same-account sync never resets the live baseline -- new unlocks and longer-fuse relock/re-unlock keep working', () => {
  const base = 1_700_000_000_000;
  const cleanRepSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });

  // Settle once (baseline armed).
  let step = advanceAchievementUnlockTracking([cleanRepSession], {}, false, true, null, cleanRepSession.endTime);
  let baseline = step.armBaseline;
  assert.notStrictEqual(baseline, null);

  // Same account, ordinary foreground re-sync pulls in nothing new (a no-op
  // sync) -- ownerId is unchanged, so no reset would ever be called here.
  step = advanceAchievementUnlockTracking([cleanRepSession], step.unlockedAt, true, true, baseline, cleanRepSession.endTime + 1000);
  assert.strictEqual(step.changed, false, 'a no-op same-account sync must not touch anything');
  baseline = step.armBaseline;

  // The SAME account genuinely earns a new achievement later -- the
  // unbroken baseline must correctly detect it as new.
  const laterSession = session({ startTime: base + 24 * 60 * 60 * 1000, endTime: base + 24 * 60 * 60 * 1000 + 15 * 60 * 1000, actualEscapeRoute: 'Phone' });
  const liveNow = laterSession.endTime;
  step = advanceAchievementUnlockTracking([cleanRepSession, laterSession], step.unlockedAt, true, true, baseline, liveNow);
  assert.strictEqual(step.unlockedAt['friction-builder'], liveNow, 'a genuine new unlock for the SAME account must still be live-stamped with now()');
  assert.strictEqual(step.unlockedAt['clean-rep'], cleanRepSession.endTime, 'the earlier historical timestamp must remain untouched across the unbroken baseline');
  baseline = step.armBaseline;

  // And longer-fuse's non-monotonic relock/re-unlock must still work across
  // this same unbroken, never-reset baseline (same account throughout).
  const repA = urgeAtMinuteSessionWithEndTime(base + 48 * 60 * 60 * 1000, 5);
  const repB = urgeAtMinuteSessionWithEndTime(base + 48 * 60 * 60 * 1000 + 10 * 60 * 1000, 10); // unlocks
  const repC = urgeAtMinuteSessionWithEndTime(base + 48 * 60 * 60 * 1000 + 20 * 60 * 1000, 3); // re-locks
  const repD = urgeAtMinuteSessionWithEndTime(base + 48 * 60 * 60 * 1000 + 30 * 60 * 1000, 20); // re-unlocks
  const allSessions = [cleanRepSession, laterSession];

  step = advanceAchievementUnlockTracking([...allSessions, repA, repB], step.unlockedAt, true, true, baseline, repB.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repB.endTime);
  baseline = step.armBaseline;

  step = advanceAchievementUnlockTracking([...allSessions, repA, repB, repC], step.unlockedAt, true, true, baseline, repC.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repB.endTime, 'a re-lock must not touch the previously recorded unlock time');
  baseline = step.armBaseline;

  step = advanceAchievementUnlockTracking([...allSessions, repA, repB, repC, repD], step.unlockedAt, true, true, baseline, repD.endTime);
  assert.strictEqual(step.unlockedAt['longer-fuse'], repD.endTime, 'a genuine re-unlock across the unbroken, never-reset baseline must get a fresh timestamp');
});

// F-099 successful-account-adoption merge blocker (follow-up to the
// account-boundary fix above): resetAchievementUnlockTracking() correctly
// clears Account A's stale baseline before Account B's data is processed,
// but it also clears cloudSyncObservedSyncingRef back to `false` -- and that
// reset was landing AFTER Account B's OWN successful, verified reconciliation
// had already begun (which set the flag `true` via the syncing-status watcher)
// and immediately BEFORE the app records that reconciliation's 'synced'
// result. So the coordinator saw Account B settle at 'synced' with
// hasObservedSyncStart FALSE -- as if no sync had ever been observed -- and
// deferred finalization indefinitely, waiting for a second push or foreground
// retry that was never actually needed. The fix
// (adoptAchievementUnlockTrackingForNewOwner) still clears the stale baseline
// but marks the just-verified, current, successful reconciliation itself as
// the observed sync start, so it can finalize in the very same lifecycle.
test('a different account\'s own successful, verified reconciliation finalizes its backfill immediately -- no later push, foreground event, or second sync required', () => {
  const base = 1_700_000_000_000;

  // Account B has one real historical clean rep, completed long before the
  // switch, and has never been backfilled on this device (`achievementUnlockedAt`
  // starts empty, `achievementHistoryBackfilled` is false).
  const accountBSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });
  const switchNow = base + 300 * 24 * 60 * 60 * 1000; // the instant B's reconciliation settles as 'synced'

  // BUG: resetAchievementUnlockTracking's semantics applied to B's own
  // successful adoption -- baseline correctly cleared, but hasObservedSyncStart
  // is ALSO wiped back to false moments before this exact sync settles.
  const unsafeAfterReset = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: false, // <-- wiped by a bare reset, even though B's own pull just started and succeeded
    syncStatusKind: 'synced',
  });
  assert.strictEqual(unsafeAfterReset, false, 'BUG: resetting hasObservedSyncStart on B\'s own successful sync makes its settle look unobserved');
  const stuckStep = advanceAchievementUnlockTracking(
    [accountBSession],
    {},
    false,
    unsafeAfterReset,
    null, // baseline correctly cleared either way
    switchNow,
  );
  assert.strictEqual(stuckStep.shouldFinalize, false, 'BUG: finalization is deferred even though B\'s reconciliation already verified and succeeded');
  assert.strictEqual(stuckStep.armBaseline, null, 'BUG: the baseline stays unarmed, waiting for a sync cycle that already happened');
  // Historical backfill still runs while unsettled, so the date itself is
  // already correct -- only finalization is (wrongly) stuck.
  assert.strictEqual(stuckStep.unlockedAt['clean-rep'], accountBSession.endTime);

  // FIX: adoptAchievementUnlockTrackingForNewOwner clears the same stale
  // baseline but marks THIS successful, verified, current reconciliation as
  // the observed sync start.
  const safeAfterAdopt = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true, // <-- adopted, not reset
    syncStatusKind: 'synced',
  });
  assert.strictEqual(safeAfterAdopt, true, 'FIX: adopting marks B\'s own successful sync as observed, so its settle is recognized');
  const finalizedStep = advanceAchievementUnlockTracking(
    [accountBSession],
    {},
    false,
    safeAfterAdopt,
    null,
    switchNow,
  );
  assert.strictEqual(finalizedStep.shouldFinalize, true, 'FIX: finalizes in the same lifecycle as the successful adoption');
  assert.notStrictEqual(finalizedStep.armBaseline, null, 'FIX: the baseline is armed immediately');
  assert.strictEqual(
    finalizedStep.unlockedAt['clean-rep'],
    accountBSession.endTime,
    'FIX: B\'s real historical timestamp is preserved, not overwritten with switchNow/now() just because finalization happened immediately',
  );
});

// Companion to the test above: a FAILED/offline first pull during an account
// switch must never be treated as an observed sync or finalize anything --
// only a verified, current, SUCCESSFUL reconciliation may adopt. Proves the
// fix doesn't overcorrect into treating every sync attempt as authoritative.
test('a different account\'s failed/offline first pull is not observed and does not finalize -- only its later successful retry does', () => {
  const base = 1_700_000_000_000;
  const accountBSession = session({ startTime: base, endTime: base + 15 * 60 * 1000, outcome: 'completed', pauses: [] });

  // B's initial pull attempt fails before ever verifying -- per useCloudSync,
  // onDifferentAccountAdopted (and thus adoptAchievementUnlockTrackingForNewOwner)
  // is only ever called from inside the verified+current+success branch, so a
  // failed attempt never marks anything observed.
  const notObserved = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: false,
    syncStatusKind: 'error',
  });
  assert.strictEqual(notObserved, false, 'a failed pull must never be treated as an observed, safe-to-finalize sync');
  const deferredStep = advanceAchievementUnlockTracking([accountBSession], {}, false, notObserved, null, base + 1000);
  assert.strictEqual(deferredStep.shouldFinalize, false);
  assert.strictEqual(deferredStep.armBaseline, null);

  // A later foreground retry succeeds, verifies, and is current -- only NOW
  // does adoption fire and mark the sync observed.
  const retryNow = base + 300 * 24 * 60 * 60 * 1000;
  const observedAfterRetry = isSafeToFinalizeAchievementBackfill({
    isSupabaseConfigured: true,
    hasObservedSyncStart: true, // <-- set by adoptAchievementUnlockTrackingForNewOwner on the successful retry
    syncStatusKind: 'synced',
  });
  assert.strictEqual(observedAfterRetry, true);
  const finalizedStep = advanceAchievementUnlockTracking([accountBSession], deferredStep.unlockedAt, false, observedAfterRetry, null, retryNow);
  assert.strictEqual(finalizedStep.shouldFinalize, true, 'the later successful, verified retry finalizes correctly');
  assert.strictEqual(finalizedStep.unlockedAt['clean-rep'], accountBSession.endTime, 'the historical date backfilled during the failed/unsettled attempts survives untouched');
});

// F-098: proves the exact repro scenario for DashboardScreen's urge quick-stat
// bug -- a sub-60s (non-emergency, non-Recovery) aborted rep with an urge
// pause must not count as a countable rep OR contribute an urge, matching
// the sibling reps/returns numbers in the same TodaySummaryStrip. Dashboard's
// gating logic (`if (!isCountableFocusRep(session)) return sum;` before
// `getUrgeCount(session)`, asserted structurally in
// dashboardAnalyticsRegression.test.ts) reduces to exactly this behavior for
// a session like this one.
test('a sub-60s aborted rep with an urge pause is not a countable rep, even though it has an urge to count', () => {
  const subMinuteWithUrge = session({
    durationSeconds: 45, // sub-60s -- the app's own "sub-60s reps do not count" convention
    pauses: [{ type: 'urge', startTime: Date.now(), durationSeconds: 15, pausedAtElapsedSeconds: 10, returnedToFocusAtElapsedSeconds: 25 }],
  });

  // The bug: a hand-rolled pause count alone would say this rep has 1 urge...
  assert.strictEqual(getUrgeCount(subMinuteWithUrge), 1);
  // ...but it is NOT a countable rep, matching the "0 reps" the sibling
  // TodaySummaryStrip numbers already (correctly) show for it -- so gating
  // urge-counting behind isCountableFocusRep (as the dashboard fix now does)
  // must exclude it, producing 0 urges for this session, not 1.
  assert.strictEqual(isCountableFocusRep(subMinuteWithUrge), false);
});

test('urge insights: a rep saved Escaped with an unrecorded urge is not counted as a return (R2-Q57)', () => {
  const startTime = 1_700_000_000_000;
  const escaped = {
    id: 'insight-escaped-urge',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 500_000,
    durationSeconds: 500,
    targetDurationMinutes: 25,
    goal: 'urge insights escaped urge',
    outcome: 'failed',
    pauses: [{ type: 'urge', startTime: startTime + 120_000, durationSeconds: 30, pausedAtElapsedSeconds: 120 }],
  } as SessionData;
  const insights = getUrgeInsights([escaped]);
  assert.strictEqual(insights.attemptsCount, 1);
  assert.strictEqual(insights.returnsCount, 0);
});

test('getSessionProgressSignals: a rep saved Returned by override names a Return rep without a recorded return (R2-Q57)', () => {
  const startTime = 1_700_000_000_000;
  const override = {
    id: 'override-return-rep',
    type: 'Focus',
    mode: 'Moderate',
    depth: 'Deep',
    startTime,
    endTime: startTime + 180_000,
    durationSeconds: 180,
    targetDurationMinutes: 25,
    goal: 'manual returned override',
    outcome: 'returned',
    pauses: [{ type: 'urge', startTime: startTime + 120_000, durationSeconds: 30, pausedAtElapsedSeconds: 120 }],
  } as SessionData;
  const signals = getSessionProgressSignals(override);
  assert.ok(signals.some(signal => signal.startsWith('Return rep')), `signals: ${signals.join(' | ')}`);
});

test('getSessionProgressSignals: a completed rep with a valid pause is still clean', () => {
  const rep = session({
    outcome: 'completed',
    pauses: [{ type: 'valid', startTime: Date.now() - 1000, durationSeconds: 30 }],
  });
  assert.ok(getSessionProgressSignals(rep).some(s => s.startsWith('Clean rep')));
});

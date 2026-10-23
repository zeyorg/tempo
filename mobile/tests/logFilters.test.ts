import {
  canStepPinnedDay,
  formatDurationFilterLabel,
  filterLogSessions,
  getEffortStop,
  getHiddenShortRunCount,
  getLoggableSessions,
  getDurationBounds,
  getSessionKind,
  groupLogSessionsByDay,
  isHiddenShortRun,
  LOG_DAY_WINDOW,
  matchesEffortFilter,
  matchesLogFilter,
  matchesDurationFilter,
  matchesOutcomeFilter,
  matchesTagFilter,
  stepDayViewNewer,
  stepDayViewOlder,
} from '../src/shared/lib/logFilters';
import { SessionData } from '../src/shared/types';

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
    ...overrides,
  };
}

test('getSessionKind classifies reps, urges, and resets', () => {
  assert.strictEqual(getSessionKind(session()), 'rep');
  assert.strictEqual(getSessionKind(session({ isManual: true })), 'rep');
  assert.strictEqual(getSessionKind(session({ depth: 'Shallow', mode: 'Light' })), 'rep');
  assert.strictEqual(getSessionKind(session({ isEmergencyUrge: true })), 'urge');
  assert.strictEqual(getSessionKind(session({ mode: 'Recovery', type: 'Recovery' })), 'reset');
});

test('urge classification wins even if mode is Recovery', () => {
  const urge = session({ isEmergencyUrge: true, mode: 'Recovery' });
  assert.strictEqual(getSessionKind(urge), 'urge');
});

test('reps and resets appear under their type and under All', () => {
  const rep = session({ id: 'rep' });
  const reset = session({ id: 'reset', mode: 'Recovery', type: 'Recovery' });

  assert.strictEqual(matchesLogFilter(rep, 'reps'), true);
  assert.strictEqual(matchesLogFilter(rep, 'all'), true);
  assert.strictEqual(matchesLogFilter(rep, 'urges'), false);
  assert.strictEqual(matchesLogFilter(rep, 'resets'), false);

  assert.strictEqual(matchesLogFilter(reset, 'resets'), true);
  assert.strictEqual(matchesLogFilter(reset, 'all'), true);
  assert.strictEqual(matchesLogFilter(reset, 'reps'), false);
});

test('emergency urges appear under Urges and All but not Reps', () => {
  const urge = session({ id: 'urge', isEmergencyUrge: true, durationSeconds: 30 });
  assert.strictEqual(matchesLogFilter(urge, 'urges'), true);
  assert.strictEqual(matchesLogFilter(urge, 'all'), true);
  assert.strictEqual(matchesLogFilter(urge, 'reps'), false);
  assert.strictEqual(matchesLogFilter(urge, 'resets'), false);
});

test('sub-60s live reps stay hidden; manual and urge short sessions do not', () => {
  assert.strictEqual(isHiddenShortRun(session({ durationSeconds: 59 })), true);
  assert.strictEqual(isHiddenShortRun(session({ durationSeconds: 60 })), false);
  // Manual logs are user-authored history and are never hidden by length.
  assert.strictEqual(isHiddenShortRun(session({ durationSeconds: 10, isManual: true })), false);
  // Urges are surfaced regardless of length.
  assert.strictEqual(isHiddenShortRun(session({ durationSeconds: 10, isEmergencyUrge: true })), false);
});

test('getLoggableSessions drops hidden short runs and sorts newest first', () => {
  const sessions = [
    session({ id: 'old', startTime: 1_000, durationSeconds: 15 * 60 }),
    session({ id: 'short', startTime: 5_000, durationSeconds: 30 }),
    session({ id: 'new', startTime: 9_000, durationSeconds: 15 * 60 }),
  ];

  const loggable = getLoggableSessions(sessions);
  assert.deepStrictEqual(loggable.map(s => s.id), ['new', 'old']);
});

test('getHiddenShortRunCount counts only hidden live reps', () => {
  const sessions = [
    session({ durationSeconds: 30 }),
    session({ durationSeconds: 45 }),
    session({ durationSeconds: 15 * 60 }),
    session({ durationSeconds: 10, isManual: true }),
    session({ durationSeconds: 10, isEmergencyUrge: true }),
  ];

  assert.strictEqual(getHiddenShortRunCount(sessions), 2);
});

test('filterLogSessions composes hiding, filtering, and sort order', () => {
  const sessions = [
    session({ id: 'rep-old', startTime: 1_000, durationSeconds: 15 * 60 }),
    session({ id: 'short-rep', startTime: 2_000, durationSeconds: 30 }),
    session({ id: 'urge', startTime: 3_000, isEmergencyUrge: true, durationSeconds: 30 }),
    session({ id: 'reset', startTime: 4_000, mode: 'Recovery', type: 'Recovery' }),
    session({ id: 'rep-new', startTime: 5_000, durationSeconds: 15 * 60 }),
  ];

  assert.deepStrictEqual(filterLogSessions(sessions, 'all').map(s => s.id), ['rep-new', 'reset', 'urge', 'rep-old']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'reps').map(s => s.id), ['rep-new', 'rep-old']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'urges').map(s => s.id), ['urge']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'resets').map(s => s.id), ['reset']);
});

// ---------------------------------------------------------------------------
// Outcome filter (TEM-31)
// ---------------------------------------------------------------------------

function completedRep(overrides: Partial<SessionData> = {}): SessionData {
  return session({ outcome: 'completed', durationSeconds: 15 * 60, targetDurationMinutes: 15, ...overrides });
}

function failedRep(overrides: Partial<SessionData> = {}): SessionData {
  return session({ outcome: 'failed', durationSeconds: 15 * 60, targetDurationMinutes: 15, ...overrides });
}

function returnedRep(overrides: Partial<SessionData> = {}): SessionData {
  // A meaningful return: urge at 2 min, returned at 3 min, total 15 min → 12 min post-urge ≥ 90s minimum.
  const start = Date.now() - 15 * 60 * 1000;
  return session({
    outcome: 'returned',
    durationSeconds: 15 * 60,
    targetDurationMinutes: 15,
    startTime: start,
    endTime: start + 15 * 60 * 1000,
    pauses: [{
      type: 'urge',
      startTime: start + 2 * 60 * 1000,
      durationSeconds: 60,
      pausedAtElapsedSeconds: 2 * 60,
      returnedToFocusAtElapsedSeconds: 3 * 60,
    }],
    ...overrides,
  });
}

function returnedRepNoReturn(overrides: Partial<SessionData> = {}): SessionData {
  // outcome='returned' but only 30s post-urge — hasMeaningfulReturn fails, but
  // getRepStatus trusts the saved outcome as-is (F-003), same as 'completed'/'failed'.
  const start = Date.now() - 5 * 60 * 1000;
  return session({
    outcome: 'returned',
    durationSeconds: 5 * 60,
    targetDurationMinutes: 15,
    startTime: start,
    endTime: start + 5 * 60 * 1000,
    pauses: [{
      type: 'urge',
      startTime: start + 4 * 60 * 1000 + 30 * 1000,
      durationSeconds: 40,
      pausedAtElapsedSeconds: 4 * 60 + 30,
      returnedToFocusAtElapsedSeconds: 5 * 60 - 10,
    }],
    ...overrides,
  });
}

test('matchesOutcomeFilter: any passes all session kinds', () => {
  assert.strictEqual(matchesOutcomeFilter(completedRep(), 'any'), true);
  assert.strictEqual(matchesOutcomeFilter(failedRep(), 'any'), true);
  assert.strictEqual(matchesOutcomeFilter(session({ isEmergencyUrge: true }), 'any'), true);
  assert.strictEqual(matchesOutcomeFilter(session({ mode: 'Recovery' }), 'any'), true);
});

test('matchesOutcomeFilter: clean matches completed reps only', () => {
  assert.strictEqual(matchesOutcomeFilter(completedRep(), 'clean'), true);
  assert.strictEqual(matchesOutcomeFilter(failedRep(), 'clean'), false);
  assert.strictEqual(matchesOutcomeFilter(returnedRep(), 'clean'), false);
});

test('matchesOutcomeFilter: returned matches reps with meaningful return', () => {
  assert.strictEqual(matchesOutcomeFilter(returnedRep(), 'returned'), true);
  assert.strictEqual(matchesOutcomeFilter(completedRep(), 'returned'), false);
  assert.strictEqual(matchesOutcomeFilter(failedRep(), 'returned'), false);
});

test('matchesOutcomeFilter: a saved returned outcome matches returned even without a meaningful-return bank window', () => {
  // F-003: getRepStatus trusts the saved outcome as-is rather than re-deriving
  // it via hasMeaningfulReturn, so the 'returned' filter includes it.
  const noReturn = returnedRepNoReturn();
  assert.strictEqual(matchesOutcomeFilter(noReturn, 'returned'), true);
  assert.strictEqual(matchesOutcomeFilter(noReturn, 'escaped'), false);
});

test('matchesOutcomeFilter: escaped matches failed reps only', () => {
  assert.strictEqual(matchesOutcomeFilter(failedRep(), 'escaped'), true);
  assert.strictEqual(matchesOutcomeFilter(completedRep(), 'escaped'), false);
  assert.strictEqual(matchesOutcomeFilter(returnedRep(), 'escaped'), false);
});

test('matchesOutcomeFilter: non-rep sessions never match a specific outcome', () => {
  const urge = session({
    isEmergencyUrge: true,
    outcome: 'completed',
    pauses: [{ type: 'urge', startTime: Date.now() - 30_000, durationSeconds: 30 }],
  });
  const reset = session({ mode: 'Recovery' });
  for (const f of ['clean', 'returned', 'escaped'] as const) {
    assert.strictEqual(matchesOutcomeFilter(urge, f), false, `urge should not match '${f}'`);
    assert.strictEqual(matchesOutcomeFilter(reset, f), false, `reset should not match '${f}'`);
  }
});

test('filterLogSessions composes type and outcome filters', () => {
  const now = Date.now();
  const sessions = [
    completedRep({ id: 'clean', startTime: now - 1000 }),
    returnedRep({ id: 'returned', startTime: now - 2000 }),
    failedRep({ id: 'escaped', startTime: now - 3000 }),
    session({ id: 'urge', isEmergencyUrge: true, startTime: now - 4000 }),
    session({ id: 'reset', mode: 'Recovery', startTime: now - 5000 }),
  ];

  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'clean').map(s => s.id), ['clean']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'returned').map(s => s.id), ['returned']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'escaped').map(s => s.id), ['escaped']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'reps', 'clean').map(s => s.id), ['clean']);
  // Type=urges + outcome=clean → nothing (outcome doesn't apply to urges).
  assert.deepStrictEqual(filterLogSessions(sessions, 'urges', 'clean').map(s => s.id), []);
});

test('groupLogSessionsByDay composes type and outcome filters', () => {
  const now = Date.now();
  const sections = groupLogSessionsByDay(
    [
      completedRep({ id: 'c1', startTime: now - 1000 }),
      failedRep({ id: 'f1', startTime: now - 2000 }),
    ],
    'all',
    now,
    'clean',
  );
  // Today's section should only contain the clean rep.
  assert.deepStrictEqual(sections[0].sessions.map(s => s.id), ['c1']);
});

// ---------------------------------------------------------------------------
// Duration filter (TEM-32)
// ---------------------------------------------------------------------------

test('getDurationBounds maps rep-length buckets to internal min/max bounds', () => {
  assert.deepStrictEqual(getDurationBounds('any'), { minDurationSeconds: null, maxDurationSeconds: null });
  assert.deepStrictEqual(getDurationBounds('under15'), { minDurationSeconds: null, maxDurationSeconds: 15 * 60 });
  assert.deepStrictEqual(getDurationBounds('15to30'), { minDurationSeconds: 15 * 60, maxDurationSeconds: 30 * 60 });
  assert.deepStrictEqual(getDurationBounds('30to60'), { minDurationSeconds: 30 * 60, maxDurationSeconds: 60 * 60 });
  assert.deepStrictEqual(getDurationBounds('60plus'), { minDurationSeconds: 60 * 60, maxDurationSeconds: null });
});

test('formatDurationFilterLabel shows human-readable rep-length labels', () => {
  assert.strictEqual(formatDurationFilterLabel('any'), 'Any length');
  assert.strictEqual(formatDurationFilterLabel('under15'), '< 15m');
  assert.strictEqual(formatDurationFilterLabel('15to30'), '15-30m');
  assert.strictEqual(formatDurationFilterLabel('30to60'), '30-60m');
  assert.strictEqual(formatDurationFilterLabel('60plus'), '60m+');
});

test('matchesDurationFilter: any length passes all session kinds', () => {
  assert.strictEqual(matchesDurationFilter(completedRep(), 'any'), true);
  assert.strictEqual(matchesDurationFilter(session({ isEmergencyUrge: true }), 'any'), true);
  assert.strictEqual(matchesDurationFilter(session({ mode: 'Recovery' }), 'any'), true);
});

test('matchesDurationFilter: bucket ranges are inclusive on the lower bound and exclusive on the upper bound', () => {
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 14 * 60 + 59 }), 'under15'), true);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 15 * 60 }), 'under15'), false);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 15 * 60 }), '15to30'), true);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 29 * 60 + 59 }), '15to30'), true);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 30 * 60 }), '15to30'), false);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 30 * 60 }), '30to60'), true);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 60 * 60 }), '30to60'), false);
  assert.strictEqual(matchesDurationFilter(completedRep({ durationSeconds: 60 * 60 }), '60plus'), true);
});

test('matchesDurationFilter: non-rep sessions never match an active rep-length bucket', () => {
  const urge = session({ isEmergencyUrge: true, durationSeconds: 30 });
  const reset = session({ mode: 'Recovery', durationSeconds: 12 * 60 });
  assert.strictEqual(matchesDurationFilter(urge, 'under15'), false);
  assert.strictEqual(matchesDurationFilter(reset, 'under15'), false);
});

test('filterLogSessions composes type, outcome, and duration bucket filters', () => {
  const now = Date.now();
  const sessions = [
    completedRep({ id: 'clean-short', startTime: now - 1_000, durationSeconds: 14 * 60 }),
    completedRep({ id: 'clean-long', startTime: now - 2_000, durationSeconds: 20 * 60 }),
    returnedRep({ id: 'returned-short', startTime: now - 3_000, durationSeconds: 12 * 60 }),
    failedRep({ id: 'escaped-hour', startTime: now - 3_500, durationSeconds: 60 * 60 }),
    session({ id: 'urge', isEmergencyUrge: true, startTime: now - 4_000, durationSeconds: 30 }),
  ];

  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'under15').map(s => s.id), ['clean-short', 'returned-short']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'reps', 'clean', '15to30').map(s => s.id), ['clean-long']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'returned', 'under15').map(s => s.id), ['returned-short']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'escaped', '60plus').map(s => s.id), ['escaped-hour']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'urges', 'any', 'under15').map(s => s.id), []);
});

test('groupLogSessionsByDay composes duration buckets with the day window', () => {
  const now = Date.now();
  const sections = groupLogSessionsByDay(
    [
      completedRep({ id: 'short', startTime: now - 1_000, durationSeconds: 14 * 60 }),
      completedRep({ id: 'long', startTime: now - 2_000, durationSeconds: 20 * 60 }),
    ],
    'all',
    now,
    'any',
    'under15',
  );
  assert.deepStrictEqual(sections[0].sessions.map(s => s.id), ['short']);
});

// ---------------------------------------------------------------------------
// Effort filter (TEM-33)
// ---------------------------------------------------------------------------

test('getEffortStop maps all four (mode, depth) pairs correctly', () => {
  // Shallow = (Light, Shallow) — the key disambiguation from Light
  assert.strictEqual(getEffortStop(session({ mode: 'Light', depth: 'Shallow' })), 'shallow');
  // Light = (Light, Deep)
  assert.strictEqual(getEffortStop(session({ mode: 'Light', depth: 'Deep' })), 'light');
  // Moderate = (Moderate, Deep)
  assert.strictEqual(getEffortStop(session({ mode: 'Moderate', depth: 'Deep' })), 'moderate');
  // Deep = (Intense, Deep)
  assert.strictEqual(getEffortStop(session({ mode: 'Intense', depth: 'Deep' })), 'deep');
  // Recovery has no effort stop
  assert.strictEqual(getEffortStop(session({ mode: 'Recovery' })), null);
});

test('getEffortStop: Shallow and Light share mode Light — depth disambiguates', () => {
  const shallow = session({ mode: 'Light', depth: 'Shallow' });
  const light = session({ mode: 'Light', depth: 'Deep' });
  assert.strictEqual(getEffortStop(shallow), 'shallow');
  assert.strictEqual(getEffortStop(light), 'light');
  assert.notStrictEqual(getEffortStop(shallow), getEffortStop(light));
});

test('matchesEffortFilter: any passes all session kinds', () => {
  assert.strictEqual(matchesEffortFilter(session({ mode: 'Light', depth: 'Shallow' }), 'any'), true);
  assert.strictEqual(matchesEffortFilter(session({ isEmergencyUrge: true }), 'any'), true);
  assert.strictEqual(matchesEffortFilter(session({ mode: 'Recovery' }), 'any'), true);
});

test('matchesEffortFilter: each stop matches only its correct (mode, depth) pair', () => {
  const shallow = session({ mode: 'Light', depth: 'Shallow' });
  const light = session({ mode: 'Light', depth: 'Deep' });
  const moderate = session({ mode: 'Moderate', depth: 'Deep' });
  const deep = session({ mode: 'Intense', depth: 'Deep' });

  assert.strictEqual(matchesEffortFilter(shallow, 'shallow'), true);
  assert.strictEqual(matchesEffortFilter(shallow, 'light'), false);
  assert.strictEqual(matchesEffortFilter(light, 'light'), true);
  assert.strictEqual(matchesEffortFilter(light, 'shallow'), false);
  assert.strictEqual(matchesEffortFilter(moderate, 'moderate'), true);
  assert.strictEqual(matchesEffortFilter(moderate, 'deep'), false);
  assert.strictEqual(matchesEffortFilter(deep, 'deep'), true);
  assert.strictEqual(matchesEffortFilter(deep, 'moderate'), false);
});

test('matchesEffortFilter: non-rep sessions never match a specific effort stop', () => {
  const urge = session({ isEmergencyUrge: true });
  const reset = session({ mode: 'Recovery' });
  for (const f of ['shallow', 'light', 'moderate', 'deep'] as const) {
    assert.strictEqual(matchesEffortFilter(urge, f), false, `urge should not match '${f}'`);
    assert.strictEqual(matchesEffortFilter(reset, f), false, `reset should not match '${f}'`);
  }
});

test('filterLogSessions composes effort filter with type and outcome', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'shallow', startTime: now - 1_000, mode: 'Light', depth: 'Shallow' }),
    session({ id: 'light', startTime: now - 2_000, mode: 'Light', depth: 'Deep' }),
    session({ id: 'moderate', startTime: now - 3_000, mode: 'Moderate', depth: 'Deep' }),
    session({ id: 'deep', startTime: now - 4_000, mode: 'Intense', depth: 'Deep' }),
    session({ id: 'reset', startTime: now - 5_000, mode: 'Recovery' }),
  ];

  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'any', 'shallow').map(s => s.id), ['shallow']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'any', 'light').map(s => s.id), ['light']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'any', 'moderate').map(s => s.id), ['moderate']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'any', 'deep').map(s => s.id), ['deep']);
  // Reset never matches a specific effort stop
  assert.deepStrictEqual(filterLogSessions(sessions, 'resets', 'any', 'any', 'shallow').map(s => s.id), []);
});

// ---------------------------------------------------------------------------
// Tag filter (TEM-33)
// ---------------------------------------------------------------------------

test('matchesTagFilter: empty tag list passes all sessions', () => {
  assert.strictEqual(matchesTagFilter(session(), []), true);
  assert.strictEqual(matchesTagFilter(session({ reflectionTags: ['Clear goal'] }), []), true);
  assert.strictEqual(matchesTagFilter(session({ isEmergencyUrge: true }), []), true);
});

test('matchesTagFilter: sessions with no tags are excluded when any tag is selected', () => {
  const noTags = session({ reflectionTags: undefined });
  const emptyTags = session({ reflectionTags: [] });
  assert.strictEqual(matchesTagFilter(noTags, ['Clear goal']), false);
  assert.strictEqual(matchesTagFilter(emptyTags, ['Clear goal']), false);
});

test('matchesTagFilter: single tag matches session carrying it', () => {
  const tagged = session({ reflectionTags: ['Clear goal', 'Good momentum'] });
  assert.strictEqual(matchesTagFilter(tagged, ['Clear goal']), true);
  assert.strictEqual(matchesTagFilter(tagged, ['Good momentum']), true);
  assert.strictEqual(matchesTagFilter(tagged, ['Low energy']), false);
});

test('matchesTagFilter: multi-select is any-match — matches if session carries any selected tag', () => {
  const tagged = session({ reflectionTags: ['Clear goal'] });
  assert.strictEqual(matchesTagFilter(tagged, ['Clear goal', 'Good momentum']), true);
  assert.strictEqual(matchesTagFilter(tagged, ['Low energy', 'Hard task']), false);
});

// TEM-249: ReflectionTag was relaxed from a closed union to a plain string so
// user-created tags type-check and filter identically to the built-ins.
test('matchesTagFilter: matches a user-created custom tag same as a built-in', () => {
  const tagged = session({ reflectionTags: ['Deep work', 'Clear goal'] });
  assert.strictEqual(matchesTagFilter(tagged, ['Deep work']), true);
  assert.strictEqual(matchesTagFilter(tagged, ['Different custom tag']), false);
});

test('filterLogSessions composes tag filter with other filters', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'tagged-goal', startTime: now - 1_000, reflectionTags: ['Clear goal'] }),
    session({ id: 'tagged-momentum', startTime: now - 2_000, reflectionTags: ['Good momentum'] }),
    session({ id: 'no-tags', startTime: now - 3_000, reflectionTags: [] }),
    session({ id: 'urge', startTime: now - 4_000, isEmergencyUrge: true }),
  ];

  // Single tag selection
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 'any', 'any', ['Clear goal']).map(s => s.id), ['tagged-goal']);
  // Multi-select: any-match
  assert.deepStrictEqual(
    filterLogSessions(sessions, 'all', 'any', 'any', 'any', ['Clear goal', 'Good momentum']).map(s => s.id),
    ['tagged-goal', 'tagged-momentum'],
  );
  // Untagged sessions excluded
  assert.strictEqual(
    filterLogSessions(sessions, 'all', 'any', 'any', 'any', ['Clear goal']).some(s => s.id === 'no-tags'),
    false,
  );
  // Urges with no tags excluded
  assert.strictEqual(
    filterLogSessions(sessions, 'all', 'any', 'any', 'any', ['Clear goal']).some(s => s.id === 'urge'),
    false,
  );
});

test('filterLogSessions composes effort + tag + type + outcome + duration', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'match', startTime: now - 1_000, mode: 'Moderate', depth: 'Deep', durationSeconds: 20 * 60, reflectionTags: ['Clear goal'], outcome: 'completed' }),
    session({ id: 'wrong-effort', startTime: now - 2_000, mode: 'Light', depth: 'Deep', durationSeconds: 20 * 60, reflectionTags: ['Clear goal'], outcome: 'completed' }),
    session({ id: 'wrong-tag', startTime: now - 3_000, mode: 'Moderate', depth: 'Deep', durationSeconds: 20 * 60, reflectionTags: ['Low energy'], outcome: 'completed' }),
    session({ id: 'wrong-duration', startTime: now - 4_000, mode: 'Moderate', depth: 'Deep', durationSeconds: 5 * 60, reflectionTags: ['Clear goal'], outcome: 'completed' }),
  ];

  const result = filterLogSessions(sessions, 'reps', 'clean', '15to30', 'moderate', ['Clear goal']);
  assert.deepStrictEqual(result.map(s => s.id), ['match']);
});

// --- F-112: pinned-day floor/ceiling ----------------------------------------

test('canStepPinnedDay: blocks going older once the step would pass the earliest session day', () => {
  // Earliest session is 20 days ago; stepping older to day 20 is still fine,
  // day 21 must be blocked.
  assert.strictEqual(canStepPinnedDay(1, 20, 20), true);
  assert.strictEqual(canStepPinnedDay(1, 21, 20), false);
});

test('canStepPinnedDay: allows going older freely while a user has no session history at all', () => {
  // getEarliestSessionDayOffset returns 0 for an empty account, which must
  // still allow reaching day 0 (today) but nothing older.
  assert.strictEqual(canStepPinnedDay(1, 0, 0), true);
  assert.strictEqual(canStepPinnedDay(1, 1, 0), false);
});

test('canStepPinnedDay: blocks going newer once the step would move into the future', () => {
  assert.strictEqual(canStepPinnedDay(-1, 0, 20), true);
  assert.strictEqual(canStepPinnedDay(-1, -1, 20), false);
});

test('canStepPinnedDay: never blocks a step that keeps moving safely within bounds', () => {
  assert.strictEqual(canStepPinnedDay(1, 10, 20), true);
  assert.strictEqual(canStepPinnedDay(-1, 10, 20), true);
});

// --- F-113: functional day-view updaters survive a same-render double-tap --

test('stepDayViewOlder: two taps in the same render/commit batch each move one day', () => {
  // This is exactly how React applies two functional updates enqueued from
  // the same render: each sees the previous updater's result, not the same
  // stale render-scoped value.
  let state: number | 'all' = 3;
  state = stepDayViewOlder(state);
  state = stepDayViewOlder(state);
  assert.strictEqual(state, 5, 'two queued updates must move two days, not collapse into one');
});

test('stepDayViewNewer: two taps in the same render/commit batch each move one day', () => {
  let state: number | 'all' = 5;
  state = stepDayViewNewer(state);
  state = stepDayViewNewer(state);
  assert.strictEqual(state, 3);
});

test('stepDayViewOlder: clamps at the end of the window and treats "all" as day 0', () => {
  assert.strictEqual(stepDayViewOlder(LOG_DAY_WINDOW - 1), LOG_DAY_WINDOW - 1);
  assert.strictEqual(stepDayViewOlder('all'), 1);
});

test('stepDayViewNewer: clamps at today and treats "all" as day 0', () => {
  assert.strictEqual(stepDayViewNewer(0), 0);
  assert.strictEqual(stepDayViewNewer('all'), 0);
});

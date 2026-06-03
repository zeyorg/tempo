import {
  formatDurationCapLabel,
  filterLogSessions,
  getHiddenShortRunCount,
  getLoggableSessions,
  getSessionKind,
  groupLogSessionsByDay,
  isHiddenShortRun,
  matchesLogFilter,
  matchesDurationCap,
  matchesOutcomeFilter,
} from '../src/shared/lib/logFilters';
import { SessionData } from '../src/shared/types';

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
    ...overrides,
  };
}

test('getSessionKind classifies reps, urges, and resets', () => {
  assert.strictEqual(getSessionKind(session()), 'rep');
  assert.strictEqual(getSessionKind(session({ isManual: true })), 'rep');
  assert.strictEqual(getSessionKind(session({ depth: 'Shallow', mode: 'Light' })), 'rep');
  assert.strictEqual(getSessionKind(session({ isEmergencyUrge: true })), 'urge');
  assert.strictEqual(getSessionKind(session({ mode: 'Recovery', type: 'Walk' })), 'reset');
});

test('urge classification wins even if mode is Recovery', () => {
  const urge = session({ isEmergencyUrge: true, mode: 'Recovery' });
  assert.strictEqual(getSessionKind(urge), 'urge');
});

test('reps and resets appear under their type and under All', () => {
  const rep = session({ id: 'rep' });
  const reset = session({ id: 'reset', mode: 'Recovery', type: 'Meditation' });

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
    session({ id: 'reset', startTime: 4_000, mode: 'Recovery', type: 'Walk' }),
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
  // outcome='returned' but only 30s post-urge — hasMeaningfulReturn fails → treated as 'failed'.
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

test('matchesOutcomeFilter: returned guard — no meaningful return shows as escaped not returned', () => {
  // hasMeaningfulReturn fails → getRepStatus resolves to 'failed', so 'returned' filter excludes it.
  const noReturn = returnedRepNoReturn();
  assert.strictEqual(matchesOutcomeFilter(noReturn, 'returned'), false);
  assert.strictEqual(matchesOutcomeFilter(noReturn, 'escaped'), true);
});

test('matchesOutcomeFilter: escaped matches failed reps only', () => {
  assert.strictEqual(matchesOutcomeFilter(failedRep(), 'escaped'), true);
  assert.strictEqual(matchesOutcomeFilter(completedRep(), 'escaped'), false);
  assert.strictEqual(matchesOutcomeFilter(returnedRep(), 'escaped'), false);
});

test('matchesOutcomeFilter: non-rep sessions never match a specific outcome', () => {
  const urge = session({ isEmergencyUrge: true });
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
// Duration cap filter (TEM-32)
// ---------------------------------------------------------------------------

test('formatDurationCapLabel shows Any for no cap and < for active caps', () => {
  assert.strictEqual(formatDurationCapLabel(0), 'Any length');
  assert.strictEqual(formatDurationCapLabel(30), '< 30m');
});

test('matchesDurationCap: any length passes all session kinds', () => {
  assert.strictEqual(matchesDurationCap(completedRep(), 0), true);
  assert.strictEqual(matchesDurationCap(session({ isEmergencyUrge: true }), 0), true);
  assert.strictEqual(matchesDurationCap(session({ mode: 'Recovery' }), 0), true);
});

test('matchesDurationCap: cap matches only rep sessions shorter than the selected max', () => {
  assert.strictEqual(matchesDurationCap(completedRep({ durationSeconds: 14 * 60 + 59 }), 15), true);
  assert.strictEqual(matchesDurationCap(completedRep({ durationSeconds: 15 * 60 }), 15), false);
  assert.strictEqual(matchesDurationCap(completedRep({ durationSeconds: 31 * 60 }), 30), false);
});

test('matchesDurationCap: non-rep sessions never match an active cap', () => {
  const urge = session({ isEmergencyUrge: true, durationSeconds: 30 });
  const reset = session({ mode: 'Recovery', durationSeconds: 12 * 60 });
  assert.strictEqual(matchesDurationCap(urge, 15), false);
  assert.strictEqual(matchesDurationCap(reset, 15), false);
});

test('filterLogSessions composes type, outcome, and duration cap filters', () => {
  const now = Date.now();
  const sessions = [
    completedRep({ id: 'clean-short', startTime: now - 1_000, durationSeconds: 14 * 60 }),
    completedRep({ id: 'clean-long', startTime: now - 2_000, durationSeconds: 20 * 60 }),
    returnedRep({ id: 'returned-short', startTime: now - 3_000, durationSeconds: 12 * 60 }),
    session({ id: 'urge', isEmergencyUrge: true, startTime: now - 4_000, durationSeconds: 30 }),
  ];

  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'any', 15).map(s => s.id), ['clean-short', 'returned-short']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'reps', 'clean', 15).map(s => s.id), ['clean-short']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'all', 'returned', 15).map(s => s.id), ['returned-short']);
  assert.deepStrictEqual(filterLogSessions(sessions, 'urges', 'any', 15).map(s => s.id), []);
});

test('groupLogSessionsByDay composes duration cap with the day window', () => {
  const now = Date.now();
  const sections = groupLogSessionsByDay(
    [
      completedRep({ id: 'short', startTime: now - 1_000, durationSeconds: 14 * 60 }),
      completedRep({ id: 'long', startTime: now - 2_000, durationSeconds: 20 * 60 }),
    ],
    'all',
    now,
    'any',
    15,
  );
  assert.deepStrictEqual(sections[0].sessions.map(s => s.id), ['short']);
});

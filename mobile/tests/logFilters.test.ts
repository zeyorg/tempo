import {
  filterLogSessions,
  getHiddenShortRunCount,
  getLoggableSessions,
  getSessionKind,
  isHiddenShortRun,
  matchesLogFilter,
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

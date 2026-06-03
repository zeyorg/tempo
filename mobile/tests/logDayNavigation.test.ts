import {
  LOG_DAY_WINDOW,
  dayKeyForOffset,
  dayLabelForKey,
  filterLogSessionsForDay,
  groupLogSessionsByDay,
  logDayKeys,
} from '../src/shared/lib/logFilters';
import { todayKeyFromTime } from '../src/shared/lib/dateTime';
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
    startTime: overrides.startTime || now,
    endTime: overrides.endTime || now,
    durationSeconds: overrides.durationSeconds ?? 15 * 60,
    targetDurationMinutes: overrides.targetDurationMinutes ?? 15,
    goal: overrides.goal || 'Test rep',
    ...overrides,
  };
}

function atLocalNoonDaysAgo(daysAgo: number, base: number): number {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
}

test('logDayKeys returns a 7-day window, newest first and distinct', () => {
  const now = Date.now();
  const keys = logDayKeys(now);
  assert.strictEqual(keys.length, LOG_DAY_WINDOW);
  assert.strictEqual(keys[0], dayKeyForOffset(0, now));
  assert.strictEqual(keys[6], dayKeyForOffset(6, now));
  assert.strictEqual(new Set(keys).size, LOG_DAY_WINDOW);
});

test('day keys bucket sessions on local midnight boundaries', () => {
  const now = Date.now();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const justAfterMidnight = startOfToday.getTime() + 60 * 1000; // 00:01 today
  const justBeforeMidnight = startOfToday.getTime() - 60 * 1000; // 23:59 yesterday

  assert.strictEqual(todayKeyFromTime(justAfterMidnight), dayKeyForOffset(0, now));
  assert.strictEqual(todayKeyFromTime(justBeforeMidnight), dayKeyForOffset(1, now));
});

test('dayLabelForKey names today, yesterday, and dates beyond', () => {
  const now = Date.now();
  assert.strictEqual(dayLabelForKey(dayKeyForOffset(0, now), now), 'Today');
  assert.strictEqual(dayLabelForKey(dayKeyForOffset(1, now), now), 'Yesterday');
  const twoAgo = dayLabelForKey(dayKeyForOffset(2, now), now);
  assert.notStrictEqual(twoAgo, 'Today');
  assert.notStrictEqual(twoAgo, 'Yesterday');
});

test('groupLogSessionsByDay returns one section per window day, newest first', () => {
  const now = Date.now();
  const sections = groupLogSessionsByDay([], 'all', now);
  assert.strictEqual(sections.length, LOG_DAY_WINDOW);
  assert.strictEqual(sections[0].label, 'Today');
  assert.strictEqual(sections[1].label, 'Yesterday');
});

test('sessions older than the 7-day window are excluded', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'in-window', startTime: atLocalNoonDaysAgo(6, now) }),
    session({ id: 'out-of-window', startTime: atLocalNoonDaysAgo(8, now) }),
  ];
  const seen = groupLogSessionsByDay(sessions, 'all', now).flatMap(s => s.sessions.map(x => x.id));
  assert.ok(seen.includes('in-window'));
  assert.ok(!seen.includes('out-of-window'));
});

test('filterLogSessionsForDay composes the type filter with a single day', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'today-rep', startTime: atLocalNoonDaysAgo(0, now) }),
    session({ id: 'today-urge', startTime: atLocalNoonDaysAgo(0, now), isEmergencyUrge: true, durationSeconds: 30 }),
    session({ id: 'today-reset', startTime: atLocalNoonDaysAgo(0, now), mode: 'Recovery', type: 'Walk' }),
    session({ id: 'yesterday-rep', startTime: atLocalNoonDaysAgo(1, now) }),
  ];
  const todayKey = dayKeyForOffset(0, now);
  const yesterdayKey = dayKeyForOffset(1, now);

  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'reps', todayKey).map(s => s.id), ['today-rep']);
  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'urges', todayKey).map(s => s.id), ['today-urge']);
  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'resets', todayKey).map(s => s.id), ['today-reset']);
  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'all', yesterdayKey).map(s => s.id), ['yesterday-rep']);
  // The type filter still excludes non-matching kinds on the selected day.
  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'urges', yesterdayKey).map(s => s.id), []);
});

test('groupLogSessionsByDay places sessions under their own day', () => {
  const now = Date.now();
  const sessions = [
    session({ id: 'today', startTime: atLocalNoonDaysAgo(0, now) }),
    session({ id: 'two-ago', startTime: atLocalNoonDaysAgo(2, now) }),
  ];
  const sections = groupLogSessionsByDay(sessions, 'all', now);
  assert.deepStrictEqual(sections[0].sessions.map(s => s.id), ['today']);
  assert.deepStrictEqual(sections[1].sessions.map(s => s.id), []);
  assert.deepStrictEqual(sections[2].sessions.map(s => s.id), ['two-ago']);
});

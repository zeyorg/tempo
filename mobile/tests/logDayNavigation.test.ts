import {
  LOG_DAY_WINDOW,
  dayKeyForOffset,
  dayLabelForKey,
  filterLogSessionsForDay,
  groupLogSessionsByDay,
  logDayKeys,
} from '../src/shared/lib/logFilters';
import { resolveDayKeySelection, timeFromDayKey, todayKeyFromTime } from '../src/shared/lib/dateTime';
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

// --- Analytics drill-down to an exact date (finding #10) -------------------
// The Log used to receive a numeric days-ago offset and index a 7-element
// array with it, so anything older than 6 days fell off the end and rendered
// an empty page labelled "Today". It now receives a date key and builds that
// exact day on demand.

const at = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h, 0, 0, 0).getTime();

test('drill-down inside the window resolves to a window offset with the right day key', () => {
  const now = at(2026, 7, 20, 8);
  const keys = logDayKeys(now);
  for (const daysAgo of [0, 1, 6]) {
    const dayKey = dayKeyForOffset(daysAgo, now);
    const selection = resolveDayKeySelection(dayKey, LOG_DAY_WINDOW, now);
    assert.ok('offset' in selection, `${dayKey} should be inside the window`);
    assert.strictEqual(selection.offset, daysAgo);
    assert.strictEqual(keys[selection.offset], dayKey);
  }
});

test('drill-down beyond the window pins the exact date instead of falling off the array', () => {
  const now = at(2026, 7, 20, 8);
  const dayKey = dayKeyForOffset(14, now);
  assert.strictEqual(dayKey, '2026-07-06');

  const selection = resolveDayKeySelection(dayKey, LOG_DAY_WINDOW, now);
  assert.ok('pinnedDayKey' in selection);
  assert.strictEqual(selection.pinnedDayKey, dayKey);

  // The old path: an out-of-range index into the 7-day sections array.
  assert.strictEqual(groupLogSessionsByDay([], 'all', now)[14], undefined);
});

test('a pinned historical day shows its own sessions and its own date label', () => {
  const now = at(2026, 7, 20, 8);
  const dayKey = '2026-07-06';
  const sessions = [
    session({ id: 'old', startTime: at(2026, 7, 6, 10), endTime: at(2026, 7, 6, 10) }),
    session({ id: 'today', startTime: at(2026, 7, 20, 9), endTime: at(2026, 7, 20, 9) }),
  ];

  const dayReps = filterLogSessionsForDay(sessions, 'all', dayKey);
  assert.deepStrictEqual(dayReps.map(s => s.id), ['old']);

  const label = dayLabelForKey(dayKey, now);
  assert.notStrictEqual(label, 'Today');
  assert.notStrictEqual(label, 'Yesterday');
  assert.strictEqual(label, 'Mon, Jul 6');
});

test('an empty historical day is labelled with its date, never "Today"', () => {
  const now = at(2026, 7, 20, 8);
  const dayKey = '2026-07-08';
  const sessions = [session({ id: 'today', startTime: at(2026, 7, 20, 9), endTime: at(2026, 7, 20, 9) })];

  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'all', dayKey), []);
  assert.strictEqual(dayLabelForKey(dayKey, now), 'Wed, Jul 8');
});

test('drill-down across a month boundary opens the exact calendar date', () => {
  const now = at(2026, 7, 2, 10);
  const dayKey = dayKeyForOffset(20, now);
  assert.strictEqual(dayKey, '2026-06-12');

  const selection = resolveDayKeySelection(dayKey, LOG_DAY_WINDOW, now);
  assert.ok('pinnedDayKey' in selection);
  assert.strictEqual(selection.pinnedDayKey, '2026-06-12');

  const sessions = [session({ id: 'june', startTime: at(2026, 6, 12, 14), endTime: at(2026, 6, 12, 14) })];
  assert.deepStrictEqual(filterLogSessionsForDay(sessions, 'all', dayKey).map(s => s.id), ['june']);
  assert.strictEqual(dayLabelForKey(dayKey, now), 'Fri, Jun 12');
});

test('stepping a pinned day re-enters the window and hands back to offset navigation', () => {
  const now = at(2026, 7, 20, 8);
  // Pinned at 7 days ago, one step newer is 6 days ago: back inside the window.
  const pinned = dayKeyForOffset(7, now);
  const stepped = dayKeyForOffset(-1, timeFromDayKey(pinned));
  assert.strictEqual(stepped, dayKeyForOffset(6, now));

  const selection = resolveDayKeySelection(stepped, LOG_DAY_WINDOW, now);
  assert.ok('offset' in selection);
  assert.strictEqual(selection.offset, 6);
});

test('stepping a pinned day older keeps it pinned on the previous calendar date', () => {
  const now = at(2026, 7, 20, 8);
  const pinned = '2026-07-01';
  const stepped = dayKeyForOffset(1, timeFromDayKey(pinned));
  assert.strictEqual(stepped, '2026-06-30');

  const selection = resolveDayKeySelection(stepped, LOG_DAY_WINDOW, now);
  assert.ok('pinnedDayKey' in selection);
  assert.strictEqual(selection.pinnedDayKey, '2026-06-30');
});

// --- Day window follows the shared day key (finding #9) -------------------

test('the Log window and its labels roll over when the shared day key changes', () => {
  const before = timeFromDayKey('2026-07-20');
  const after = timeFromDayKey('2026-07-21');

  assert.strictEqual(dayLabelForKey('2026-07-20', before), 'Today');
  assert.strictEqual(dayLabelForKey('2026-07-20', after), 'Yesterday');
  assert.strictEqual(dayLabelForKey('2026-07-21', after), 'Today');

  // The whole window shifts by one day, dropping the oldest entry.
  const beforeKeys = logDayKeys(before);
  const afterKeys = logDayKeys(after);
  assert.strictEqual(afterKeys[0], '2026-07-21');
  assert.strictEqual(afterKeys[1], beforeKeys[0]);
  assert.ok(!afterKeys.includes(beforeKeys[LOG_DAY_WINDOW - 1]));
});

test('the Log window rolls over a Sunday-to-Monday boundary', () => {
  const sunday = timeFromDayKey('2026-07-19');
  const monday = timeFromDayKey('2026-07-20');
  assert.strictEqual(new Date(sunday).getDay(), 0);
  assert.strictEqual(new Date(monday).getDay(), 1);

  assert.strictEqual(dayLabelForKey('2026-07-19', sunday), 'Today');
  assert.strictEqual(dayLabelForKey('2026-07-19', monday), 'Yesterday');
  assert.strictEqual(logDayKeys(monday)[0], '2026-07-20');
});

test('foregrounding after several missed midnights rebuilds the window from the current day', () => {
  const stale = timeFromDayKey('2026-07-20');
  const resumed = timeFromDayKey('2026-07-23');

  // A rep saved on the 20th was "Today" then; after the gap it must not be.
  assert.strictEqual(dayLabelForKey('2026-07-20', stale), 'Today');
  assert.strictEqual(dayLabelForKey('2026-07-20', resumed), 'Mon, Jul 20');
  assert.strictEqual(logDayKeys(resumed)[0], '2026-07-23');
});

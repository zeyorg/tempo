import {
  daysAgoForDayKey,
  formatClock,
  formatDurationLabel,
  msUntilNextLocalDay,
  resolveDayKeySelection,
  timeFromDayKey,
  todayKey,
  todayKeyFromTime,
} from '../src/shared/lib/dateTime';

/** Local-time constructor, so these tests read the same in any timezone. */
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min, 0, 0).getTime();

declare const test: (name: string, fn: () => void) => void;
declare const assert: typeof import('assert');

test('formatClock: under an hour stays MM:SS', () => {
  assert.strictEqual(formatClock(0), '00:00');
  assert.strictEqual(formatClock(59), '00:59');
  assert.strictEqual(formatClock(9 * 60 + 23), '09:23');
  assert.strictEqual(formatClock(59 * 60 + 59), '59:59');
});

test('formatClock: an hour or more switches to H:MM:SS', () => {
  assert.strictEqual(formatClock(60 * 60), '1:00:00');
  assert.strictEqual(formatClock(60 * 60 + 90), '1:01:30');
  assert.strictEqual(formatClock(2 * 3600 + 5 * 60 + 9), '2:05:09');
  assert.strictEqual(formatClock(12 * 3600 + 34 * 60 + 56), '12:34:56');
});

// --- Shared local-day key (finding #9) ------------------------------------

test('msUntilNextLocalDay: counts down to the next local midnight', () => {
  assert.strictEqual(msUntilNextLocalDay(at(2026, 7, 20, 23, 0)), 60 * 60 * 1000);
  assert.strictEqual(msUntilNextLocalDay(at(2026, 7, 20, 0, 0)), 24 * 60 * 60 * 1000);
});

test('msUntilNextLocalDay: is never zero, so a timer scheduled with it cannot spin', () => {
  const oneMsBeforeMidnight = at(2026, 7, 21) - 1;
  assert.strictEqual(msUntilNextLocalDay(oneMsBeforeMidnight), 1);
  assert.ok(msUntilNextLocalDay(at(2026, 7, 20, 23, 59)) >= 1);
});

test('the day key changes exactly once when the clock crosses local midnight', () => {
  const beforeMidnight = at(2026, 7, 20, 23, 59);
  const afterMidnight = at(2026, 7, 21, 0, 1);
  assert.strictEqual(todayKeyFromTime(beforeMidnight), '2026-07-20');
  assert.strictEqual(todayKeyFromTime(afterMidnight), '2026-07-21');
  // Late evening and one minute later on the same evening stay one key.
  assert.strictEqual(
    todayKeyFromTime(at(2026, 7, 20, 22, 0)),
    todayKeyFromTime(beforeMidnight),
  );
});

test('the day key rolls over a Sunday-to-Monday boundary', () => {
  // 2026-07-19 is a Sunday; 2026-07-20 is a Monday.
  assert.strictEqual(new Date(at(2026, 7, 19)).getDay(), 0);
  assert.strictEqual(new Date(at(2026, 7, 20)).getDay(), 1);
  assert.strictEqual(todayKeyFromTime(at(2026, 7, 19, 23, 59)), '2026-07-19');
  assert.strictEqual(todayKeyFromTime(at(2026, 7, 20, 0, 0)), '2026-07-20');
});

test('foregrounding after a missed boundary lands on the current day, not the next one', () => {
  // Backgrounded Monday evening, resumed Thursday morning: the scheduled
  // midnight timer never fired, so the recomputed key must be today's.
  const backgroundedAt = at(2026, 7, 20, 22, 0);
  const resumedAt = at(2026, 7, 23, 9, 30);
  assert.strictEqual(todayKeyFromTime(backgroundedAt), '2026-07-20');
  assert.strictEqual(todayKeyFromTime(resumedAt), '2026-07-23');
  assert.notStrictEqual(todayKeyFromTime(resumedAt), todayKeyFromTime(backgroundedAt));
});

test('timeFromDayKey: lands at local noon inside the named day', () => {
  const time = timeFromDayKey('2026-07-20');
  assert.strictEqual(todayKeyFromTime(time), '2026-07-20');
  assert.strictEqual(new Date(time).getHours(), 12);
});

test('timeFromDayKey round-trips every key through todayKeyFromTime', () => {
  for (const key of ['2026-01-01', '2026-02-28', '2026-03-08', '2026-11-01', '2026-12-31']) {
    assert.strictEqual(todayKeyFromTime(timeFromDayKey(key)), key);
  }
});

// --- Analytics drill-down offsets (finding #10) ---------------------------

test('daysAgoForDayKey: counts calendar days back from now', () => {
  const now = at(2026, 7, 20, 8, 0);
  assert.strictEqual(daysAgoForDayKey('2026-07-20', now), 0);
  assert.strictEqual(daysAgoForDayKey('2026-07-19', now), 1);
  assert.strictEqual(daysAgoForDayKey('2026-07-14', now), 6);
  assert.strictEqual(daysAgoForDayKey('2026-07-13', now), 7);
  assert.strictEqual(daysAgoForDayKey('2026-07-06', now), 14);
});

test('daysAgoForDayKey: crosses a month boundary correctly', () => {
  const now = at(2026, 7, 2, 10, 0);
  assert.strictEqual(daysAgoForDayKey('2026-06-30', now), 2);
  assert.strictEqual(daysAgoForDayKey('2026-06-25', now), 7);
  // And a short month: 2026-03-01 back to February.
  assert.strictEqual(daysAgoForDayKey('2026-02-28', at(2026, 3, 1, 10, 0)), 1);
});

test('daysAgoForDayKey: is timezone-stable across a DST-style spring shift', () => {
  // Whatever the host offset, calendar-day differences must stay whole days.
  const now = at(2026, 3, 15, 10, 0);
  assert.strictEqual(daysAgoForDayKey('2026-03-08', now), 7);
  assert.strictEqual(daysAgoForDayKey('2026-03-07', now), 8);
  assert.strictEqual(daysAgoForDayKey('2026-11-08', at(2026, 11, 10, 3, 0)), 2);
});

test('resolveDayKeySelection: dates inside the 7-day window map to a window offset', () => {
  const now = at(2026, 7, 20, 8, 0);
  assert.deepStrictEqual(resolveDayKeySelection('2026-07-20', 7, now), { offset: 0 });
  assert.deepStrictEqual(resolveDayKeySelection('2026-07-19', 7, now), { offset: 1 });
  assert.deepStrictEqual(resolveDayKeySelection('2026-07-14', 7, now), { offset: 6 });
});

test('resolveDayKeySelection: dates beyond the window are pinned, never clamped to today', () => {
  const now = at(2026, 7, 20, 8, 0);
  assert.deepStrictEqual(resolveDayKeySelection('2026-07-13', 7, now), { pinnedDayKey: '2026-07-13' });
  assert.deepStrictEqual(resolveDayKeySelection('2026-06-30', 7, now), { pinnedDayKey: '2026-06-30' });
  // The old numeric-offset bug: a 14-day-old bar used to land on an
  // out-of-range index and render an empty page labelled "Today".
  const twoWeeksBack = resolveDayKeySelection('2026-07-06', 7, now);
  assert.ok('pinnedDayKey' in twoWeeksBack);
  assert.strictEqual(twoWeeksBack.pinnedDayKey, '2026-07-06');
});

test('resolveDayKeySelection: a pinned date crossing a month boundary keeps its exact date', () => {
  const now = at(2026, 7, 2, 10, 0);
  assert.deepStrictEqual(resolveDayKeySelection('2026-06-25', 7, now), { pinnedDayKey: '2026-06-25' });
  // Still inside the window two days earlier, even across the month change.
  assert.deepStrictEqual(resolveDayKeySelection('2026-06-30', 7, now), { offset: 2 });
});

test('resolveDayKeySelection: future dates are pinned rather than treated as today', () => {
  const now = at(2026, 7, 20, 8, 0);
  assert.deepStrictEqual(resolveDayKeySelection('2026-07-21', 7, now), { pinnedDayKey: '2026-07-21' });
});

// --- F-126: todayKey() must honor an injected clock like every sibling ------

test('todayKey: accepts an injectable now and matches todayKeyFromTime for it', () => {
  assert.strictEqual(todayKey(at(2026, 7, 20, 23, 59)), '2026-07-20');
  assert.strictEqual(todayKey(at(2026, 12, 31, 0, 1)), '2026-12-31');
  assert.strictEqual(todayKey(at(2026, 3, 8, 10, 0)), todayKeyFromTime(at(2026, 3, 8, 10, 0)));
});

test('todayKey: with no argument, agrees with a real "now" read via todayKeyFromTime', () => {
  // Can't inject Date.now() itself, but both must independently derive the
  // same local day for whatever instant is "now" -- this fails if todayKey
  // ever regresses back to its own untestable `new Date()` clock read.
  const before = Date.now();
  const key = todayKey();
  const after = Date.now();
  assert.ok(
    key === todayKeyFromTime(before) || key === todayKeyFromTime(after),
    `expected ${key} to match todayKeyFromTime for "now" (${before}..${after})`,
  );
});

// --- F-127: timeFromDayKey/daysAgoForDayKey reject invalid input -----------

test('timeFromDayKey: throws on a malformed key instead of returning NaN', () => {
  assert.throws(() => timeFromDayKey(''), /invalid day key/);
  assert.throws(() => timeFromDayKey('not-a-date'), /invalid day key/);
  assert.throws(() => timeFromDayKey('2026-7-20'), /invalid day key/);
});

test('timeFromDayKey: throws on a logically-invalid calendar date instead of silently rolling it over', () => {
  // 2027 is not a leap year -- Feb 29 doesn't exist and would otherwise
  // silently normalize to March 1 via the Date constructor's auto-rollover.
  assert.throws(() => timeFromDayKey('2027-02-29'), /not a real calendar date/);
  assert.throws(() => timeFromDayKey('2026-04-31'), /not a real calendar date/);
  assert.throws(() => timeFromDayKey('2026-13-01'), /not a real calendar date/);
});

test('timeFromDayKey: still accepts every real calendar date, including a genuine leap day', () => {
  assert.strictEqual(todayKeyFromTime(timeFromDayKey('2028-02-29')), '2028-02-29');
  assert.strictEqual(todayKeyFromTime(timeFromDayKey('2026-04-30')), '2026-04-30');
});

test('daysAgoForDayKey: propagates the same validation instead of returning NaN', () => {
  assert.throws(() => daysAgoForDayKey('not-a-date', at(2026, 7, 20)), /invalid day key/);
});

// --- F-128: formatDurationLabel clamps negative input -----------------------

test('formatDurationLabel: clamps a negative value to 0 instead of rendering "-5m"', () => {
  assert.strictEqual(formatDurationLabel(-5), '0m');
  assert.strictEqual(formatDurationLabel(-1), '0m');
});

test('formatDurationLabel: positive values are unaffected by the clamp', () => {
  assert.strictEqual(formatDurationLabel(0), '0m');
  assert.strictEqual(formatDurationLabel(45), '45m');
  assert.strictEqual(formatDurationLabel(90), '1h 30m');
  assert.strictEqual(formatDurationLabel(120), '2h');
});

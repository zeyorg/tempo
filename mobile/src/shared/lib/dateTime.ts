export function getStartOfToday(now = Date.now()): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Today's local day key. Accepts an injectable `now` (default `Date.now()`)
 * like every other time-dependent function in this file (F-126) -- delegating
 * to `todayKeyFromTime` also means this reads the same single clock source a
 * test/debug harness mocks via `Date.now`, instead of an independent
 * no-arg `new Date()` read that such a mock would silently miss.
 */
export function todayKey(now: number = Date.now()): string {
  return todayKeyFromTime(now);
}

export function todayKeyFromTime(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Milliseconds until the next local midnight. Always at least 1ms so callers
 * scheduling a timer with it never spin.
 */
export function msUntilNextLocalDay(now: number = Date.now()): number {
  const date = new Date(now);
  const nextMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  return Math.max(1, nextMidnight - now);
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A timestamp inside the local calendar day named by `dayKey` (local noon).
 * Noon keeps the value inside the intended day even across DST shifts, so it is
 * safe to use as the "now" anchor for day-window math.
 *
 * Throws on a malformed key or a logically-invalid calendar date (e.g.
 * `2027-02-29`, which the `Date` constructor would otherwise silently roll
 * into `2027-03-01`) instead of returning `NaN` or a silently-shifted date
 * (F-127).
 */
export function timeFromDayKey(dayKey: string): number {
  if (!DAY_KEY_PATTERN.test(dayKey)) {
    throw new Error(`timeFromDayKey: invalid day key "${dayKey}" (expected YYYY-MM-DD)`);
  }
  const [year, month, day] = dayKey.split('-').map(Number);
  const time = new Date(year, month - 1, day, 12, 0, 0, 0).getTime();
  const roundTrip = new Date(time);
  if (
    roundTrip.getFullYear() !== year ||
    roundTrip.getMonth() !== month - 1 ||
    roundTrip.getDate() !== day
  ) {
    throw new Error(`timeFromDayKey: "${dayKey}" is not a real calendar date`);
  }
  return time;
}

/**
 * How many local calendar days before `now` the given day key falls.
 * 0 = today, 1 = yesterday, negative for future dates.
 */
export function daysAgoForDayKey(dayKey: string, now: number = Date.now()): number {
  const target = new Date(timeFromDayKey(dayKey));
  const current = new Date(now);
  const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const currentStart = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime();
  return Math.round((currentStart - targetStart) / 86_400_000);
}

export type DayKeySelection = { offset: number } | { pinnedDayKey: string };

/**
 * Decide how a requested calendar date should be shown by a screen that only
 * builds a rolling `windowSize`-day window. Dates inside the window map to an
 * offset the existing window navigation understands; anything older (or in the
 * future) is pinned so the exact date can be rendered on its own.
 */
export function resolveDayKeySelection(
  dayKey: string,
  windowSize: number,
  now: number = Date.now(),
): DayKeySelection {
  const offset = daysAgoForDayKey(dayKey, now);
  if (offset >= 0 && offset < windowSize) return { offset };
  return { pinnedDayKey: dayKey };
}

export function formatClock(secs: number) {
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const seconds = secs % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationLabel(minutes: number) {
  // Clamp negative input to 0 rather than rendering a nonsensical "-5m" (F-128).
  const safeMinutes = Math.max(0, minutes);
  if (safeMinutes < 60) return `${safeMinutes}m`;
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatFirstUrge(minute: number | null) {
  if (minute === null) return 'No urge logged';
  if (minute <= 1) return 'First minute';
  return `Minute ${minute}`;
}

export interface ClockTime {
  hour: number;
  minute: number;
}

/**
 * Adjusts a 24h clock time by `deltaMinutes`, carrying/borrowing into the hour
 * and wrapping both fields across midnight (F-052). Pure and side-effect free,
 * so it is safe to call from inside a single atomic setState updater -- unlike
 * nesting a second component's setState call inside this one's updater, which
 * is not guaranteed to run exactly once (e.g. under React Strict Mode's
 * double-invocation of updater functions).
 */
export function adjustClockTime(time: ClockTime, deltaMinutes: number): ClockTime {
  let minute = time.minute + deltaMinutes;
  let hour = time.hour;
  if (minute >= 60) { hour = (hour + 1) % 24; minute -= 60; }
  if (minute < 0) { hour = (hour - 1 + 24) % 24; minute += 60; }
  return { hour, minute };
}

export function getStartOfToday(now = Date.now()): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function todayKey() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export function todayKeyFromTime(time: number) {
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

/**
 * A timestamp inside the local calendar day named by `dayKey` (local noon).
 * Noon keeps the value inside the intended day even across DST shifts, so it is
 * safe to use as the "now" anchor for day-window math.
 */
export function timeFromDayKey(dayKey: string): number {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0).getTime();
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
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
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

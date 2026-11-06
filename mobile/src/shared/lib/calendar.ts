const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

interface DayKeyParts {
  year: number;
  month: number;
  day: number;
}

function parseDayKey(value: unknown): DayKeyParts | null {
  if (typeof value !== 'string') return null;
  const match = DAY_KEY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return { year, month, day };
}

export function isValidDayKey(value: unknown): value is string {
  return parseDayKey(value) !== null;
}

/** Convert a local YYYY-MM-DD key to local noon, avoiding UTC parsing and DST midnight edges. */
export function dayKeyToLocalNoonDate(dayKey: string): Date {
  const parts = parseDayKey(dayKey);
  if (!parts) throw new RangeError(`Invalid local day key: ${String(dayKey)}`);
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(parts.year, parts.month - 1, parts.day);
  return date;
}

/** Format a Date using its local calendar fields; never serializes through UTC. */
export function formatLocalDayKey(date: Date): string {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new RangeError('Cannot format an invalid date as a local day key.');
  }
  const year = date.getFullYear();
  if (year < 1 || year > 9999) throw new RangeError('Local day key year must be between 0001 and 9999.');
  return `${String(year).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getLocalDayKey(date: Date = new Date()): string {
  return formatLocalDayKey(date);
}

export function resolveMonthSheetAnchor(anchor: string, today: string, followsToday: boolean): string {
  return followsToday ? today : anchor;
}

/** Add calendar days at local noon, not fixed 24-hour durations. */
export function addCalendarDays(dayKey: string, amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Calendar day offset must be a safe integer.');
  const date = dayKeyToLocalNoonDate(dayKey);
  date.setDate(date.getDate() + amount);
  return formatLocalDayKey(date);
}

/** Return the Monday-through-Sunday week containing dayKey. */
export function getWeekDayKeys(dayKey: string): string[] {
  const selected = dayKeyToLocalNoonDate(dayKey);
  const mondayOffset = (selected.getDay() + 6) % 7;
  const monday = addCalendarDays(dayKey, -mondayOffset);
  return Array.from({ length: 7 }, (_, index) => addCalendarDays(monday, index));
}

/** Return all dates needed to render the selected month as Monday-first whole weeks. */
export function getMonthGridDayKeys(dayKey: string): string[] {
  const selected = dayKeyToLocalNoonDate(dayKey);
  const firstOfMonth = new Date(selected);
  firstOfMonth.setDate(1);
  const daysInMonth = new Date(selected.getFullYear(), selected.getMonth() + 1, 0, 12).getDate();
  const leadingDays = (firstOfMonth.getDay() + 6) % 7;
  const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const firstCell = addCalendarDays(formatLocalDayKey(firstOfMonth), -leadingDays);
  return Array.from({ length: cellCount }, (_, index) => addCalendarDays(firstCell, index));
}

/** Add local calendar months, clamping to the last day when the target month is shorter. */
export function addCalendarMonths(dayKey: string, amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Calendar month offset must be a safe integer.');
  const date = dayKeyToLocalNoonDate(dayKey);
  const requestedDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0, 12).getDate();
  date.setDate(Math.min(requestedDay, lastDay));
  return formatLocalDayKey(date);
}

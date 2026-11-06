import type { ClockTime } from './dateTime';
import { normalizeTrainingFrequency } from './weeklyConsistency';

// The morning nudge in notifications.ts fires at 9:00 when no training time is
// stored, so an unset time and 09:00 schedule the same reminder.
export const DEFAULT_REMINDER_TIME: ClockTime = { hour: 9, minute: 0 };

// Onboarding's Rhythm step and the Settings editor both use 15-minute steps.
const REMINDER_MINUTE_STEP = 15;

export const WEEKLY_TARGET_OPTIONS = [1, 2, 3, 4, 5, 6, 7] as const;

const LENIENT_TIME_PATTERN = /^([0-9]{1,2}):([0-9]{2})$/;
const STRICT_TIME_PATTERN = /^([0-9]{2}):([0-9]{2})$/;

/** Parses a stored "H:MM" or "HH:MM" training time. Returns null when it is unusable. */
export function parseReminderTime(value?: string): ClockTime | null {
  const match = value?.match(LENIENT_TIME_PATTERN);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/** The clock time the morning nudge uses: the stored time, or the default when unset or unusable. */
export function reminderTimeOrDefault(value?: string): ClockTime {
  return parseReminderTime(value) ?? DEFAULT_REMINDER_TIME;
}

export function serializeReminderTime(time: ClockTime): string {
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

export function formatReminderTime(value?: string): string {
  const { hour, minute } = reminderTimeOrDefault(value);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Web has no time spinner, so a typed time must be two-digit HH:MM on a 15-minute step. */
export function isValidReminderTimeInput(value: string): boolean {
  const match = value.match(STRICT_TIME_PATTERN);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 && minute % REMINDER_MINUTE_STEP === 0;
}

/** Choosing the effective time again (including 09:00 for an unset time) is not a change. */
export function reminderTimeChanged(current: string | undefined, next: ClockTime): boolean {
  return serializeReminderTime(reminderTimeOrDefault(current)) !== serializeReminderTime(next);
}

/** The weekly target in effect for a stored value. Unset reads as 3, clamped to 1-7 like the streak logic. */
export function effectiveWeeklyTarget(value?: number): number {
  return normalizeTrainingFrequency(value);
}

export function formatWeeklyTarget(days: number): string {
  return days === 7 ? 'Daily' : `${days}× / week`;
}

export function weeklyTargetChanged(current: number | undefined, next: number): boolean {
  return effectiveWeeklyTarget(current) !== effectiveWeeklyTarget(next);
}

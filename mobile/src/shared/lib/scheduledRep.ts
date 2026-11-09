import { ScheduledRep, SessionData, SessionMode } from '../types';
import { isEligibleCompletionSession } from './trainingMetrics';

export const SCHEDULED_REP_DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** The single intensity scale both scheduled-rep editors offer. */
export type ScheduledRepIntensity = 'Shallow' | 'Light' | 'Moderate' | 'Deep';

export const SCHEDULED_REP_INTENSITY_STOPS: ReadonlyArray<{
  stop: ScheduledRepIntensity;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
}> = [
  { stop: 'Shallow', mode: 'Light', depth: 'Shallow' },
  { stop: 'Light', mode: 'Light', depth: 'Deep' },
  { stop: 'Moderate', mode: 'Moderate', depth: 'Deep' },
  { stop: 'Deep', mode: 'Intense', depth: 'Deep' },
];

// Exact timestamp (ms) of `rep`'s currently-active occurrence, checking both
// today's and yesterday's calendar-day slot so a late-night schedule's 0-60
// minute due window can cross midnight instead of hard-clipping at the day
// boundary. Returns null when no occurrence is within that window right now.
//
// Computed once as a real Date (not reconstructed from a rounded elapsed-minute
// count) so every caller agrees on the exact same anchor instant regardless of
// which second within the window `now` happens to land on -- reconstructing it
// from `now - roundedElapsedMinutes*60000` used to drift up to +/-30s, which
// could make an occurrence started seconds ago wrongly read as still due.
function getDueOccurrenceAnchor(rep: ScheduledRep, now: Date): number | null {
  for (const dayOffset of [0, -1]) {
    const occurrence = new Date(now);
    occurrence.setDate(occurrence.getDate() + dayOffset);
    occurrence.setHours(rep.hour, rep.minute, 0, 0);
    if (!rep.daysOfWeek.includes(occurrence.getDay())) continue;
    const elapsedMs = now.getTime() - occurrence.getTime();
    if (elapsedMs >= 0 && elapsedMs <= 60 * 60_000) return occurrence.getTime();
  }
  return null;
}

export function getDueOccurrenceElapsedMinutes(rep: ScheduledRep, now: Date): number | null {
  const anchor = getDueOccurrenceAnchor(rep, now);
  return anchor === null ? null : Math.round((now.getTime() - anchor) / 60_000);
}

/** True once a countable live session exists for this rep's current occurrence (same rule as one-off plans). */
export function isScheduledOccurrenceCompleted(rep: ScheduledRep, now: Date, sessions: SessionData[]): boolean {
  const anchor = getDueOccurrenceAnchor(rep, now);
  if (anchor === null) return false;
  return sessions.some(session => session.scheduledRepId === rep.id && session.startTime >= anchor && isEligibleCompletionSession(session));
}

export function isScheduledRepDueNow(rep: ScheduledRep, now: Date, sessions: SessionData[]): boolean {
  const anchor = getDueOccurrenceAnchor(rep, now);
  if (anchor === null) return false;
  return !isScheduledOccurrenceCompleted(rep, now, sessions);
}

/** Returns the first enabled scheduled rep that is due right now and whose current occurrence has not already been completed. */
export function getDueScheduledRep(reps: ScheduledRep[], now: Date, sessions: SessionData[]): ScheduledRep | null {
  for (const rep of reps) {
    if (!rep.enabled) continue;
    if (isScheduledRepDueNow(rep, now, sessions)) return rep;
  }
  return null;
}

// Sort key for the "upcoming" preview: a currently-due, not-yet-completed occurrence
// always sorts ahead of any future occurrence, instead of being pushed a full week
// out just because its clock time already passed today -- which used to let a due
// rep silently drop out of a short "next two" preview slice.
export function getScheduledRepSortOffset(rep: ScheduledRep, now: Date, sessions: SessionData[]): number {
  if (rep.daysOfWeek.length === 0) return Number.MAX_SAFE_INTEGER;
  if (isScheduledRepDueNow(rep, now, sessions)) {
    const elapsedMinutes = getDueOccurrenceElapsedMinutes(rep, now) ?? 0;
    return elapsedMinutes - 61; // always negative, sorts ahead of any future (>=0) offset
  }
  const currentDay = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const repMinutes = rep.hour * 60 + rep.minute;
  return Math.min(...rep.daysOfWeek.map(day => {
    const dayOffset = (day - currentDay + 7) % 7;
    const minuteOffset = repMinutes - currentMinutes;
    return dayOffset === 0 && minuteOffset <= 0 ? minuteOffset + 7 * 24 * 60 : dayOffset * 24 * 60 + minuteOffset;
  }));
}

export function sortScheduledReps(reps: ScheduledRep[], now: Date, sessions: SessionData[]): ScheduledRep[] {
  return [...reps].sort((a, b) => getScheduledRepSortOffset(a, now, sessions) - getScheduledRepSortOffset(b, now, sessions));
}

export function getScheduledRepModeLabel(rep: ScheduledRep): string {
  if (rep.depth === 'Shallow') return 'Shallow';
  if (rep.mode === 'Intense') return 'Deep Work';
  return rep.mode || 'Moderate';
}

/** Display name used in lists and in the delete confirmation. */
export function getScheduledRepName(rep: ScheduledRep): string {
  return rep.label?.trim() || rep.category || 'Focus rep';
}

/** Removes exactly the rep with `id`, leaving every other rep untouched. */
export function removeScheduledRep(reps: ScheduledRep[], id: string | null): ScheduledRep[] {
  if (!id) return reps;
  if (!reps.some(rep => rep.id === id)) return reps;
  return reps.filter(rep => rep.id !== id);
}

/** The earliest date a series may claim for `weekday`, never before the series itself. */
export function getScheduledRepWeekdayStart(rep: ScheduledRep, weekday: number, todayDayKey: string): string {
  const seriesStart = rep.startsOnDayKey ?? todayDayKey;
  const weekdayStart = rep.weekdayStartsOn?.[String(weekday)];
  return weekdayStart !== undefined && weekdayStart > seriesStart ? weekdayStart : seriesStart;
}

/**
 * Keep each weekday's history honest when a series is edited. A day added now
 * starts now, a day the series already had keeps its existing history, and a
 * removed day forgets its stamp so re-adding it later starts fresh.
 */
export function withScheduledRepWeekdayStarts(
  previous: ScheduledRep | undefined,
  next: ScheduledRep,
  todayDayKey: string,
): ScheduledRep {
  if (!previous) return next;
  const hadDay = new Set(previous.daysOfWeek);
  const starts: Record<string, string> = {};
  for (const day of next.daysOfWeek) {
    const key = String(day);
    const kept = previous.weekdayStartsOn?.[key];
    if (kept !== undefined) starts[key] = kept;
    else if (!hadDay.has(day)) starts[key] = todayDayKey;
  }
  if (Object.keys(starts).length === 0) {
    if (next.weekdayStartsOn === undefined) return next;
    const { weekdayStartsOn: _removed, ...rest } = next;
    return rest;
  }
  const existing = next.weekdayStartsOn ?? {};
  const alreadyCurrent = Object.keys(starts).length === Object.keys(existing).length &&
    Object.keys(starts).every(key => existing[key] === starts[key]);
  return alreadyCurrent ? next : { ...next, weekdayStartsOn: starts };
}

export function formatScheduledRepTime(rep: ScheduledRep): string {
  const hour12 = rep.hour % 12 === 0 ? 12 : rep.hour % 12;
  return `${hour12}:${String(rep.minute).padStart(2, '0')} ${rep.hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * F-017: category rename only ever touched RepCategory.name — scheduled reps
 * store category by that same mutable name string, so without this a renamed
 * category's scheduled reps silently resolved to Uncategorised once started.
 * `renameMap` is old name -> new name (see computeCategoryRenameMap).
 */
export function migrateScheduledRepCategoryNames(
  reps: ScheduledRep[] = [],
  renameMap: Map<string, string>,
): ScheduledRep[] {
  if (renameMap.size === 0) return reps;
  return reps.map(rep =>
    rep.category && renameMap.has(rep.category)
      ? { ...rep, category: renameMap.get(rep.category) }
      : rep,
  );
}

export function formatScheduledRepDays(rep: ScheduledRep, separator = ' / '): string {
  if (rep.daysOfWeek.length === 7) return 'Every day';
  if (rep.daysOfWeek.length === 5 && rep.daysOfWeek.every(day => day >= 1 && day <= 5)) return 'Weekdays';
  return rep.daysOfWeek.map(day => SCHEDULED_REP_DAY_LABELS[day]).join(separator);
}

import { ScheduledRep, SessionData } from '../types';

export const SCHEDULED_REP_DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// Minutes elapsed since `rep`'s most recently started occurrence, checking both
// today's and yesterday's calendar-day slot so a late-night schedule's 0-60 minute
// due window can cross midnight instead of hard-clipping at the day boundary.
export function getDueOccurrenceElapsedMinutes(rep: ScheduledRep, now: Date): number | null {
  for (const dayOffset of [0, -1]) {
    const occurrence = new Date(now);
    occurrence.setDate(occurrence.getDate() + dayOffset);
    occurrence.setHours(rep.hour, rep.minute, 0, 0);
    if (!rep.daysOfWeek.includes(occurrence.getDay())) continue;
    const elapsedMinutes = Math.round((now.getTime() - occurrence.getTime()) / 60_000);
    if (elapsedMinutes >= 0 && elapsedMinutes <= 60) return elapsedMinutes;
  }
  return null;
}

/** True once a session already exists for this rep's current occurrence — one saved session per due window is enough to stop offering it again. */
export function isScheduledOccurrenceCompleted(rep: ScheduledRep, elapsedMinutes: number, now: Date, sessions: SessionData[]): boolean {
  const occurrenceStart = now.getTime() - elapsedMinutes * 60_000;
  return sessions.some(session => session.scheduledRepId === rep.id && session.startTime >= occurrenceStart);
}

export function isScheduledRepDueNow(rep: ScheduledRep, now: Date, sessions: SessionData[]): boolean {
  const elapsedMinutes = getDueOccurrenceElapsedMinutes(rep, now);
  if (elapsedMinutes === null) return false;
  return !isScheduledOccurrenceCompleted(rep, elapsedMinutes, now, sessions);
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

export function formatScheduledRepTime(rep: ScheduledRep): string {
  const hour12 = rep.hour % 12 === 0 ? 12 : rep.hour % 12;
  return `${hour12}:${String(rep.minute).padStart(2, '0')} ${rep.hour < 12 ? 'AM' : 'PM'}`;
}

export function formatScheduledRepDays(rep: ScheduledRep, separator = ' / '): string {
  if (rep.daysOfWeek.length === 7) return 'Every day';
  if (rep.daysOfWeek.length === 5 && rep.daysOfWeek.every(day => day >= 1 && day <= 5)) return 'Weekdays';
  return rep.daysOfWeek.map(day => SCHEDULED_REP_DAY_LABELS[day]).join(separator);
}

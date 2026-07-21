import { ScheduledRep } from '../types';

export const SCHEDULED_REP_DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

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

import { SessionData } from '../types';
import { isCountableFocusRep } from './trainingMetrics';

const DAY_MS = 86_400_000;
const MIN_CONSISTENT_DAYS = 3;

export interface WeeklyConsistency {
  daysTrainedThisWeek: number;
  daysElapsedThisWeek: number;
  consecutiveConsistentWeeks: number;
  label: string;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function startOfLocalWeek(date: Date) {
  const day = date.getDay();
  const daysSinceMonday = (day + 6) % 7;
  return startOfLocalDay(date) - daysSinceMonday * DAY_MS;
}

function trainedDaysByWeek(sessions: SessionData[]) {
  return sessions.filter(isCountableFocusRep).reduce<Map<number, Set<number>>>((weeks, session) => {
    const dayStart = startOfLocalDay(new Date(session.startTime));
    const weekStart = startOfLocalWeek(new Date(session.startTime));
    const days = weeks.get(weekStart) ?? new Set<number>();
    days.add(dayStart);
    weeks.set(weekStart, days);
    return weeks;
  }, new Map());
}

export function getWeeklyConsistency(sessions: SessionData[], now = Date.now()): WeeklyConsistency {
  const anchor = new Date(now);
  const weekStart = startOfLocalWeek(anchor);
  const weeks = trainedDaysByWeek(sessions.filter(session => session.startTime <= now));
  const daysTrainedThisWeek = weeks.get(weekStart)?.size ?? 0;
  const daysElapsedThisWeek = Math.min(7, Math.max(1, Math.floor((startOfLocalDay(anchor) - weekStart) / DAY_MS) + 1));

  let consecutiveConsistentWeeks = 0;
  for (let cursor = weekStart; (weeks.get(cursor)?.size ?? 0) >= MIN_CONSISTENT_DAYS; cursor -= 7 * DAY_MS) {
    consecutiveConsistentWeeks++;
  }

  return {
    daysTrainedThisWeek,
    daysElapsedThisWeek,
    consecutiveConsistentWeeks,
    label: consecutiveConsistentWeeks >= 2
      ? `${consecutiveConsistentWeeks} weeks consistent`
      : `${daysTrainedThisWeek} of ${daysElapsedThisWeek} days this week`,
  };
}

import { endOfDay, startOfDay, subDays } from 'date-fns';
import { SessionData } from '../types';
import { getUrgeInsights } from './urgeInsights';
import { isCountableFocusRep } from './trainingMetrics';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function startOfIsoWeek(time: number): number {
  const date = startOfDay(new Date(time));
  const day = date.getDay();
  const mondayOffset = day === 0 ? 6 : day - 1;
  return subDays(date, mondayOffset).getTime();
}

export interface WeeklyReturnRatePoint {
  weekStart: number;
  returnRate: number | null;
  attempts: number;
}

export function aggregateReturnRateByWeek(sessions: SessionData[]): WeeklyReturnRatePoint[] {
  const buckets = new Map<number, SessionData[]>();
  for (const session of sessions) {
    const weekStart = startOfIsoWeek(session.startTime);
    const bucket = buckets.get(weekStart);
    if (bucket) bucket.push(session);
    else buckets.set(weekStart, [session]);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([weekStart, weekSessions]) => {
      const insights = getUrgeInsights(weekSessions);
      return {
        weekStart,
        returnRate: insights.returnRate,
        attempts: insights.attemptsCount,
      };
    });
}

export function aggregateReturnRateByWindow(sessions: SessionData[], days: number, now = Date.now()): WeeklyReturnRatePoint[] {
  const start = startOfDay(subDays(new Date(now), Math.max(0, days - 1))).getTime();
  return aggregateReturnRateByWeek(sessions.filter(session => session.startTime >= start && session.startTime <= now));
}

export function getAvgDurationWindow(sessions: SessionData[], weeksAgo: number, now = Date.now()): number | null {
  const end = endOfDay(new Date(now - weeksAgo * WEEK_MS)).getTime();
  const start = startOfDay(new Date(end - 6 * DAY_MS)).getTime();
  const reps = sessions.filter(session =>
    isCountableFocusRep(session) &&
    session.startTime >= start &&
    session.startTime <= end
  );
  if (reps.length === 0) return null;

  const minutes = reps.reduce((sum, session) => sum + (session.durationSeconds || 0) / 60, 0) / reps.length;
  return Math.round(minutes);
}

export function getTrainingDaysInWindow(sessions: SessionData[], weeksAgo = 0, now = Date.now()): number {
  const end = endOfDay(new Date(now - weeksAgo * WEEK_MS)).getTime();
  const start = startOfDay(new Date(end - 6 * DAY_MS)).getTime();
  return new Set(
    sessions
      .filter(session => isCountableFocusRep(session) && session.startTime >= start && session.startTime <= end)
      .map(session => startOfDay(new Date(session.startTime)).getTime()),
  ).size;
}

export function getCommitmentHitsLastFourWeeks(sessions: SessionData[], frequency: number, now = Date.now()): number {
  let hits = 0;
  for (let i = 0; i < 4; i++) {
    if (getTrainingDaysInWindow(sessions, i, now) >= frequency) hits += 1;
  }
  return hits;
}

export function getEarliestSessionDayOffset(sessions: SessionData[], now = Date.now()): number {
  const earliest = sessions.reduce<number | null>((min, session) => (
    min === null ? session.startTime : Math.min(min, session.startTime)
  ), null);
  if (earliest === null) return 0;
  const today = startOfDay(new Date(now)).getTime();
  const earliestDay = startOfDay(new Date(earliest)).getTime();
  return Math.max(0, Math.floor((today - earliestDay) / DAY_MS));
}

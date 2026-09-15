import { differenceInCalendarDays, endOfDay, startOfDay, subDays } from 'date-fns';
import { SessionData } from '../types';
import { getUrgeInsights } from './urgeInsights';
import { isCountableFocusRep } from './trainingMetrics';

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
  // Calendar-week-safe subtraction (date-fns `subDays` respects local DST
  // transitions), not a fixed 7*24h millisecond offset -- a fixed-ms offset
  // can land on the wrong calendar day near local midnight during a
  // DST-shifted week, mis-scoping which 7-day window is being averaged (F-008).
  const end = endOfDay(subDays(new Date(now), weeksAgo * 7)).getTime();
  const start = startOfDay(subDays(new Date(end), 6)).getTime();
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
  // Same DST-safe calendar arithmetic as getAvgDurationWindow above (F-008).
  const end = endOfDay(subDays(new Date(now), weeksAgo * 7)).getTime();
  const start = startOfDay(subDays(new Date(end), 6)).getTime();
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
  // `differenceInCalendarDays` counts local calendar days directly, unlike
  // flooring a millisecond difference by a fixed 24h -- the latter can be off
  // by a day across a DST-shifted week, prematurely limiting how far back a
  // user can navigate analytics history (F-008).
  return Math.max(0, differenceInCalendarDays(new Date(now), new Date(earliest)));
}

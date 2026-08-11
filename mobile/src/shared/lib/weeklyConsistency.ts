import { SessionData } from '../types';
import { isCountableFocusRep } from './trainingMetrics';

const DEFAULT_TRAINING_FREQUENCY = 3;

export interface WeeklyConsistencyOptions {
  targetDays?: number;
  now?: number;
}

export interface WeeklyConsistency {
  daysTrainedThisWeek: number;
  daysElapsedThisWeek: number;
  targetDays: number;
  consecutiveConsistentWeeks: number;
  label: string;
  compactLabel: string;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function startOfLocalWeek(date: Date) {
  const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - daysSinceMonday);
  return weekStart.getTime();
}

function previousLocalWeekStart(weekStart: number) {
  const previous = new Date(weekStart);
  previous.setDate(previous.getDate() - 7);
  return previous.getTime();
}

function localCalendarDayOffset(from: number, to: number) {
  const cursor = new Date(from);
  const end = startOfLocalDay(new Date(to));
  let days = 0;
  while (cursor.getTime() < end) {
    cursor.setDate(cursor.getDate() + 1);
    days++;
  }
  return days;
}

export function normalizeTrainingFrequency(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_TRAINING_FREQUENCY;
  return Math.min(7, Math.max(1, Math.round(value)));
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

export function getWeeklyConsistency(
  sessions: SessionData[],
  { targetDays: requestedTargetDays, now = Date.now() }: WeeklyConsistencyOptions,
): WeeklyConsistency {
  const targetDays = normalizeTrainingFrequency(requestedTargetDays);
  const anchor = new Date(now);
  const weekStart = startOfLocalWeek(anchor);
  const weeks = trainedDaysByWeek(sessions.filter(session => session.startTime <= now));
  const daysTrainedThisWeek = weeks.get(weekStart)?.size ?? 0;
  const daysElapsedThisWeek = Math.min(7, Math.max(1, localCalendarDayOffset(weekStart, startOfLocalDay(anchor)) + 1));

  let consecutiveConsistentWeeks = 0;
  let cursor = daysTrainedThisWeek >= targetDays ? weekStart : previousLocalWeekStart(weekStart);
  for (; (weeks.get(cursor)?.size ?? 0) >= targetDays; cursor = previousLocalWeekStart(cursor)) {
    consecutiveConsistentWeeks++;
  }

  const weeklyLabel = `This week: ${daysTrainedThisWeek}/${targetDays}`;
  const consistencyRun = consecutiveConsistentWeeks >= 2
    ? `${consecutiveConsistentWeeks} weeks consistent`
    : null;

  return {
    daysTrainedThisWeek,
    daysElapsedThisWeek,
    targetDays,
    consecutiveConsistentWeeks,
    label: consistencyRun ? `${weeklyLabel}. ${consistencyRun}` : weeklyLabel,
    compactLabel: weeklyLabel,
  };
}

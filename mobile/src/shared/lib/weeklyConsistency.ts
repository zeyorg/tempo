import { SessionData } from '../types';
import { isCountableFocusRep } from './trainingMetrics';

const DEFAULT_TRAINING_FREQUENCY = 3;

// A trainingFrequency change recorded so historical weeks keep evaluating
// against whatever target was actually in effect during them (F-103), rather
// than the current target being applied retroactively. `effectiveFromWeekStart`
// is the epoch ms of the local Monday the change takes effect from -- always
// the calendar week AFTER the one during which the change was made, never the
// current week.
export interface TrainingFrequencyHistoryEntry {
  effectiveFromWeekStart: number;
  targetDays: number;
}

export interface WeeklyConsistencyOptions {
  targetDays?: number;
  now?: number;
  trainingFrequencyHistory?: TrainingFrequencyHistoryEntry[];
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

// The calendar week boundary a change made "now" should take effect from --
// always the NEXT week, never the current one (F-103's approved decision).
// Must use local calendar-date arithmetic (setDate), not raw millisecond
// addition: adding a fixed 7*24h to a Monday 00:00 local time lands on Monday
// 01:00 local time across a US spring-forward DST transition, since that week
// is actually only 167 hours long. setDate operates on local calendar fields
// and is DST-safe, matching previousLocalWeekStart's existing approach.
function nextLocalWeekStart(now: number): number {
  const start = new Date(startOfLocalWeek(new Date(now)));
  start.setDate(start.getDate() + 7);
  return start.getTime();
}

// Appends a trainingFrequency change to history (F-103). On the very first
// change ever recorded, also seeds a base entry (effective "always", i.e. epoch
// 0) carrying the OLD target -- otherwise weeks before this change would have
// no history entry to resolve against and would silently fall back to the NEW
// target, which is exactly the retroactive-rewrite bug this fix closes.
export function recordTrainingFrequencyChange(
  history: TrainingFrequencyHistoryEntry[] | undefined,
  previousTargetDays: number | undefined,
  nextTargetDays: number,
  now: number = Date.now(),
): TrainingFrequencyHistoryEntry[] {
  const existing = history && history.length > 0
    ? history
    : [{ effectiveFromWeekStart: 0, targetDays: normalizeTrainingFrequency(previousTargetDays) }];
  const effectiveFromWeekStart = nextLocalWeekStart(now);
  // Two changes made within the same calendar week both compute the same
  // "next Monday" effective date. Appending a second entry with a duplicate
  // key would leave a same-key tie for resolveTargetDaysForWeek's sort to
  // break, which (being a stable sort over insertion order) would pick the
  // FIRST, superseded change instead of the truly final one. Overwrite the
  // existing same-week entry in place instead, so there's never a duplicate
  // key to tie-break (F-103 review follow-up).
  const withoutSameWeekEntry = existing.filter(entry => entry.effectiveFromWeekStart !== effectiveFromWeekStart);
  return [...withoutSameWeekEntry, { effectiveFromWeekStart, targetDays: normalizeTrainingFrequency(nextTargetDays) }];
}

// The target actually in effect during the week starting at `weekStart`. With
// no history at all, this is exactly the current target for every week --
// identical to the pre-F-103 behavior, so an account that has never changed
// its target sees no difference.
function resolveTargetDaysForWeek(
  weekStart: number,
  currentTargetDays: number,
  history: TrainingFrequencyHistoryEntry[],
): number {
  if (history.length === 0) return currentTargetDays;
  const applicable = [...history]
    .filter(entry => entry.effectiveFromWeekStart <= weekStart)
    .sort((a, b) => b.effectiveFromWeekStart - a.effectiveFromWeekStart)[0];
  return applicable ? normalizeTrainingFrequency(applicable.targetDays) : currentTargetDays;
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
  { targetDays: requestedTargetDays, now = Date.now(), trainingFrequencyHistory = [] }: WeeklyConsistencyOptions,
): WeeklyConsistency {
  const targetDays = normalizeTrainingFrequency(requestedTargetDays);
  const anchor = new Date(now);
  const weekStart = startOfLocalWeek(anchor);
  const weeks = trainedDaysByWeek(sessions.filter(session => session.startTime <= now));
  const daysTrainedThisWeek = weeks.get(weekStart)?.size ?? 0;
  const daysElapsedThisWeek = Math.min(7, Math.max(1, localCalendarDayOffset(weekStart, startOfLocalDay(anchor)) + 1));

  // Each historical week is evaluated against whatever target was actually in
  // effect during it (F-103), not the current target applied retroactively.
  const targetForWeek = (ws: number) => resolveTargetDaysForWeek(ws, targetDays, trainingFrequencyHistory);
  let consecutiveConsistentWeeks = 0;
  let cursor = daysTrainedThisWeek >= targetForWeek(weekStart) ? weekStart : previousLocalWeekStart(weekStart);
  for (; (weeks.get(cursor)?.size ?? 0) >= targetForWeek(cursor); cursor = previousLocalWeekStart(cursor)) {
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

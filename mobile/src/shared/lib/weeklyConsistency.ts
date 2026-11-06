import { SessionData } from '../types';
import { isCountableFocusRep } from './trainingMetrics';

const DEFAULT_TRAINING_FREQUENCY = 3;

// Local Monday when a target begins; completed weeks retain their recorded target.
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

// Stored entries are local Monday midnight instants. Map them to the nearest
// UTC Monday to recover the original calendar week without the original zone.
const UTC_MONDAY = Date.UTC(1970, 0, 5);
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
function historyWeekKey(timestamp: number) {
  return timestamp === 0 ? Number.NEGATIVE_INFINITY : UTC_MONDAY + Math.round((timestamp - UTC_MONDAY) / WEEK_MS) * WEEK_MS;
}
function localWeekKey(timestamp: number) {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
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
  const effectiveFromWeekStart = startOfLocalWeek(new Date(now));
  const nextWeek = new Date(effectiveFromWeekStart);
  nextWeek.setDate(nextWeek.getDate() + 7);
  // Supersede an old-rule change scheduled for next week as well as this week.
  const withoutSameWeekEntry = existing.filter(entry => historyWeekKey(entry.effectiveFromWeekStart) !== localWeekKey(effectiveFromWeekStart) && historyWeekKey(entry.effectiveFromWeekStart) !== localWeekKey(nextWeek.getTime()));
  return [...withoutSameWeekEntry, { effectiveFromWeekStart, targetDays: normalizeTrainingFrequency(nextTargetDays) }];
}

// Old versions scheduled changes for next Monday. Promote a matching pending
// change while it is still pending, so this week remains correct after rollover.
export function migratePendingTrainingFrequency(
  history: TrainingFrequencyHistoryEntry[] | undefined, targetDays: number | undefined, now: number = Date.now(),
): TrainingFrequencyHistoryEntry[] | undefined {
  if (!history?.length || typeof targetDays !== 'number') return history;
  const weekStart = startOfLocalWeek(new Date(now));
  const nextWeek = new Date(weekStart);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const pending = history.find(entry => historyWeekKey(entry.effectiveFromWeekStart) === localWeekKey(nextWeek.getTime()) && entry.targetDays === normalizeTrainingFrequency(targetDays));
  if (!pending) return history;
  return [...history.filter(entry => historyWeekKey(entry.effectiveFromWeekStart) !== localWeekKey(weekStart) && historyWeekKey(entry.effectiveFromWeekStart) !== localWeekKey(nextWeek.getTime())),
    { effectiveFromWeekStart: weekStart, targetDays: normalizeTrainingFrequency(targetDays) }];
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
    .filter(entry => historyWeekKey(entry.effectiveFromWeekStart) <= localWeekKey(weekStart))
    .sort((a, b) => historyWeekKey(b.effectiveFromWeekStart) - historyWeekKey(a.effectiveFromWeekStart))[0];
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
  const targetForWeek = (ws: number) => ws === weekStart ? targetDays : resolveTargetDaysForWeek(ws, targetDays, trainingFrequencyHistory);
  let consecutiveConsistentWeeks = 0;
  let cursor = daysTrainedThisWeek >= targetForWeek(weekStart) ? weekStart : previousLocalWeekStart(weekStart);
  for (; (weeks.get(cursor)?.size ?? 0) >= targetForWeek(cursor); cursor = previousLocalWeekStart(cursor)) {
    consecutiveConsistentWeeks++;
  }

  const currentWeekTarget = targetForWeek(weekStart);
  const weeklyLabel = `This week: ${daysTrainedThisWeek}/${currentWeekTarget}`;
  const consistencyRun = consecutiveConsistentWeeks >= 2
    ? `${consecutiveConsistentWeeks} weeks consistent`
    : null;

  return {
    daysTrainedThisWeek,
    daysElapsedThisWeek,
    targetDays: currentWeekTarget,
    consecutiveConsistentWeeks,
    label: consistencyRun ? `${weeklyLabel}. ${consistencyRun}` : weeklyLabel,
    compactLabel: weeklyLabel,
  };
}


export function getCalendarCommitmentHits(
  sessions: SessionData[],
  { targetDays, now = Date.now(), trainingFrequencyHistory = [] }: WeeklyConsistencyOptions,
): number {
  const currentWeek = startOfLocalWeek(new Date(now));
  const weeks = trainedDaysByWeek(sessions.filter(session => session.startTime <= now));
  let cursor = currentWeek;
  let hits = 0;
  for (let i = 0; i < 4; i++) {
    const target = cursor === currentWeek
      ? normalizeTrainingFrequency(targetDays)
      : resolveTargetDaysForWeek(cursor, normalizeTrainingFrequency(targetDays), trainingFrequencyHistory);
    if ((weeks.get(cursor)?.size ?? 0) >= target) hits++;
    cursor = previousLocalWeekStart(cursor);
  }
  return hits;
}

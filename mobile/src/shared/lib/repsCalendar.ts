import type { PlannedRep, ScheduledRep, SessionData, SessionPlanReference, UserState } from '../types';
import { addCalendarDays, dayKeyToLocalNoonDate, formatLocalDayKey, getWeekDayKeys, isValidDayKey } from './calendar';
import { filterLogSessions, getLoggableSessions, type LogDurationFilter, type LogEffortFilter, type LogFilter, type LogOutcomeFilter } from './logFilters';
import { expandScheduledRepOccurrences, getActivePlannedReps, getPlanOccurrenceCompletion, sortPlannedRepsByTime } from './plannedReps';

export type RepCalendarScope = 'day' | 'week';

/** Persisted calendar position: which date is selected and whether Day or Week scope is showing. */
export interface RepsCalendarState {
  selectedDayKey: string;
  scope: RepCalendarScope;
}

export interface RepCalendarFilters {
  type: LogFilter;
  outcome: LogOutcomeFilter;
  duration: LogDurationFilter;
  effort: LogEffortFilter;
  tags: string[];
  category: string | null;
}

export interface PlanCalendarEntry {
  kind: 'one-off' | 'recurring';
  dayKey: string;
  time?: string;
  goal: string;
  durationMinutes: number;
  mode: PlannedRep['mode'];
  depth: PlannedRep['depth'];
  category?: string;
  planReference: SessionPlanReference;
  plannedRep?: PlannedRep;
  scheduledRep?: ScheduledRep;
  completed: boolean;
  savedSession: SessionData | null;
}

export interface RepCalendarSection {
  dayKey: string;
  completedSessions: SessionData[];
  plannedEntries: PlanCalendarEntry[];
}

export interface RepCalendarMarkers {
  completed: boolean;
  /** Loggable (60s+) reps that day; drives the month heatmap. */
  completedCount: number;
  planned: boolean;
}

function comparePlanEntries(left: PlanCalendarEntry, right: PlanCalendarEntry): number {
  if (left.dayKey !== right.dayKey) return left.dayKey.localeCompare(right.dayKey);
  if (left.time === undefined && right.time !== undefined) return 1;
  if (left.time !== undefined && right.time === undefined) return -1;
  if (left.time !== right.time) return (left.time ?? '').localeCompare(right.time ?? '');
  return left.planReference.sourceId.localeCompare(right.planReference.sourceId);
}

function validateDateRange(fromDayKey: string, throughDayKey: string): void {
  if (!isValidDayKey(fromDayKey) || !isValidDayKey(throughDayKey)) {
    throw new RangeError('Calendar range must use valid local day keys.');
  }
}

function createOneOffCalendarEntry(rep: PlannedRep, sessions: SessionData[]): PlanCalendarEntry {
  const planReference: SessionPlanReference = {
    kind: 'one-off',
    sourceId: rep.id,
    occurrenceDayKey: rep.dayKey,
  };
  const completion = getPlanOccurrenceCompletion(planReference, sessions);
  return {
    kind: 'one-off',
    dayKey: rep.dayKey,
    ...(rep.time ? { time: rep.time } : {}),
    goal: rep.goal,
    durationMinutes: rep.durationMinutes,
    mode: rep.mode,
    depth: rep.depth,
    ...(rep.category ? { category: rep.category } : {}),
    planReference,
    plannedRep: rep,
    completed: completion.completed,
    savedSession: completion.sessionId ? sessions.find(session => session.id === completion.sessionId) ?? null : null,
  };
}

/** Produce dated one-off and recurring occurrences without changing either source record. */
export function getPlanCalendarEntries(
  plannedReps: PlannedRep[],
  scheduledReps: ScheduledRep[],
  sessions: SessionData[],
  fromDayKey: string,
  throughDayKey: string,
  todayDayKey: string,
): PlanCalendarEntry[] {
  validateDateRange(fromDayKey, throughDayKey);
  if (fromDayKey > throughDayKey) return [];

  const oneOffs = getActivePlannedReps(plannedReps)
    .filter(rep => rep.dayKey >= fromDayKey && rep.dayKey <= throughDayKey)
    .map(rep => createOneOffCalendarEntry(rep, sessions));

  const recurring = expandScheduledRepOccurrences(scheduledReps, fromDayKey, throughDayKey, todayDayKey)
    .map(occurrence => {
      const rep = occurrence.scheduledRep;
      const completion = getPlanOccurrenceCompletion(occurrence.planReference, sessions);
      return {
        kind: 'recurring' as const,
        dayKey: occurrence.dayKey,
        time: occurrence.time,
        goal: rep.label?.trim() ?? '',
        durationMinutes: rep.durationMinutes,
        mode: rep.mode ?? 'Moderate',
        depth: rep.depth ?? 'Deep',
        ...(rep.category ? { category: rep.category } : {}),
        planReference: occurrence.planReference,
        scheduledRep: rep,
        completed: completion.completed,
        savedSession: completion.sessionId ? sessions.find(session => session.id === completion.sessionId) ?? null : null,
      };
    });

  return [...oneOffs, ...recurring].sort(comparePlanEntries);
}

/** Return the exact date keys shown in Day or Monday-first Week scope. */
export function getRepCalendarDayKeys(selectedDayKey: string, scope: RepCalendarScope): string[] {
  if (!isValidDayKey(selectedDayKey)) throw new RangeError('Selected date must be a valid local day key.');
  return scope === 'week' ? getWeekDayKeys(selectedDayKey) : [selectedDayKey];
}

/** Completed-history filters never affect the planned agenda. */
export function buildRepCalendarSections({
  state,
  selectedDayKey,
  scope,
  filters,
  showPlanned,
  todayDayKey,
  categoryMatcher,
}: {
  state: UserState;
  selectedDayKey: string;
  scope: RepCalendarScope;
  filters: RepCalendarFilters;
  showPlanned: boolean;
  /** Bounds legacy recurring series that never stored their real start day. */
  todayDayKey: string;
  categoryMatcher?: (session: SessionData, categoryFilter: string | null) => boolean;
}): RepCalendarSection[] {
  const dayKeys = getRepCalendarDayKeys(selectedDayKey, scope);
  const firstDayKey = dayKeys[0];
  const lastDayKey = dayKeys[dayKeys.length - 1];
  const filteredHistory = filterLogSessions(
    state.sessions,
    filters.type,
    filters.outcome,
    filters.duration,
    filters.effort,
    filters.tags,
    filters.category,
    categoryMatcher,
  );
  const sessionsByDay = new Map<string, SessionData[]>();
  for (const session of filteredHistory) {
    if (!Number.isFinite(session.startTime)) continue;
    const dayKey = formatLocalDayKey(new Date(session.startTime));
    const items = sessionsByDay.get(dayKey) ?? [];
    items.push(session);
    sessionsByDay.set(dayKey, items);
  }

  const plannedByDay = new Map<string, PlanCalendarEntry[]>();
  if (showPlanned) {
    const entries = getPlanCalendarEntries(
      state.plannedReps ?? [],
      state.preferences?.scheduledReps ?? [],
      state.sessions,
      firstDayKey,
      lastDayKey,
      todayDayKey,
    ).filter(entry => !entry.completed);
    for (const entry of entries) {
      const items = plannedByDay.get(entry.dayKey) ?? [];
      items.push(entry);
      plannedByDay.set(entry.dayKey, items);
    }
  }

  return dayKeys.map(dayKey => ({
    dayKey,
    completedSessions: (sessionsByDay.get(dayKey) ?? []).sort((left, right) => right.startTime - left.startTime),
    plannedEntries: sortPlannedRepsByTime(plannedByDay.get(dayKey) ?? []),
  }));
}

/** Month dots are derived from all completed history and unresolved plan occurrences, not the active filters. */
export function getRepCalendarMarkers(
  sessions: SessionData[],
  plannedReps: PlannedRep[],
  scheduledReps: ScheduledRep[],
  fromDayKey: string,
  throughDayKey: string,
  todayDayKey: string,
): Map<string, RepCalendarMarkers> {
  validateDateRange(fromDayKey, throughDayKey);
  const markers = new Map<string, RepCalendarMarkers>();
  if (fromDayKey > throughDayKey) return markers;
  for (let dayKey = fromDayKey; dayKey <= throughDayKey; dayKey = addCalendarDays(dayKey, 1)) {
    markers.set(dayKey, { completed: false, completedCount: 0, planned: false });
  }
  for (const session of getLoggableSessions(sessions)) {
    if (!Number.isFinite(session.startTime)) continue;
    let dayKey: string;
    try {
      dayKey = formatLocalDayKey(new Date(session.startTime));
    } catch {
      continue;
    }
    const current = markers.get(dayKey);
    if (current) markers.set(dayKey, { ...current, completed: true, completedCount: current.completedCount + 1 });
  }
  for (const entry of getPlanCalendarEntries(plannedReps, scheduledReps, sessions, fromDayKey, throughDayKey, todayDayKey)) {
    const current = markers.get(entry.dayKey);
    if (!current) continue;
    markers.set(entry.dayKey, entry.completed
      ? { ...current, completed: true, completedCount: Math.max(current.completedCount, 1) }
      : { ...current, planned: true });
  }
  return markers;
}

/** The dashboard looks seven days ahead for recurrences, and considers every future one-off. */
export function getDashboardNextPlan({
  plannedReps = [],
  scheduledReps = [],
  sessions = [],
  todayDayKey,
}: {
  plannedReps?: PlannedRep[];
  scheduledReps?: ScheduledRep[];
  sessions?: SessionData[];
  todayDayKey: string;
}): PlanCalendarEntry | null {
  if (!isValidDayKey(todayDayKey)) throw new RangeError('Today must be a valid local day key.');

  const oneOffs = getActivePlannedReps(plannedReps)
    .filter(rep => rep.dayKey >= todayDayKey)
    .map(rep => createOneOffCalendarEntry(rep, sessions));
  // A weekly series only repeats every seven days, so the window must be
  // inclusive of today + 7. With six days, completing today's occurrence made
  // the series vanish from Home until the next week rolled in.
  const recurringThroughDayKey = addCalendarDays(todayDayKey, 7);
  const recurring = getPlanCalendarEntries(
    [],
    scheduledReps,
    sessions,
    todayDayKey,
    recurringThroughDayKey,
    todayDayKey,
  );

  return [...oneOffs, ...recurring]
    .filter(entry => !entry.completed)
    .sort(comparePlanEntries)[0] ?? null;
}

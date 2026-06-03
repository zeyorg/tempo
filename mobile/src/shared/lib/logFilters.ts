import { format } from 'date-fns';
import { SessionData } from '../types';
import { todayKeyFromTime } from './dateTime';
import { getRepStatus } from './trainingMetrics';

// Shared, pure filtering for the Log screen. No React, no storage — just data
// in, data out — so later filters (day, outcome, duration, effort/tag) can
// compose onto these helpers and be unit-tested in isolation.

export type LogFilter = 'all' | 'reps' | 'urges' | 'resets';
export type SessionKind = 'rep' | 'urge' | 'reset';

// --- Outcome filter (secondary tier) ----------------------------------------
// Outcome (Clean / Returned / Escaped) is a rep-level concept derived from
// getRepStatus. Non-rep sessions (urges, resets) never match a specific outcome
// filter — selecting "Clean" while Type is "Urges" or "Resets" yields an empty
// view, which is the correct and honest result.

export type LogOutcomeFilter = 'any' | 'clean' | 'returned' | 'escaped';
export type LogDurationCap = 0 | 15 | 30 | 45 | 60;

export const LOG_OUTCOME_FILTERS: LogOutcomeFilter[] = ['any', 'clean', 'returned', 'escaped'];
export const LOG_DURATION_CAPS: LogDurationCap[] = [0, 15, 30, 45, 60];

export const LOG_OUTCOME_FILTER_LABELS: Record<LogOutcomeFilter, string> = {
  any: 'Any',
  clean: 'Clean',
  returned: 'Returned',
  escaped: 'Escaped',
};

export const LOG_DURATION_CAP_LABELS: Record<LogDurationCap, string> = {
  0: 'Any',
  15: '15m',
  30: '30m',
  45: '45m',
  60: '60m',
};

export const LOG_FILTERS: LogFilter[] = ['all', 'reps', 'urges', 'resets'];

export const LOG_FILTER_LABELS: Record<LogFilter, string> = {
  all: 'All',
  reps: 'Reps',
  urges: 'Urges',
  resets: 'Resets',
};

export function formatDurationCapLabel(durationCap: LogDurationCap): string {
  if (durationCap === 0) return 'Any length';
  return `< ${durationCap}m`;
}

/**
 * Classify a session into one of the three Log categories. Emergency urge
 * practices are urges; recovery-mode sessions are resets; everything else
 * (including manual history logs and shallow/light focus blocks) is a rep.
 */
export function getSessionKind(session: SessionData): SessionKind {
  if (session.isEmergencyUrge) return 'urge';
  if (session.mode === 'Recovery') return 'reset';
  return 'rep';
}

/**
 * A live focus run under 60s does not count and stays hidden from the Log.
 * Manual logs and emergency urges are exempt: manual entries are user-authored
 * history, and urges are surfaced regardless of length since the practice
 * itself — not its duration — is the point.
 */
export function isHiddenShortRun(session: SessionData): boolean {
  return !session.isEmergencyUrge && !session.isManual && session.durationSeconds < 60;
}

/** Sessions that belong in the Log at all, newest first. */
export function getLoggableSessions(sessions: SessionData[]): SessionData[] {
  return sessions
    .filter(session => !isHiddenShortRun(session))
    .sort((a, b) => b.startTime - a.startTime);
}

/** Whether a single session belongs under the given filter. */
export function matchesLogFilter(session: SessionData, filter: LogFilter): boolean {
  if (filter === 'all') return true;
  const kind = getSessionKind(session);
  if (filter === 'reps') return kind === 'rep';
  if (filter === 'urges') return kind === 'urge';
  return kind === 'reset';
}

/**
 * Whether a session matches the given outcome filter.
 * Routes through getRepStatus as the single source of truth so the Log stays
 * consistent with Analytics. Non-rep sessions (urges, resets) never match a
 * specific outcome — only 'any' passes them through.
 */
export function matchesOutcomeFilter(session: SessionData, outcomeFilter: LogOutcomeFilter): boolean {
  if (outcomeFilter === 'any') return true;
  if (getSessionKind(session) !== 'rep') return false;
  const status = getRepStatus(session);
  if (outcomeFilter === 'clean') return status === 'completed';
  if (outcomeFilter === 'returned') return status === 'returned';
  return status === 'failed'; // 'escaped'
}

/**
 * Whether a session matches the active duration cap.
 * The cap is rep-only: urges and resets never match a specific max-duration
 * filter because "under 30m" is only meaningful for focus reps.
 */
export function matchesDurationCap(session: SessionData, durationCap: LogDurationCap): boolean {
  if (durationCap === 0) return true;
  if (getSessionKind(session) !== 'rep') return false;
  return session.durationSeconds < durationCap * 60;
}

/** Loggable sessions matching the active type, outcome, and duration filters, newest first. */
export function filterLogSessions(
  sessions: SessionData[],
  filter: LogFilter,
  outcomeFilter: LogOutcomeFilter = 'any',
  durationCap: LogDurationCap = 0,
): SessionData[] {
  return getLoggableSessions(sessions).filter(
    session =>
      matchesLogFilter(session, filter) &&
      matchesOutcomeFilter(session, outcomeFilter) &&
      matchesDurationCap(session, durationCap),
  );
}

/** Count of sub-60s live runs hidden from the Log, for the explanatory banner. */
export function getHiddenShortRunCount(sessions: SessionData[]): number {
  return sessions.filter(isHiddenShortRun).length;
}

// --- Day navigation -------------------------------------------------------
// The Log shows a rolling 7-day window: today plus the six prior calendar
// days. Day boundaries use the same local-day key the rest of the app uses
// (todayKeyFromTime), so bucketing matches "today" everywhere else and never
// drifts on UTC math.

/** How many calendar days the Log can look back over, including today. */
export const LOG_DAY_WINDOW = 7;

/** A day offset (0 = today, 1 = yesterday, …) or the combined 7-day view. */
export type LogDayView = number | 'all';

export interface LogDaySection {
  dayKey: string;
  label: string;
  sessions: SessionData[];
}

function dateFromDayKey(dayKey: string): Date {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Local YYYY-MM-DD key for the day `daysAgo` calendar days before `now`. */
export function dayKeyForOffset(daysAgo: number, now: number = Date.now()): string {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  return todayKeyFromTime(date.getTime());
}

/** The window's day keys, newest first: [today, yesterday, … 6 days ago]. */
export function logDayKeys(now: number = Date.now()): string[] {
  return Array.from({ length: LOG_DAY_WINDOW }, (_, offset) => dayKeyForOffset(offset, now));
}

/** Human label for a day key: "Today", "Yesterday", or e.g. "Mon, Jun 1". */
export function dayLabelForKey(dayKey: string, now: number = Date.now()): string {
  if (dayKey === dayKeyForOffset(0, now)) return 'Today';
  if (dayKey === dayKeyForOffset(1, now)) return 'Yesterday';
  return format(dateFromDayKey(dayKey), 'EEE, MMM d');
}

/** Loggable, type-and-outcome-filtered sessions that fall on a single local day. */
export function filterLogSessionsForDay(
  sessions: SessionData[],
  filter: LogFilter,
  dayKey: string,
  outcomeFilter: LogOutcomeFilter = 'any',
  durationCap: LogDurationCap = 0,
): SessionData[] {
  return filterLogSessions(sessions, filter, outcomeFilter, durationCap).filter(
    session => todayKeyFromTime(session.startTime) === dayKey,
  );
}

/**
 * Group loggable, type-and-outcome-filtered sessions into one section per day
 * in the window, newest day first. Sessions older than the window are excluded.
 * Empty days are kept so the "All 7 days" view can render their headers.
 */
export function groupLogSessionsByDay(
  sessions: SessionData[],
  filter: LogFilter,
  now: number = Date.now(),
  outcomeFilter: LogOutcomeFilter = 'any',
  durationCap: LogDurationCap = 0,
): LogDaySection[] {
  const filtered = filterLogSessions(sessions, filter, outcomeFilter, durationCap);
  return logDayKeys(now).map(dayKey => ({
    dayKey,
    label: dayLabelForKey(dayKey, now),
    sessions: filtered.filter(session => todayKeyFromTime(session.startTime) === dayKey),
  }));
}

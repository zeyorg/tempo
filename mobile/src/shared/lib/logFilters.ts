import { format } from 'date-fns';
import { SessionData } from '../types';
import { todayKeyFromTime } from './dateTime';

// Shared, pure filtering for the Log screen. No React, no storage — just data
// in, data out — so later filters (day, outcome, duration, effort/tag) can
// compose onto these helpers and be unit-tested in isolation.

export type LogFilter = 'all' | 'reps' | 'urges' | 'resets';
export type SessionKind = 'rep' | 'urge' | 'reset';

export const LOG_FILTERS: LogFilter[] = ['all', 'reps', 'urges', 'resets'];

export const LOG_FILTER_LABELS: Record<LogFilter, string> = {
  all: 'All',
  reps: 'Reps',
  urges: 'Urges',
  resets: 'Resets',
};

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

/** Loggable sessions matching the active filter, newest first. */
export function filterLogSessions(sessions: SessionData[], filter: LogFilter): SessionData[] {
  return getLoggableSessions(sessions).filter(session => matchesLogFilter(session, filter));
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

/** Loggable, type-filtered sessions that fall on a single local day. */
export function filterLogSessionsForDay(
  sessions: SessionData[],
  filter: LogFilter,
  dayKey: string,
): SessionData[] {
  return filterLogSessions(sessions, filter).filter(session => todayKeyFromTime(session.startTime) === dayKey);
}

/**
 * Group loggable, type-filtered sessions into one section per day in the
 * window, newest day first. Sessions older than the window are excluded.
 * Empty days are kept so the "All 7 days" view can render their headers.
 */
export function groupLogSessionsByDay(
  sessions: SessionData[],
  filter: LogFilter,
  now: number = Date.now(),
): LogDaySection[] {
  const filtered = filterLogSessions(sessions, filter);
  return logDayKeys(now).map(dayKey => ({
    dayKey,
    label: dayLabelForKey(dayKey, now),
    sessions: filtered.filter(session => todayKeyFromTime(session.startTime) === dayKey),
  }));
}

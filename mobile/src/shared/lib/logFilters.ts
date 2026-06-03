import { SessionData } from '../types';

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

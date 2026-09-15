import { format } from 'date-fns';
import { ReflectionTag, SessionData } from '../types';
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
export type LogDurationFilter = 'any' | 'under15' | '15to30' | '30to60' | '60plus';
export type LogEffortFilter = 'any' | 'shallow' | 'light' | 'moderate' | 'deep';

export const LOG_OUTCOME_FILTERS: LogOutcomeFilter[] = ['any', 'clean', 'returned', 'escaped'];
export const LOG_DURATION_FILTERS: LogDurationFilter[] = ['any', 'under15', '15to30', '30to60', '60plus'];
export const LOG_EFFORT_FILTERS: LogEffortFilter[] = ['any', 'shallow', 'light', 'moderate', 'deep'];

export const LOG_OUTCOME_FILTER_LABELS: Record<LogOutcomeFilter, string> = {
  any: 'Any',
  clean: 'Clean',
  returned: 'Returned',
  escaped: 'Escaped',
};

export const LOG_DURATION_FILTER_LABELS: Record<LogDurationFilter, string> = {
  any: 'Any',
  under15: '<15m',
  '15to30': '15-30m',
  '30to60': '30-60m',
  '60plus': '60m+',
};

export const LOG_EFFORT_FILTER_LABELS: Record<LogEffortFilter, string> = {
  any: 'Any',
  shallow: 'Shallow',
  light: 'Light',
  moderate: 'Moderate',
  deep: 'Deep',
};

export const LOG_FILTERS: LogFilter[] = ['all', 'reps', 'urges', 'resets'];

export const LOG_FILTER_LABELS: Record<LogFilter, string> = {
  all: 'All',
  reps: 'Reps',
  urges: 'Urges',
  resets: 'Resets',
};

export interface DurationBounds {
  minDurationSeconds: number | null;
  maxDurationSeconds: number | null;
}

export function getDurationBounds(durationFilter: LogDurationFilter): DurationBounds {
  if (durationFilter === 'under15') return { minDurationSeconds: null, maxDurationSeconds: 15 * 60 };
  if (durationFilter === '15to30') return { minDurationSeconds: 15 * 60, maxDurationSeconds: 30 * 60 };
  if (durationFilter === '30to60') return { minDurationSeconds: 30 * 60, maxDurationSeconds: 60 * 60 };
  if (durationFilter === '60plus') return { minDurationSeconds: 60 * 60, maxDurationSeconds: null };
  return { minDurationSeconds: null, maxDurationSeconds: null };
}

export function formatDurationFilterLabel(durationFilter: LogDurationFilter): string {
  if (durationFilter === 'any') return 'Any length';
  if (durationFilter === 'under15') return '< 15m';
  if (durationFilter === '15to30') return '15-30m';
  if (durationFilter === '30to60') return '30-60m';
  return '60m+';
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
 * Whether a session matches the active duration filter.
 * Duration is rep-only: urges and resets never match a specific rep-length
 * filter because the duration buckets are only meaningful for focus reps.
 */
export function matchesDurationFilter(session: SessionData, durationFilter: LogDurationFilter): boolean {
  if (durationFilter === 'any') return true;
  if (getSessionKind(session) !== 'rep') return false;
  const { minDurationSeconds, maxDurationSeconds } = getDurationBounds(durationFilter);
  if (minDurationSeconds !== null && session.durationSeconds < minDurationSeconds) return false;
  if (maxDurationSeconds !== null && session.durationSeconds >= maxDurationSeconds) return false;
  return true;
}

/**
 * Maps the stored (mode, depth) pair to a user-facing effort stop.
 * Mirrors INTENSITY_STOPS in PlanSessionScreen — kept here as the single
 * source of truth so the Log and any future surface classify effort identically.
 *   Shallow  = (Light, Shallow)
 *   Light    = (Light, Deep)
 *   Moderate = (Moderate, Deep)
 *   Deep     = (Intense, Deep)
 * Returns null for Recovery and any unrecognised combination.
 */
export function getEffortStop(session: SessionData): Exclude<LogEffortFilter, 'any'> | null {
  if (session.mode === 'Light' && session.depth === 'Shallow') return 'shallow';
  if (session.mode === 'Light' && session.depth === 'Deep') return 'light';
  if (session.mode === 'Moderate') return 'moderate';
  if (session.mode === 'Intense') return 'deep';
  return null;
}

/**
 * Whether a session matches the active effort filter.
 * Effort is rep-only: urges and resets never match a specific effort stop.
 */
export function matchesEffortFilter(session: SessionData, effortFilter: LogEffortFilter): boolean {
  if (effortFilter === 'any') return true;
  if (getSessionKind(session) !== 'rep') return false;
  return getEffortStop(session) === effortFilter;
}

/**
 * Whether a session carries any of the selected tags.
 * An empty tag list means "no tag filter active" — all sessions pass.
 * Sessions with no reflectionTags are excluded when any tag is selected.
 */
export function matchesTagFilter(session: SessionData, tags: ReflectionTag[]): boolean {
  if (tags.length === 0) return true;
  if (!session.reflectionTags || session.reflectionTags.length === 0) return false;
  return tags.some(tag => session.reflectionTags!.includes(tag));
}

/** Loggable sessions matching all active filters, newest first. */
export function filterLogSessions(
  sessions: SessionData[],
  filter: LogFilter,
  outcomeFilter: LogOutcomeFilter = 'any',
  durationFilter: LogDurationFilter = 'any',
  effortFilter: LogEffortFilter = 'any',
  tagFilter: ReflectionTag[] = [],
  categoryFilter: string | null = null,
  categoryMatcher?: (session: SessionData, categoryFilter: string | null) => boolean,
): SessionData[] {
  const matchesCategory = categoryMatcher ?? (() => true);
  return getLoggableSessions(sessions).filter(
    session =>
      matchesLogFilter(session, filter) &&
      matchesOutcomeFilter(session, outcomeFilter) &&
      matchesDurationFilter(session, durationFilter) &&
      matchesEffortFilter(session, effortFilter) &&
      matchesTagFilter(session, tagFilter) &&
      matchesCategory(session, categoryFilter),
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

/**
 * Whether a pinned day may step further in `deltaDays`' direction (F-112).
 * Going older (`deltaDays > 0`) is blocked once the step would pass the
 * user's actual earliest session day -- without this floor, "older" walks
 * an unbroken string of guaranteed-empty days forever. Going newer
 * (`deltaDays < 0`) is blocked once the step would move into the future --
 * a pinned day's offset only goes negative if something upstream ever pins
 * a future date, and a negative offset never re-enters the in-window range
 * that would otherwise unpin it.
 */
export function canStepPinnedDay(deltaDays: number, steppedOffset: number, earliestSessionOffset: number): boolean {
  if (deltaDays > 0 && steppedOffset > earliestSessionOffset) return false;
  if (deltaDays < 0 && steppedOffset < 0) return false;
  return true;
}

/**
 * Functional updaters for the in-window day view (F-113). Passing these
 * directly to `setDayView` (rather than a plain computed value closed over a
 * render-scoped `offset`) means two taps queued in the same render/commit
 * batch each see the other's result and move one day each, instead of both
 * reading the same stale value and silently collapsing into one day of
 * movement.
 */
export function stepDayViewOlder(prev: LogDayView): number {
  const current = typeof prev === 'number' ? prev : 0;
  return Math.min(LOG_DAY_WINDOW - 1, current + 1);
}

export function stepDayViewNewer(prev: LogDayView): number {
  const current = typeof prev === 'number' ? prev : 0;
  return Math.max(0, current - 1);
}

/** Human label for a day key: "Today", "Yesterday", or e.g. "Mon, Jun 1". */
export function dayLabelForKey(dayKey: string, now: number = Date.now()): string {
  if (dayKey === dayKeyForOffset(0, now)) return 'Today';
  if (dayKey === dayKeyForOffset(1, now)) return 'Yesterday';
  return format(dateFromDayKey(dayKey), 'EEE, MMM d');
}

/** Loggable, fully-filtered sessions that fall on a single local day. */
export function filterLogSessionsForDay(
  sessions: SessionData[],
  filter: LogFilter,
  dayKey: string,
  outcomeFilter: LogOutcomeFilter = 'any',
  durationFilter: LogDurationFilter = 'any',
  effortFilter: LogEffortFilter = 'any',
  tagFilter: ReflectionTag[] = [],
  categoryFilter: string | null = null,
  categoryMatcher?: (session: SessionData, categoryFilter: string | null) => boolean,
): SessionData[] {
  return filterLogSessions(sessions, filter, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher).filter(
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
  durationFilter: LogDurationFilter = 'any',
  effortFilter: LogEffortFilter = 'any',
  tagFilter: ReflectionTag[] = [],
  categoryFilter: string | null = null,
  categoryMatcher?: (session: SessionData, categoryFilter: string | null) => boolean,
): LogDaySection[] {
  const filtered = filterLogSessions(sessions, filter, outcomeFilter, durationFilter, effortFilter, tagFilter, categoryFilter, categoryMatcher);
  return logDayKeys(now).map(dayKey => ({
    dayKey,
    label: dayLabelForKey(dayKey, now),
    sessions: filtered.filter(session => todayKeyFromTime(session.startTime) === dayKey),
  }));
}

import { EscapeRoute, PauseBlock, RepOutcome, SessionData } from '../types';
import { getActualEscapeRoutes } from './escapeRoutes';

export type FocusRepStatus = 'completed' | 'returned' | 'failed' | 'recovery';
export type ReviewDisclosureLevel = 'simple' | 'partial' | 'full';

export const MIN_COUNTABLE_FOCUS_REP_SECONDS = 60;

export interface ReviewDisclosure {
  level: ReviewDisclosureLevel;
  liveFocusReps: number;
  showPatternHints: boolean;
  showFullAnalytics: boolean;
}

export function getUrgeCount(session: SessionData): number {
  return session.pauses?.filter(p => p.type === 'urge').length || 0;
}

export function getValidPauseCount(session: SessionData): number {
  return session.pauses?.filter(p => p.type === 'valid').length || 0;
}

// The literal last pause block isn't necessarily an urge (a valid break can
// follow the final urge), so this searches backward for the most recent urge
// that actually carries a live-tagged category.
export function getLastCategorizedUrge(session: SessionData): PauseBlock | null {
  const pauses = session.pauses;
  if (!pauses) return null;
  for (let i = pauses.length - 1; i >= 0; i--) {
    const pause = pauses[i];
    if (pause.type === 'urge' && pause.category) return pause;
  }
  return null;
}

export function isCountableFocusRep(session: SessionData): boolean {
  return !session.isEmergencyUrge &&
    session.mode !== 'Recovery' &&
    session.durationSeconds >= MIN_COUNTABLE_FOCUS_REP_SECONDS;
}

/** A live, countable rep that can complete a plan or scheduled occurrence. */
export function isEligibleCompletionSession(session: SessionData): boolean {
  return !session.isManual &&
    !session.recoveredFromStaleRep &&
    isCountableFocusRep(session);
}

/** One rule for "Clean": a countable rep that completed with no urges or escape routes.
 *  A valid manual pause does not block Clean here, matching Rate, Log, and the rating
 *  eligibility rule (see canSaveAsClean; TEM-318). */
export function isCleanRep(session: SessionData): boolean {
  return (
    isCountableFocusRep(session) &&
    getRepStatus(session) === 'completed' &&
    canSaveAsClean(getUrgeCount(session), getActualEscapeRoutes(session).length)
  );
}

export function getSessionEscapeRoute(session: SessionData): Exclude<EscapeRoute, 'None'> | null {
  return getActualEscapeRoutes(session)[0] || null;
}

export function getFirstUrgeMinute(session: SessionData): number | null {
  const firstUrge = session.pauses?.find(p => p.type === 'urge');
  if (!firstUrge) return null;

  if (typeof firstUrge.pausedAtElapsedSeconds === 'number') {
    return Math.max(1, Math.ceil(firstUrge.pausedAtElapsedSeconds / 60));
  }

  return Math.max(1, Math.ceil((firstUrge.startTime - session.startTime) / 60000));
}

// Shared by hasMeaningfulReturn and the timer's own live "return banked"
// indicator (TimerScreen.tsx) so the two can never disagree about how long a
// post-urge return must last to count as a comeback.
export function getMinimumReturnSeconds(targetSeconds: number): number {
  return Math.min(5 * 60, Math.max(90, targetSeconds * 0.2));
}

// Legacy sessions always scored the wall-clock span from the urge, so keep it as the fallback.
export function getUrgeComebackSeconds(urge: PauseBlock, rep: { durationSeconds?: number; endTime?: number }): number {
  if (typeof urge.returnedToFocusAtElapsedSeconds === 'number' && typeof rep.durationSeconds === 'number') {
    return Math.max(0, rep.durationSeconds - urge.returnedToFocusAtElapsedSeconds);
  }
  return Math.max(0, (rep.endTime || 0) - urge.startTime) / 1000;
}

// The rep's longest recorded return in seconds, or null when no urge has a recorded return.
export function getLongestComebackSeconds(session: SessionData): number | null {
  const returned = (session.pauses || []).filter(p => p.type === 'urge' && typeof p.returnedToFocusAtElapsedSeconds === 'number');
  if (returned.length === 0) return null;
  return Math.max(...returned.map(urge => getUrgeComebackSeconds(urge, session)));
}

// A Returned rep can have no recorded return or one under the minimum, so its copy says "finished", not a "needs" that contradicts Returned.
export function getRateComebackLine(session: SessionData): string {
  const savedAsReturned = getRepStatus(session) === 'returned';
  const longest = getLongestComebackSeconds(session);
  if (longest === null) return savedAsReturned ? 'Finished without a recorded return' : 'No return recorded';
  // X floors to a tenth of a minute, so for whole-minute targets it never reads as meeting the minimum before the rep does.
  const back = (Math.floor(longest / 6) / 10).toFixed(1);
  const estimate = session.recoveredFromStaleRep ? ' (estimated)' : '';
  const minimumSeconds = getMinimumReturnSeconds((session.targetDurationMinutes || 0) * 60);
  if (savedAsReturned && longest < minimumSeconds) return `Finished · back on task ${back} min${estimate}`;
  const neededMinutes = minimumSeconds / 60;
  // shortcut: Y rounds to a tenth of a minute (exact for whole-minute plans), upgrade to whole seconds if a target can be fractional.
  const needed = Number.isInteger(neededMinutes) ? String(neededMinutes) : neededMinutes.toFixed(1);
  return `Back on task ${back} min${estimate} · needs ${needed} min`;
}

// Analytics, the live timer and legacy status keep this rule (see hasRateReturn).
export function hasMeaningfulReturn(session: SessionData): boolean {
  return hasReturnAtMinimum(session, true);
}

// R2-Q57: the rule for a rep being rated or edited now. An urge counts only by its recorded return,
// except for recovered reps and legacy sessions (no stored outcome), which keep the wall-clock fallback.
export function hasRateReturn(session: SessionData, legacy = false): boolean {
  return hasReturnAtMinimum(session, legacy || session.recoveredFromStaleRep === true);
}

function hasRecordedReturn(urge: PauseBlock): boolean {
  return typeof urge.returnedToFocusAtElapsedSeconds === 'number';
}

function hasReturnAtMinimum(session: SessionData, wallClockFallback: boolean): boolean {
  const urges = session.pauses?.filter(p => p.type === 'urge') || [];
  if (urges.length === 0) return false;

  const targetSeconds = (session.targetDurationMinutes || 0) * 60;
  const minimumReturnSeconds = getMinimumReturnSeconds(targetSeconds);

  // Reaching the full target is itself proof of the comeback — you returned and
  // finished the block. Without this, a late urge (e.g. minute 27 of a 30-min
  // rep) leaves too little post-return time and scores a completed rep as failed.
  const reachedTarget = targetSeconds > 0 && (session.durationSeconds || 0) >= targetSeconds;
  // R2-Q57: without the wall-clock fallback, that proof needs a recorded return.
  if (reachedTarget && (wallClockFallback || urges.some(hasRecordedReturn))) return true;

  // Any one urge's return is sufficient — a rep with an earlier banked return
  // and a later still-banking one already counts (F-147: this must agree with
  // TimerScreen's live returnBank indicator, which also checks every return).
  return urges.some(urge =>
    (wallClockFallback || hasRecordedReturn(urge)) && getUrgeComebackSeconds(urge, session) >= minimumReturnSeconds);
}

// Clean means no urge and no named escape route (TEM-318). Rate and Log's edit share this rule.
export function canSaveAsClean(urgeCount: number, escapeRouteCount: number): boolean {
  return urgeCount === 0 && escapeRouteCount === 0;
}

// Rate selects Clean only while the rule allows it and no blocker edit (a recovered-rep urge change
// or an escape-route toggle) has retired the Clean default; only the user's own Clean tap clears it.
export function canSelectClean(urgeCount: number, escapeRouteCount: number, cleanRetired: boolean): boolean {
  return canSaveAsClean(urgeCount, escapeRouteCount) && !cleanRetired;
}

// Save-time backstop for Clean (TEM-318). A refused Clean takes the caller's fallback (refusedCleanFallback).
export function guardCleanOutcome(
  requested: RepOutcome | undefined,
  rep: SessionData,
  fallbackOutcome: RepOutcome | undefined,
): RepOutcome | undefined {
  if (requested !== 'completed' || canSaveAsClean(getUrgeCount(rep), getActualEscapeRoutes(rep).length)) return requested;
  return fallbackOutcome;
}

// A refused Clean with no stored outcome to keep: Returned only with a real return, else Escaped.
export function refusedCleanOutcome(rep: SessionData, legacy = false): RepOutcome {
  return hasRateReturn(rep, legacy) ? 'returned' : 'failed';
}

// The fallback for a refused Clean: a stored outcome that is not Clean (the Finish grant's Returned,
// or Escaped) is kept; otherwise the real-return rule. Clean itself is never kept.
export function refusedCleanFallback(storedOutcome: RepOutcome | undefined, rep: SessionData, legacy = false): RepOutcome {
  return storedOutcome && storedOutcome !== 'completed' ? storedOutcome : refusedCleanOutcome(rep, legacy);
}

function getEscapeRouteCounts(sessions: SessionData[]) {
  return sessions.reduce<Record<string, number>>((counts, session) => {
    for (const route of getActualEscapeRoutes(session)) {
      counts[route] = (counts[route] || 0) + 1;
    }
    return counts;
  }, {});
}

function getTopEscapeRoute(sessions: SessionData[]): string | null {
  const counts = getEscapeRouteCounts(sessions);
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top?.[0] || null;
}

export function getRepStatus(session: SessionData): FocusRepStatus {
  if (session.mode === 'Recovery') return 'recovery';

  // An explicit outcome always wins. `unloggedEscape` only records *what* pulled
  // the user away; naming a route (e.g. Phone) while rating a rep Clean must not
  // silently turn that rep into an escape.
  //
  // 'returned' is trusted as-is, not re-derived: every save path (manual pick,
  // or the deliberate Finish-rep/"I'm done early" preset) already validates or
  // deliberately grants it — re-checking hasMeaningfulReturn() here let the same
  // session read "Returned" at save time and "Escaped" everywhere else (F-003).
  if (session.outcome === 'returned') return 'returned';
  if (session.outcome === 'failed') return 'failed';
  if (session.outcome === 'completed') return 'completed';

  // Legacy fallback: sessions saved before explicit outcome existed used
  // unloggedEscape as their only failure signal.
  if (session.unloggedEscape && session.unloggedEscape !== 'No') return 'failed';

  // Legacy path: old sessions saved before explicit outcome was introduced.
  // All sessions created by the current app have outcome set above, so this
  // only runs against historical data.
  const actualMinutes = (session.durationSeconds || 0) / 60;
  const targetMinutes = session.targetDurationMinutes || actualMinutes;
  const completionRatio = targetMinutes > 0 ? actualMinutes / targetMinutes : 1;
  const urgeCount = getUrgeCount(session);
  const markedFailed =
    session.earlyEndReason === 'Distracted' ||
    session.rating?.focus === 'Poor' ||
    session.rating?.distraction === 'High';

  if (urgeCount > 0 && actualMinutes >= 1 && !markedFailed && hasMeaningfulReturn(session)) {
    return 'returned';
  }

  if (completionRatio >= 0.9 && !markedFailed) {
    return 'completed';
  }

  return 'failed';
}

export function getFocusRepMetrics(sessions: SessionData[]) {
  const focusSessions = sessions.filter(isCountableFocusRep);
  const liveFocusSessions = focusSessions.filter(session => !session.isManual);
  const manualFocusSessions = focusSessions.filter(session => session.isManual);
  const completedReps = focusSessions.filter(session => getRepStatus(session) === 'completed').length;
  const returnedReps = focusSessions.filter(session => getRepStatus(session) === 'returned').length;
  const failedReps = focusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const urgesHandled = focusSessions.reduce((sum, session) => sum + getUrgeCount(session), 0);
  // Clean also requires the rep to have actually completed (F-021) -- otherwise an
  // explicitly Escaped/failed rep with no urges or pauses could still count toward
  // "clean" progression here while Log and Personal Records (which already require
  // getRepStatus === 'completed') say it was not Clean.
  const cleanReps = focusSessions.filter(isCleanRep);
  const longestCleanRep = cleanReps.reduce((best, session) => Math.max(best, Math.floor(session.durationSeconds / 60)), 0);
  const firstUrgeOffsets = focusSessions
    .map(getFirstUrgeMinute)
    .filter((value): value is number => value !== null);

  const averageFirstUrgeMinute = firstUrgeOffsets.length
    ? Math.round(firstUrgeOffsets.reduce((sum, value) => sum + value, 0) / firstUrgeOffsets.length)
    : null;
  const latestFirstUrgeMinute = [...focusSessions]
    .sort((a, b) => b.startTime - a.startTime)
    .map(getFirstUrgeMinute)
    .find((value): value is number => value !== null) || null;
  const unloggedEscapeCount = focusSessions.filter(session => getActualEscapeRoutes(session).length > 0).length;
  const emergencyUrges = sessions.filter(session => session.isEmergencyUrge).length;

  return {
    totalReps: focusSessions.length,
    completedReps,
    returnedReps,
    failedReps,
    urgesHandled,
    longestCleanRep,
    averageFirstUrgeMinute,
    latestFirstUrgeMinute,
    successfulReturns: returnedReps,
    mainEscapeRoute: getTopEscapeRoute(focusSessions),
    unloggedEscapeCount,
    emergencyUrges,
    liveFocusReps: liveFocusSessions.length,
    manualFocusReps: manualFocusSessions.length,
  };
}

export interface LifetimeTotals {
  totalReps: number;
  totalFocusSeconds: number;
  longestStreak: number;
}

// Local day index (days since epoch in the device's timezone) for streak math.
function localDayIndex(timestamp: number): number {
  const d = new Date(timestamp);
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000);
}

// Lifetime career totals for the YOU screen's totals strip. Longest streak is the
// longest run of consecutive calendar days with at least one countable focus rep.
export function getLifetimeTotals(sessions: SessionData[]): LifetimeTotals {
  const focusSessions = sessions.filter(isCountableFocusRep);
  const totalFocusSeconds = focusSessions.reduce((sum, session) => sum + (session.durationSeconds || 0), 0);

  const activeDays = [...new Set(focusSessions.map(session => localDayIndex(session.startTime)))].sort((a, b) => a - b);
  let longestStreak = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of activeDays) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    if (run > longestStreak) longestStreak = run;
    previous = day;
  }

  return {
    totalReps: focusSessions.length,
    totalFocusSeconds,
    longestStreak,
  };
}

export function getReviewDisclosure(metrics: ReturnType<typeof getFocusRepMetrics>): ReviewDisclosure {
  const liveFocusReps = metrics.liveFocusReps ?? metrics.totalReps;
  const level: ReviewDisclosureLevel = liveFocusReps >= 5 ? 'full' : liveFocusReps >= 3 ? 'partial' : 'simple';

  return {
    level,
    liveFocusReps,
    showPatternHints: level === 'partial' || level === 'full',
    showFullAnalytics: level === 'full',
  };
}

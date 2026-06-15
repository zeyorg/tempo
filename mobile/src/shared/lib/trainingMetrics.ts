import { EscapeRoute, SessionData } from '../types';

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

export function isCountableFocusRep(session: SessionData): boolean {
  return !session.isEmergencyUrge &&
    session.mode !== 'Recovery' &&
    session.durationSeconds >= MIN_COUNTABLE_FOCUS_REP_SECONDS;
}

export function getSessionEscapeRoute(session: SessionData): Exclude<EscapeRoute, 'None'> | null {
  const route = session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
    ? session.actualEscapeRoute
    : session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None'
      ? session.predictedEscapeRoute
      : null;

  return route as Exclude<EscapeRoute, 'None'> | null;
}

export function getFirstUrgeMinute(session: SessionData): number | null {
  const firstUrge = session.pauses?.find(p => p.type === 'urge');
  if (!firstUrge) return null;

  if (typeof firstUrge.pausedAtElapsedSeconds === 'number') {
    return Math.max(1, Math.ceil(firstUrge.pausedAtElapsedSeconds / 60));
  }

  return Math.max(1, Math.ceil((firstUrge.startTime - session.startTime) / 60000));
}

export function hasMeaningfulReturn(session: SessionData): boolean {
  const firstUrge = session.pauses?.find(p => p.type === 'urge');
  if (!firstUrge) return false;

  const targetSeconds = (session.targetDurationMinutes || 0) * 60;
  const minimumReturnSeconds = Math.min(5 * 60, Math.max(90, targetSeconds * 0.2));

  // Reaching the full target is itself proof of the comeback — you returned and
  // finished the block. Without this, a late urge (e.g. minute 27 of a 30-min
  // rep) leaves too little post-return time and scores a completed rep as failed.
  const reachedTarget = targetSeconds > 0 && (session.durationSeconds || 0) >= targetSeconds;
  if (reachedTarget) return true;

  if (
    typeof firstUrge.returnedToFocusAtElapsedSeconds === 'number' &&
    typeof session.durationSeconds === 'number'
  ) {
    return Math.max(0, session.durationSeconds - firstUrge.returnedToFocusAtElapsedSeconds) >= minimumReturnSeconds;
  }

  const postUrgeSeconds = Math.max(0, (session.endTime || 0) - firstUrge.startTime) / 1000;

  return postUrgeSeconds >= minimumReturnSeconds;
}

function getEscapeRouteCounts(sessions: SessionData[]) {
  return sessions.reduce<Record<string, number>>((counts, session) => {
    const route = getSessionEscapeRoute(session);

    if (route) counts[route] = (counts[route] || 0) + 1;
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
  if (session.unloggedEscape && session.unloggedEscape !== 'No') return 'failed';
  if (session.outcome === 'returned') return hasMeaningfulReturn(session) ? 'returned' : 'failed';
  if (session.outcome === 'failed') return 'failed';
  if (session.outcome === 'completed') return 'completed';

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
  const cleanReps = focusSessions.filter(session => getUrgeCount(session) === 0 && getValidPauseCount(session) === 0);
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
  const predictedSessions = focusSessions.filter(session => session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None');
  const predictionMatches = predictedSessions.filter(session => session.actualEscapeRoute && session.actualEscapeRoute === session.predictedEscapeRoute).length;
  const unloggedEscapeCount = focusSessions.filter(session => session.actualEscapeRoute && session.actualEscapeRoute !== 'None').length;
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
    predictionMatches,
    predictedSessions: predictedSessions.length,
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

import type { ParkedThought, PauseBlock, SessionData } from '../types';
import { getMinimumReturnSeconds } from './trainingMetrics';

// How old a persisted in-progress rep/reset can be before a cold relaunch
// refuses to silently resume it (TEM-251). Chosen as a generous, obviously-
// abandoned threshold -- a rep genuinely running this long has long since
// crossed its target + wrap-up nudge, so resuming it would just be
// re-presenting a session nobody is coming back to. Product-tunable; not
// derived from any other constant.
export const STALE_REP_MAX_AGE_MS = 10 * 60 * 60 * 1000; // 10 hours

// Mirrors the Live Activity's own trick (virtualStartDate = now - elapsed):
// wall-clock time keeps advancing while JS timers are suspended (backgrounded
// or killed), so elapsed is always recomputed from timestamps, never from a
// counter that stopped ticking. accumulatedMs banks every finished running
// segment; runStartMs is the wall-clock start of the segment still in
// progress, or null while paused/urge-surfing.
export function recomputeResumedElapsedSeconds({
  accumulatedMs,
  runStartMs,
  now,
}: {
  accumulatedMs: number;
  runStartMs: number | null;
  now: number;
}): number {
  const runningMs = runStartMs !== null ? Math.max(0, now - runStartMs) : 0;
  return Math.floor((accumulatedMs + runningMs) / 1000);
}

// Merges a late-arriving Live Activity ID into the LATEST timer snapshot
// (TEM-254). Live Activity startup is async: by the time it resolves the user
// may have paused, started an urge surf, parked a thought, or edited the
// target. Persisting a snapshot captured when startup began would roll those
// newer changes back, so the resolved ID is the only field that may change.
export function mergeLiveActivityId<T extends { liveActivityId: string | null }>(
  snapshot: T,
  liveActivityId: string | null,
): T {
  return { ...snapshot, liveActivityId };
}

export function isSessionTooStaleToResume({
  sessionStartTime,
  now,
  maxAgeMs = STALE_REP_MAX_AGE_MS,
}: {
  sessionStartTime: number;
  now: number;
  maxAgeMs?: number;
}): boolean {
  return now - sessionStartTime > maxAgeMs;
}

// Everything needed to resume a rep/reset into TimerScreen's own state
// machine after a cold relaunch -- a superset of what AppRoot's `activeSession`
// already tracks (which only reflects state as of the last finish/leave/cancel)
// plus the live, in-progress fields TimerScreen otherwise keeps to itself.
export interface PersistedActiveRep {
  version: 1;
  screen: 'timer' | 'rate';
  sessionConfig: Partial<SessionData>;
  repState: 'running' | 'paused' | 'urge';
  accumulatedMs: number;
  runStartMs: number | null;
  pauses: PauseBlock[];
  pauseStart: number | null;
  parkedThoughts: ParkedThought[];
  targetMinutes: number;
  liveActivityId: string | null;
  savedAt: number;
}

/**
 * Calculates only time that was durably recorded before the app stopped.
 * Running snapshots may include the active segment through `savedAt`; paused
 * and urge snapshots use banked time only. The abandoned wall-clock gap after
 * `savedAt` is deliberately excluded.
 */
export function getReliableRecoveryElapsedSeconds(snapshot: PersistedActiveRep): number {
  const runningSegmentMs =
    snapshot.repState === 'running' && snapshot.runStartMs !== null
      ? Math.max(0, snapshot.savedAt - snapshot.runStartMs)
      : 0;
  return Math.floor((snapshot.accumulatedMs + runningSegmentMs) / 1000);
}

export function buildRecoveredManualSession(snapshot: PersistedActiveRep): Partial<SessionData> {
  const durationSeconds = getReliableRecoveryElapsedSeconds(snapshot);
  const startTime = snapshot.sessionConfig.startTime ?? snapshot.savedAt - durationSeconds * 1000;
  return {
    ...snapshot.sessionConfig,
    startTime,
    endTime: startTime + durationSeconds * 1000,
    durationSeconds,
    targetDurationMinutes: snapshot.targetMinutes || undefined,
    pauses: snapshot.pauses,
    parkedThoughts: snapshot.parkedThoughts,
    isManual: true,
    recoveredFromStaleRep: true,
  };
}

/** Adds the minimum honest return timing needed to evaluate a recalled Returned outcome. */
export function buildRecoveredReturnPauses(
  pauses: PauseBlock[],
  durationSeconds: number,
  targetDurationMinutes: number,
  sessionStartTime?: number,
): PauseBlock[] {
  const latestMeaningfulReturnAt = Math.max(
    0,
    durationSeconds - getMinimumReturnSeconds(targetDurationMinutes * 60),
  );
  let firstUrgeMarked = false;
  return pauses.map(pause => {
    if (pause.type !== 'urge' || firstUrgeMarked) return pause;
    firstUrgeMarked = true;
    const urgeAtSeconds = pause.pausedAtElapsedSeconds ?? (
      sessionStartTime === undefined ? 0 : Math.max(0, (pause.startTime - sessionStartTime) / 1000)
    );
    const returnAtSeconds = Math.max(urgeAtSeconds, latestMeaningfulReturnAt);
    return typeof pause.returnedToFocusAtElapsedSeconds === 'number'
      ? pause
      : { ...pause, returnedToFocusAtElapsedSeconds: returnAtSeconds };
  });
}

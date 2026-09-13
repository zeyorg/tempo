import type { ParkedThought, PauseBlock, SessionData } from '../types';
import { getMinimumReturnSeconds } from './trainingMetrics';
// Type-only: erased at transpile time (this codebase's test runner uses
// ts.transpileModule per-file), so this never actually imports/requires
// TimerScreen.tsx's React component code at runtime -- no circular
// dependency, even though TimerScreen.tsx itself imports from this file.
import type { TimerProgressSnapshot, TimerResumeState } from '../../screens/TimerScreen';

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
  // Scheduled OS notification id for the idle wrap-up nudge -- without this,
  // cold-resume has no way to cancel the still-live request before scheduling
  // its replacement (F-038), and stale-rep discard/review has no way to
  // cancel it at all (F-136).
  idleNudgeId: string | null;
  // "At most once per rep" is a durable-rep guarantee, not a per-mount one --
  // without persisting it, a resumed rep can show the leave-mirror prompt
  // again after it already fired once (F-042).
  leaveMirrorShown: boolean;
  // Wall-clock time an unlocked background departure began, while still
  // unresolved. Without this, a process kill during that window loses the
  // only evidence needed to reconcile the away interval on resume (F-039).
  leaveStart: number | null;
  // The escape-route category chosen mid-urge-surf, before Return commits it
  // into a PauseBlock -- without this, force-quitting during an urge surf
  // loses the category the user already picked (F-043).
  selectedCategory: string | null;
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

// A lock-screen Live Activity action (Resume/Pause/"I want to escape")
// carries its own wall-clock time -- see LiveActivity.swift's
// pendingActionAtMsKey (F-001).
export interface PendingLiveActivityAction {
  action: string;
  atMs: number;
}

/**
 * Resolves a cold-relaunch resume against a native lock-screen action tapped
 * while JS was fully dead (F-001). Using relaunch time as the elapsed cutoff
 * instead of the action's own timestamp would either credit focus time past
 * a native Pause/urge tap, or (for a native Resume) silently lose every
 * second between the tap and relaunch, since nothing else remembers it
 * happened.
 */
export function resolveResumedTimerState({
  repState,
  accumulatedMs,
  runStartMs,
  pauseStart,
  pendingAction,
  now,
}: {
  repState: PersistedActiveRep['repState'];
  accumulatedMs: number;
  runStartMs: number | null;
  pauseStart: number | null;
  pendingAction: PendingLiveActivityAction | null;
  now: number;
}): {
  resumedRepState: PersistedActiveRep['repState'];
  resumedElapsedSeconds: number;
  resumedRunStartMs: number | null;
  resumedPauseStart: number | null;
} {
  // Clamped so a corrupt/future-skewed native timestamp can never manufacture
  // negative elapsed time or a running segment that starts after relaunch.
  const actionAt = pendingAction ? Math.min(pendingAction.atMs, now) : now;
  const freezesRunningSegment =
    repState === 'running' && (pendingAction?.action === 'pause' || pendingAction?.action === 'urge');
  const resumedElapsedSeconds = recomputeResumedElapsedSeconds({
    accumulatedMs,
    runStartMs,
    now: freezesRunningSegment ? actionAt : now,
  });

  let resumedRepState = repState;
  if (pendingAction?.action === 'resume' && (repState === 'paused' || repState === 'urge')) {
    resumedRepState = 'running';
  } else if (pendingAction?.action === 'pause' && repState === 'running') {
    resumedRepState = 'paused';
  } else if (pendingAction?.action === 'urge' && repState === 'running') {
    resumedRepState = 'urge';
  }

  // A native Resume rebases the new running segment's start to when it was
  // actually tapped, not relaunch -- otherwise the gap between the tap and
  // relaunch is silently dropped from every later computation.
  const resumesRunningSegment =
    pendingAction?.action === 'resume' && (repState === 'paused' || repState === 'urge');
  const resumedPauseStart =
    (resumedRepState === 'paused' || resumedRepState === 'urge') && pauseStart === null
      ? (freezesRunningSegment ? actionAt : now)
      : pauseStart;

  return {
    resumedRepState,
    resumedElapsedSeconds,
    resumedRunStartMs: resumedRepState === 'running' ? (resumesRunningSegment ? actionAt : now) : null,
    resumedPauseStart,
  };
}

export interface WarmResumeStateFromProgress {
  activeSessionPatch: {
    durationSeconds: number;
    pauses: PauseBlock[];
    targetDurationMinutes: number;
  };
  timerResumeState: TimerResumeState;
}

/**
 * Derives what AppRoot's activeSession/timerResumeState should become from a
 * live TimerProgressSnapshot reported while `screen === 'timer'` (F-030
 * follow-up). AppRoot mirrors this into its OWN React state on every report
 * -- not just AsyncStorage -- so navigating away from 'timer' and back
 * within the SAME app session (e.g. an interrupting password-reset deep
 * link) remounts TimerView showing the rep's real elapsed/pauses/state
 * instead of stale start-of-rep data.
 *
 * durationSeconds is computed via recomputeResumedElapsedSeconds -- the
 * same helper the cold-relaunch path uses -- because it is exactly the
 * field TimerScreen's displayed `elapsed` state seeds from on every
 * (re)mount. TimerScreen's own wall-clock effect only corrects that seed
 * when LEAVING a running segment; mounting directly into an already-
 * paused/urge state never takes that branch, so omitting this field here
 * is what let a paused/urge-surf rep remount showing 0:00.
 */
export function deriveWarmResumeStateFromProgress(
  snapshot: TimerProgressSnapshot,
): WarmResumeStateFromProgress {
  const durationSeconds = recomputeResumedElapsedSeconds({
    accumulatedMs: snapshot.accumulatedMs,
    runStartMs: snapshot.runStartMs,
    now: Date.now(),
  });
  return {
    activeSessionPatch: {
      durationSeconds,
      pauses: snapshot.pauses,
      targetDurationMinutes: snapshot.targetMinutes,
    },
    timerResumeState: {
      repState: snapshot.repState,
      accumulatedMs: snapshot.accumulatedMs,
      runStartMs: snapshot.runStartMs,
      pauseStart: snapshot.pauseStart,
      parkedThoughts: snapshot.parkedThoughts,
      priorLiveActivityId: snapshot.liveActivityId,
      idleNudgeId: snapshot.idleNudgeId,
      leaveMirrorShown: snapshot.leaveMirrorShown,
      leaveStart: snapshot.leaveStart,
      selectedCategory: snapshot.selectedCategory,
    },
  };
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

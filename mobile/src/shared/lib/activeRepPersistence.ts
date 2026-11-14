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
export type ActiveRepOwner = string | null | 'legacy-unknown';
export const LEGACY_LOCAL_ACTIVE_REP_OWNER = 'tempo:legacy-local-only';

export function getActiveRepOwnerForNewSession(
  cacheOwner: ActiveRepOwner,
  authenticatedOwner: string | null,
): ActiveRepOwner {
  if (cacheOwner === 'legacy-unknown' && authenticatedOwner === null) return LEGACY_LOCAL_ACTIVE_REP_OWNER;
  // An unowned cache (fresh install, reinstall, or cleared data) has no account
  // copy to protect. Tag the new rep with the signed-in account so it survives a
  // relaunch and syncs under that account; otherwise the rep would be saved with
  // no owner and could never be resumed.
  if (cacheOwner === null && authenticatedOwner !== null) return authenticatedOwner;
  return cacheOwner;
}

/** Only resume a saved rep when both its cache and live auth identity agree. */
export function isActiveRepOwnedByCurrentUser(
  snapshotOwner: ActiveRepOwner,
  cacheOwner: ActiveRepOwner,
  authenticatedOwner: string | null,
): boolean {
  if (snapshotOwner === LEGACY_LOCAL_ACTIVE_REP_OWNER) {
    return cacheOwner === 'legacy-unknown' && authenticatedOwner === null;
  }
  return snapshotOwner !== 'legacy-unknown' &&
    cacheOwner !== 'legacy-unknown' &&
    isActiveRepOwnerCompatibleWithCache(snapshotOwner, cacheOwner) &&
    authenticatedOwner === snapshotOwner;
}

/** Permit new reps only after auth is resolved and its cache owner is safe to use. */
export function canStartActiveRepForCurrentOwner(
  cacheOwner: ActiveRepOwner,
  authenticatedOwner: string | null,
  authResolved: boolean,
): boolean {
  if (!authResolved) return false;
  if (authenticatedOwner !== null) {
    // A null cache means this phone holds no account data, so there is nothing
    // to protect: waiting for the first cloud pull to write an owner would make
    // starting a rep depend on the network and lock out a reinstall offline.
    return cacheOwner === authenticatedOwner || cacheOwner === null;
  }
  return cacheOwner === null || cacheOwner === 'legacy-unknown';
}

/** Lock-screen reminders require explicit cache ownership; an unknown legacy cache is not local-only proof. */
export function canScheduleRemindersForCurrentOwner(
  cacheOwner: ActiveRepOwner,
  authenticatedOwner: string | null,
  authResolved: boolean,
): boolean {
  return cacheOwner !== 'legacy-unknown' &&
    // Reminders need a real cache owner while signed in; a signed-out device with
    // no cache keeps its local-only scheduling.
    (cacheOwner !== null || authenticatedOwner === null) &&
    canStartActiveRepForCurrentOwner(cacheOwner, authenticatedOwner, authResolved);
}

/** A failed initial user lookup is unresolved, not proof of a signed-out session. */
export function getOwnerIdFromAuthLookup(
  user: { id: string; is_anonymous?: boolean } | null,
  error: unknown,
): string | null | undefined {
  if (error) return undefined;
  return user && !user.is_anonymous ? user.id : null;
}

/** An in-memory rep without an owner is never safe to retain across an account boundary. */
export function isActiveRepOwnerKnownAndMatches(
  memoryOwner: ActiveRepOwner | undefined,
  targetOwner: ActiveRepOwner,
): boolean {
  return memoryOwner !== undefined && memoryOwner === targetOwner;
}

/** Keep matching in-memory rep state when storage has no snapshot to compare. */
export function shouldPreserveInMemoryActiveRepForAccountBoundary(
  memoryOwner: ActiveRepOwner | undefined,
  targetOwner: ActiveRepOwner,
  recoveryOwner: ActiveRepOwner | undefined,
): boolean {
  return targetOwner !== 'legacy-unknown' &&
    memoryOwner !== 'legacy-unknown' &&
    isActiveRepOwnerKnownAndMatches(memoryOwner, targetOwner) &&
    (recoveryOwner === undefined || recoveryOwner === targetOwner);
}

export function isAccountBoundarySessionCurrent(
  expectedOwnerId: string | null,
  observedOwnerId: string | null,
  liveOwnerId: string | null,
): boolean {
  return expectedOwnerId === observedOwnerId && expectedOwnerId === liveOwnerId;
}

export function shouldRestoreActiveRepAfterBoundarySuperseded(
  snapshotOwner: ActiveRepOwner,
  liveOwnerId: string | null,
): boolean {
  return snapshotOwner === 'legacy-unknown' || snapshotOwner === LEGACY_LOCAL_ACTIVE_REP_OWNER
    ? liveOwnerId === null
    : snapshotOwner === liveOwnerId;
}

function isActiveRepOwnerCompatibleWithCache(
  snapshotOwner: ActiveRepOwner,
  cacheOwner: ActiveRepOwner,
): boolean {
  return snapshotOwner === cacheOwner ||
    (snapshotOwner === LEGACY_LOCAL_ACTIVE_REP_OWNER && cacheOwner === 'legacy-unknown') ||
    // An unowned cache holds no account copy, so a rep tagged with a real
    // account may write to it. The separate live-owner check still restricts
    // this to the account signed in right now.
    (cacheOwner === null && snapshotOwner !== null && snapshotOwner !== 'legacy-unknown');
}

export function isActiveRepOwnerCurrentForStorageWrite(
  snapshotOwner: ActiveRepOwner,
  cacheOwner: ActiveRepOwner,
  liveOwnerId: string | null,
): boolean {
  return isActiveRepOwnerCompatibleWithCache(snapshotOwner, cacheOwner) &&
    (snapshotOwner === 'legacy-unknown' || snapshotOwner === LEGACY_LOCAL_ACTIVE_REP_OWNER
      ? liveOwnerId === null
      : snapshotOwner === liveOwnerId);
}

export async function restoreActiveRepSnapshotForCurrentOwner({
  snapshotOwner,
  getCacheOwnerId,
  getObservedOwnerId,
  getLiveOwnerId,
  restore,
}: {
  snapshotOwner: ActiveRepOwner;
  getCacheOwnerId: () => ActiveRepOwner;
  getObservedOwnerId: () => string | null;
  getLiveOwnerId: () => Promise<string | null | undefined>;
  restore: () => Promise<void | boolean>;
}): Promise<boolean> {
  let liveOwnerId: string | null | undefined;
  try {
    liveOwnerId = await getLiveOwnerId();
  } catch {
    return false;
  }
  if (liveOwnerId === undefined ||
      !isActiveRepOwnerCurrentForStorageWrite(snapshotOwner, getCacheOwnerId(), liveOwnerId) ||
      !isAccountBoundarySessionCurrent(liveOwnerId, getObservedOwnerId(), liveOwnerId) ||
      !shouldRestoreActiveRepAfterBoundarySuperseded(snapshotOwner, liveOwnerId)) {
    return false;
  }
  return (await restore()) !== false;
}

export async function clearActiveRepSnapshotForCurrentOwner({
  expectedOwnerId,
  getCacheOwnerId,
  getObservedOwnerId,
  getLiveOwnerId,
  snapshotOwner,
  clear,
  restore,
}: {
  expectedOwnerId: string | null;
  getCacheOwnerId: () => ActiveRepOwner;
  getObservedOwnerId: () => string | null;
  getLiveOwnerId: () => Promise<string | null | undefined>;
  snapshotOwner?: ActiveRepOwner;
  clear: () => Promise<void>;
  restore: () => Promise<void | boolean>;
}): Promise<boolean> {
  const readLiveOwner = async (): Promise<string | null | undefined> => {
    try {
      return await getLiveOwnerId();
    } catch {
      return undefined;
    }
  };
  const isCurrent = async () => {
    const liveOwnerId = await readLiveOwner();
    return liveOwnerId !== undefined && isAccountBoundarySessionCurrent(
      expectedOwnerId,
      getObservedOwnerId(),
      liveOwnerId,
    );
  };

  if (!await isCurrent()) return false;
  await clear();
  if (await isCurrent()) return true;

  if (snapshotOwner !== undefined) {
    await restoreActiveRepSnapshotForCurrentOwner({
      snapshotOwner,
      getCacheOwnerId,
      getObservedOwnerId,
      getLiveOwnerId,
      restore,
    });
  }
  return false;
}

export interface ActiveRepOperationState {
  ownerId: ActiveRepOwner;
  memoryOwner: ActiveRepOwner | undefined;
  authenticatedOwnerId: string | null;
  generation: number;
  boundaryInProgress: boolean;
}

/** Reject delayed rep actions when cache/live auth ownership or boundary generation changes. */
export function isActiveRepOperationCurrent(
  captured: ActiveRepOperationState,
  current: ActiveRepOperationState,
): boolean {
  const capturedOwnerIsActionable = captured.ownerId === captured.authenticatedOwnerId ||
    (captured.ownerId === 'legacy-unknown' && captured.authenticatedOwnerId === null);
  const capturedMemoryOwnerMatchesCache = captured.memoryOwner === captured.ownerId ||
    (captured.memoryOwner === LEGACY_LOCAL_ACTIVE_REP_OWNER &&
      captured.ownerId === 'legacy-unknown' && captured.authenticatedOwnerId === null);
  return !captured.boundaryInProgress &&
    !current.boundaryInProgress &&
    capturedOwnerIsActionable &&
    current.authenticatedOwnerId === captured.authenticatedOwnerId &&
    captured.memoryOwner !== undefined &&
    capturedMemoryOwnerMatchesCache &&
    current.ownerId === captured.ownerId &&
    current.memoryOwner === captured.memoryOwner &&
    current.generation === captured.generation;
}

export interface PersistedActiveRep {
  version: 1;
  ownerId: ActiveRepOwner;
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

export function selectActiveRepSnapshotForRollback(
  persisted: PersistedActiveRep | null,
  latestQueued: PersistedActiveRep | null,
  expectedOwnerId: string,
): PersistedActiveRep | null {
  return latestQueued?.ownerId === expectedOwnerId &&
    (persisted === null || persisted.ownerId === expectedOwnerId)
    ? latestQueued
    : persisted;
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
  completedPause: PauseBlock | null;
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
  // A resume closes the paused/urge segment. Record it with the native tap as
  // its end so finishing the rep cannot append a phantom valid pause that
  // starts at the old pause and runs to the finish time.
  const completedPause: PauseBlock | null =
    resumesRunningSegment && pauseStart !== null && actionAt > pauseStart
      ? {
          type: repState === 'urge' ? 'urge' : 'valid',
          startTime: pauseStart,
          durationSeconds: Math.floor((actionAt - pauseStart) / 1000),
          pausedAtElapsedSeconds: Math.floor(resumedElapsedSeconds),
          ...(repState === 'urge'
            ? { returnedToFocusAtElapsedSeconds: Math.floor(resumedElapsedSeconds) }
            : {}),
        }
      : null;
  const resumedPauseStart =
    resumedRepState === 'running'
      ? null
      : pauseStart === null
        ? (freezesRunningSegment ? actionAt : now)
        : pauseStart;

  return {
    resumedRepState,
    resumedElapsedSeconds,
    resumedRunStartMs: resumedRepState === 'running' ? (resumesRunningSegment ? actionAt : now) : null,
    resumedPauseStart,
    completedPause,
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

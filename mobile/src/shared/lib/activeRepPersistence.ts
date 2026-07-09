import type { ParkedThought, PauseBlock, SessionData } from '../types';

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

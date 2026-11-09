import { elapsedSinceClamped } from '../shared/lib/activeRepLifecycle';

export const URGE_SURF_SECONDS = 30;

// Derived from the wall clock, not decremented per tick, so a backgrounded
// app (where intervals freeze) still shows the real remaining time.
export function urgeSecondsLeft(pauseStartMs: number | null, now: number = Date.now()): number {
  if (pauseStartMs === null) return URGE_SURF_SECONDS;
  return Math.max(0, URGE_SURF_SECONDS - Math.floor(elapsedSinceClamped(pauseStartMs, now) / 1000));
}

// Whole focus seconds: banked time plus the open running segment, if any.
export function liveElapsedSeconds(accumulatedMs: number, runStartMs: number | null, now: number = Date.now()): number {
  return Math.floor((accumulatedMs + (runStartMs === null ? 0 : elapsedSinceClamped(runStartMs, now))) / 1000);
}

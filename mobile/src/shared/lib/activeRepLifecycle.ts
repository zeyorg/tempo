import type { RepOutcome, SessionData } from '../types';
import { hasMeaningfulReturn } from './trainingMetrics';

// How long past a rep's target counts as a "long unattended tail" — drives the
// Live Activity's neutral wrap-up hint and the optional idle notification.
// Tunable product knob.
export const IDLE_WRAP_UP_BUFFER_SECONDS = 15 * 60;

// Minimum time away (unlocked-backgrounded) before the leave-mirror can fire
// on return. Ignores quick glances at another app. Tunable product knob.
export const LEAVE_MIRROR_MIN_AWAY_SECONDS = 60;

// A backward device-clock adjustment (manual change, NTP correction, DST edge
// case) must never make an elapsed/duration computation go negative -- a
// negative delta would otherwise permanently corrupt a rep's banked duration.
// Mirrors activeRepPersistence.ts's recomputeResumedElapsedSeconds guard.
export function elapsedSinceClamped(ref: number, now: number = Date.now()): number {
  return Math.max(0, now - ref);
}

// Absolute time the idle nudge should fire, or null to cancel it. Only a running
// rep with a target owes one, so every other state yields null.
export function idleWrapUpDueAtMs({
  enabled,
  running,
  targetMinutes,
  elapsedSeconds,
  nowMs,
}: {
  enabled: boolean;
  running: boolean;
  targetMinutes: number;
  elapsedSeconds: number;
  nowMs: number;
}): number | null {
  if (!enabled || !running || targetMinutes <= 0) return null;
  return nowMs + (targetMinutes * 60 + IDLE_WRAP_UP_BUFFER_SECONDS - elapsedSeconds) * 1000;
}

// A rep's outcome is driven purely by the intentional urge signal now.
// Backgrounding is never treated as an escape (we can't reliably tell "put the
// phone down to focus" from "switched to another app"), so it never downgrades
// a rep. The leave-mirror captures un-self-reported urges separately, as a
// non-scoring prompt.
export function deriveLiveRepOutcome(
  activeSession: Partial<SessionData>,
  returnRule: (session: SessionData) => boolean = hasMeaningfulReturn,
): RepOutcome {
  if (activeSession.outcome === 'failed') return 'failed';
  // Trust a pre-set 'returned' the same way 'failed' is trusted above -- set by
  // the deliberate Finish rep / I'm done early path, which is itself proof of
  // the comeback (same reasoning as "reaching target" below), so it isn't
  // subject to re-derivation via the meaningful-return bank window.
  if (activeSession.outcome === 'returned') return 'returned';

  const pauses = activeSession.pauses || [];
  const hasUrgePause = pauses.some(p => p.type === 'urge');

  if (hasUrgePause) {
    return returnRule(activeSession as SessionData) ? 'returned' : 'failed';
  }

  return 'completed';
}

import { EscapeRoute, PauseBlock, SessionData, UnloggedEscape } from '../types';
import { formatDuration } from './format';

export function escapeRouteToUnloggedEscape(route: EscapeRoute): UnloggedEscape {
  switch (route) {
    case 'None':
      return 'No';
    case 'Phone':
      return 'Checked phone';
    case 'Task switching':
      return 'Changed task';
    default:
      return 'Switched tab/app';
  }
}

export function shouldShowSubSixtyWarning(elapsed: number, isRecovery: boolean, warningAlreadyShown: boolean): boolean {
  return !isRecovery && elapsed < 60 && !warningAlreadyShown;
}

export function didSessionGoOverTarget(session: Partial<SessionData>): boolean {
  if (session.mode === 'Recovery') return false;
  const targetSeconds = (session.targetDurationMinutes || 0) * 60;
  return targetSeconds > 0 && (session.durationSeconds || 0) > targetSeconds;
}

export type LeaveMirrorPromptSnapshot = {
  leaveStartMs: number;
  awaySeconds: number;
  elapsedAtReturn: number;
  consumed: boolean;
};

export function resolveLeaveMirrorCorrection(
  prompt: LeaveMirrorPromptSnapshot,
  currentElapsed: number,
  target: number,
): { elapsedSeconds: number; pause: PauseBlock } | null {
  if (prompt.consumed) return null;
  prompt.consumed = true;
  const elapsedWhenAwayStarted = Math.max(0, prompt.elapsedAtReturn - prompt.awaySeconds);
  return {
    elapsedSeconds: subtractAwayTimeFromElapsed(currentElapsed, prompt.awaySeconds, target, prompt.elapsedAtReturn),
    pause: {
      type: 'urge',
      startTime: prompt.leaveStartMs,
      durationSeconds: prompt.awaySeconds,
      pausedAtElapsedSeconds: elapsedWhenAwayStarted,
      returnedToFocusAtElapsedSeconds: elapsedWhenAwayStarted,
    },
  };
}

// Backs "away" time (leave-mirror logged urge, etc.) out of banked elapsed
// wall-clock -- but only the portion of it that was genuine pre-target
// distraction. The optional return snapshot keeps a delayed "Log it" anchored
// to when the prompt appeared instead of moving the away interval forward to
// the time the user eventually answered.
export function subtractAwayTimeFromElapsed(
  currentElapsed: number,
  awaySeconds: number,
  target: number,
  elapsedAtReturn = currentElapsed,
): number {
  // Preserve a target secured before leaving and keep the existing target floor for quick replies.
  if (targetReachedBeforeLeaving(awaySeconds, elapsedAtReturn, target)) return currentElapsed;
  const floor = target > 0 && currentElapsed >= target ? target : 0;
  return Math.max(floor, currentElapsed - awaySeconds);
}

// Shared by the deduction and the leave prompt copy, so the two cannot disagree.
export function targetReachedBeforeLeaving(awaySeconds: number, elapsedAtReturn: number, target: number): boolean {
  return target > 0 && elapsedAtReturn - awaySeconds >= target;
}

// Re-arm only while the target is still ahead; at or past it there is no crossing left to schedule.
export function liveActivityAfterCorrection(correctedElapsedSeconds: number, targetSeconds: number): 'rearm' | 'cancel' {
  return correctedElapsedSeconds < targetSeconds ? 'rearm' : 'cancel';
}

// "up to": a later Log it can only take off less, never more.
export function leaveMirrorPromptMessage(awaySeconds: number, elapsedAtReturn: number, target: number): string {
  const away = formatDuration(awaySeconds);
  if (targetReachedBeforeLeaving(awaySeconds, elapsedAtReturn, target)) {
    return `You were away for ${away}. If an urge pulled you away, tap Log it: no focus time comes off, because you had already reached your target. Not now keeps it as focus.`;
  }
  return `You were away for ${away}. If an urge pulled you away, tap Log it: up to ${away} comes off your focus time. Not now keeps it as focus.`;
}

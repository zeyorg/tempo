import { EscapeRoute, PauseBlock, SessionData, UnloggedEscape } from '../types';
import { formatDurationLabel } from './dateTime';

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
  const elapsedWhenAwayStarted = elapsedAtReturn - awaySeconds;
  // Preserve a target secured before leaving and keep the existing target floor for quick replies.
  if (target > 0 && elapsedWhenAwayStarted >= target) return currentElapsed;
  const floor = target > 0 && currentElapsed >= target ? target : 0;
  return Math.max(floor, currentElapsed - awaySeconds);
}

// Mirrors subtractAwayTimeFromElapsed at prompt time (current elapsed =
// elapsedAtReturn), so the copy states what Log it will take off.
export type AwayDeduction = { kind: 'secured' } | { kind: 'capped' } | { kind: 'full'; seconds: number };

export function describeAwayDeduction(awaySeconds: number, elapsedAtReturn: number, target: number): AwayDeduction {
  if (target > 0 && elapsedAtReturn - awaySeconds >= target) return { kind: 'secured' };
  if (target > 0 && elapsedAtReturn >= target) return { kind: 'capped' };
  return { kind: 'full', seconds: awaySeconds };
}

// shortcut: whole minutes round down (2m 30s shows as 2m), upgrade if the owner wants exact seconds shown.
function formatAwayAmount(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : formatDurationLabel(Math.floor(seconds / 60));
}

export function leaveMirrorPromptMessage(awaySeconds: number, elapsedAtReturn: number, target: number): string {
  const away = formatAwayAmount(awaySeconds);
  const deduction = describeAwayDeduction(awaySeconds, elapsedAtReturn, target);
  if (deduction.kind === 'secured') {
    return `You were away for ${away}. Nothing comes off your focus time, because you had already reached your target. If an urge pulled you away, tap Log it to record it.`;
  }
  if (deduction.kind === 'capped') {
    return `You were away for ${away}. If an urge pulled you away, tap Log it. Your focus time stays at your target.`;
  }
  return `You were away for ${away}. If an urge pulled you away, tap Log it. ${formatAwayAmount(deduction.seconds)} comes off your focus time.`;
}

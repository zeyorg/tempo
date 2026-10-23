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
  // Fixed at return (describeAwayDeduction), so Log it removes what the prompt named, whenever it is tapped.
  deductionSeconds: number;
  consumed: boolean;
};

export function resolveLeaveMirrorCorrection(
  prompt: LeaveMirrorPromptSnapshot,
  currentElapsed: number,
): { elapsedSeconds: number; pause: PauseBlock } | null {
  if (prompt.consumed) return null;
  prompt.consumed = true;
  const elapsedWhenAwayStarted = Math.max(0, prompt.elapsedAtReturn - prompt.awaySeconds);
  return {
    elapsedSeconds: Math.max(0, currentElapsed - prompt.deductionSeconds),
    pause: {
      type: 'urge',
      startTime: prompt.leaveStartMs,
      durationSeconds: prompt.awaySeconds,
      pausedAtElapsedSeconds: elapsedWhenAwayStarted,
      returnedToFocusAtElapsedSeconds: elapsedWhenAwayStarted,
    },
  };
}

// Re-arm only while the target is still ahead; at or past it there is no crossing left to schedule.
export function liveActivityAfterCorrection(correctedElapsedSeconds: number, targetSeconds: number): 'rearm' | 'cancel' {
  return correctedElapsedSeconds < targetSeconds ? 'rearm' : 'cancel';
}

// Target crossed while away (left under target, back over it): today's rule. Takes off only the part past target,
// so focus lands on target at return. The owner decides this rule separately; change it here only.
function targetCrossingSeconds(elapsedAtReturn: number, target: number): number {
  return elapsedAtReturn - target;
}

export type AwayDeduction = { kind: 'secured' | 'capped' | 'full'; seconds: number };

// Computed once, at return: the prompt copy and the stored deductionSeconds both come from this.
export function describeAwayDeduction(awaySeconds: number, elapsedAtReturn: number, target: number): AwayDeduction {
  if (target > 0 && elapsedAtReturn - awaySeconds >= target) return { kind: 'secured', seconds: awaySeconds };
  if (target > 0 && elapsedAtReturn >= target) return { kind: 'capped', seconds: targetCrossingSeconds(elapsedAtReturn, target) };
  return { kind: 'full', seconds: awaySeconds };
}

export function leaveMirrorPromptMessage(awaySeconds: number, deduction: AwayDeduction): string {
  const away = formatDuration(awaySeconds);
  const off = formatDuration(deduction.seconds);
  if (deduction.kind === 'secured') {
    return `You were away for ${away}. If an urge pulled you away, tap Log it: ${off} comes off your focus time. You had already reached your target, so it still counts. Not now keeps it as focus.`;
  }
  if (deduction.kind === 'capped') {
    return `You were away for ${away}. If an urge pulled you away, tap Log it: ${off} comes off your focus time, so you stay at your target. Not now keeps it as focus.`;
  }
  return `You were away for ${away}. If an urge pulled you away, tap Log it: ${off} comes off your focus time. Not now keeps it as focus.`;
}

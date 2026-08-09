import { EscapeRoute, SessionData, UnloggedEscape } from '../types';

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

// Backs "away" time (leave-mirror logged urge, etc.) out of banked elapsed
// wall-clock -- but only the portion of it that was genuine pre-target
// distraction. If the rep had already reached target before the away period
// even started, none of that time gets deducted: the goal was already
// secured, so stepping away during overtime doesn't undo it. Without this
// check, a long stretch of overtime (e.g. +10 minutes) could be nearly
// wiped out by a single "Log it" tap, since the away period and the
// overtime accumulated over the same stretch of wall-clock time. When the
// away period does start before target, the target itself is still the
// floor (not 0) -- otherwise subtracting away time could pull elapsed back
// below target, making a rep that reached overtime look like it reset to
// still counting down.
export function subtractAwayTimeFromElapsed(currentElapsed: number, awaySeconds: number, target: number): number {
  const elapsedWhenAwayStarted = currentElapsed - awaySeconds;
  if (target > 0 && elapsedWhenAwayStarted >= target) return currentElapsed;
  const floor = target > 0 && currentElapsed >= target ? target : 0;
  return Math.max(floor, currentElapsed - awaySeconds);
}

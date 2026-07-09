import { Achievement } from './achievements';
import { SessionRecommendation } from './recommendation';
import { getFocusRepMetrics, hasMeaningfulReturn } from './trainingMetrics';
import { EscapeRoute, RepOutcome, SessionData, UnloggedEscape } from '../types';
import { LastSavedReward } from '../../screens/types';
import { formatDurationLabel, formatFirstUrge } from './dateTime';

export function getNextActionText(reward: LastSavedReward) {
  if (reward.outcome === 'returned') return 'You returned once. Next rep: same duration, same setup.';
  if (reward.outcome === 'completed') return 'Clean rep saved. Next rep: repeat before adding pressure.';
  if (reward.outcome === 'failed') return 'Pattern saved. Next rep: shorten the target or remove the named trigger.';
  return 'Reset saved. Next rep: keep the setup light and repeatable.';
}

export function getRewardRecommendation(reward: LastSavedReward): SessionRecommendation {
  const shorterDuration = Math.max(5, Math.round((reward.durationMinutes * 0.75) / 5) * 5);
  const durationMinutes = reward.outcome === 'failed' ? shorterDuration : reward.durationMinutes;

  return {
    kind: 'focus',
    goal: reward.goal,
    type: reward.type,
    mode: reward.mode === 'Recovery' ? 'Light' : reward.mode,
    depth: reward.depth,
    durationMinutes,
    reason: getNextActionText(reward),
    why: 'Tempo is carrying forward the last saved rep so the next action stays obvious.',
  };
}

export function formatCompletionCount(count: number) {
  if (Number.isInteger(count)) return String(count);
  if (count === 0.5) return 'half a';
  if (count === 1.5) return 'one and a half';
  return String(count);
}

export function formatRemainingCompletionText(remaining: number, currentTarget: number, nextTarget: number) {
  const current = formatDurationLabel(currentTarget);
  const next = formatDurationLabel(nextTarget);
  return `${formatCompletionCount(remaining)} more ${current} ${remaining === 1 ? 'rep' : 'reps'} unlocks ${next}.`;
}

export function getEscapePrep(route?: EscapeRoute) {
  switch (route) {
    case 'Phone':
      return 'Put the phone across the room or face down before this rep starts.';
    case 'Short-form content':
      return 'Close feeds and video tabs before starting. Leave only the work surface open.';
    case 'Email':
      return 'Silence inboxes so the rep is not negotiated midstream.';
    case 'Task switching':
      return 'Write the exact next action so switching tasks has less room to sneak in.';
    case 'Anxiety':
      return 'Shrink the task to the smallest acceptable output and start there.';
    case 'Fatigue':
      return 'Lower the target or reset first if your body is already asking for a break.';
    case 'Other':
      return 'Name the likely escape route and remove one easy path before starting.';
    default:
      return 'Remove the easiest escape route before the rep starts.';
  }
}

function getRouteAdvice(route: string | null) {
  return route ? getEscapePrep(route as EscapeRoute) : 'Keep the setup simple and repeatable.';
}

export function getStarterTasks(shutdownTask?: string) {
  const tasks = ['Close one important task', 'Clear one stuck item', 'Finish the next concrete action'];
  return [shutdownTask, ...tasks].filter((task): task is string => !!task && task.trim().length > 0).slice(0, 4);
}

export function getDashboardCoachSignal(metrics: ReturnType<typeof getFocusRepMetrics>, staminaTarget: number) {
  if (metrics.totalReps === 0) return 'Start with one honest baseline rep. The first win is learning where focus breaks.';
  if (metrics.latestFirstUrgeMinute !== null) return `Latest urge: ${formatFirstUrge(metrics.latestFirstUrgeMinute)}. Next rep: keep ${staminaTarget}m and remove ${metrics.mainEscapeRoute || 'the easiest trigger'}.`;
  if (metrics.mainEscapeRoute) return `Main escape route: ${metrics.mainEscapeRoute}. ${getRouteAdvice(metrics.mainEscapeRoute)}`;
  if (metrics.failedReps > metrics.returnedReps) return 'Train the return, not perfect execution. Catch one urge and come back once.';
  return 'Repeat the setup that worked before adding more duration.';
}

export function getReturnRateLabel(metrics: ReturnType<typeof getFocusRepMetrics>) {
  const urgeReps = metrics.returnedReps + metrics.failedReps;
  if (urgeReps === 0) return '-';
  return `${Math.round((metrics.returnedReps / urgeReps) * 100)}%`;
}

export function getAchievementCoachTip(achievement: Achievement) {
  if (!achievement.unlocked) return 'Keep training live reps to unlock the next coaching signal.';

  switch (achievement.id) {
    case 'first-catch':
      return 'Next: name the route before the urge decides for you.';
    case 'delay-win':
      return 'Next: use the 30-second pause, then return to the exact task.';
    case 'returned-once':
      return 'Next: repeat the same setup so return becomes reliable.';
    case 'returned-three':
      return 'Next: protect this skill before adding more duration.';
    case 'pattern-found':
      return 'Next: remove that route before the timer starts.';
    case 'friction-builder':
      return 'Next: keep the blocker or setup rule in the next rep.';
    case 'clean-rep':
      return 'Next: repeat the range before pushing longer.';
    case 'longer-fuse':
      return 'Next: notice what made the urge arrive later.';
    case 'range-unlock':
      return 'Next: treat the new range as practice, not proof.';
    case 'comeback-rep':
      return 'Next: follow broken reps with shorter, cleaner reps.';
    default:
      return 'Next: turn this win into the next rep setup.';
  }
}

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

export function inferRepOutcome(activeSession: Partial<SessionData>, canCountAsReturned: boolean): RepOutcome {
  if (activeSession.mode === 'Recovery') return 'completed';
  const durationSeconds = activeSession.durationSeconds || 0;
  const targetSeconds = (activeSession.targetDurationMinutes || 0) * 60;
  const urgePauses = activeSession.pauses?.filter(p => p.type === 'urge').length || 0;

  if (urgePauses > 0) return canCountAsReturned ? 'returned' : 'failed';
  if (activeSession.isManual) return 'completed';
  if (targetSeconds > 0) return durationSeconds >= targetSeconds * 0.9 ? 'completed' : 'failed';
  return durationSeconds >= 60 ? 'completed' : 'failed';
}

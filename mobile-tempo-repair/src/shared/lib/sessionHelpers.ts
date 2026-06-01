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
    predictedEscapeRoute: reward.actualEscapeRoute && reward.actualEscapeRoute !== 'None' ? reward.actualEscapeRoute : reward.predictedEscapeRoute,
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
  if (remaining === 0.5) return `One more manual ${current} log unlocks ${next}.`;
  if (remaining === 1.5) return `One live ${current} rep plus one manual log unlocks ${next}.`;
  return `${formatCompletionCount(remaining)} more completed ${current} ${remaining === 1 ? 'rep' : 'reps'} unlocks ${next}.`;
}

export function getEscapePrep(route?: EscapeRoute) {
  switch (route) {
    case 'Phone':
      return 'Put the phone across the room or face down before this rep starts.';
    case 'Reddit/X':
    case 'YouTube':
      return 'Close feeds and video tabs before starting. Leave only the work surface open.';
    case 'Email':
    case 'Messages':
      return 'Silence inboxes and messages so the rep is not negotiated midstream.';
    case 'Task switching':
      return 'Write the exact next action so switching tasks has less room to sneak in.';
    case 'Anxiety':
      return 'Shrink the task to the smallest acceptable output and start there.';
    case 'Fatigue':
      return 'Lower the target or reset first if your body is already asking for a break.';
    case 'Zoning out':
      return 'Make the first action visible and concrete before the timer starts.';
    case 'Other':
      return 'Name the likely escape route and remove one easy path before starting.';
    default:
      return 'Remove the easiest escape route before the rep starts.';
  }
}

export function getTrainingSkill(metrics: ReturnType<typeof getFocusRepMetrics>) {
  if (metrics.totalReps === 0) return 'Baseline';
  if (metrics.urgesHandled === 0) return 'Awareness';
  if (metrics.successfulReturns === 0) return 'Delay';
  if (metrics.mainEscapeRoute) return 'Environment';
  if (metrics.completedReps >= 3 && metrics.failedReps <= 1) return 'Endurance';
  return 'Return';
}

export function getRouteAdvice(route: string | null) {
  return route ? getEscapePrep(route as EscapeRoute) : 'Keep the setup simple and repeatable.';
}

export function getStarterTasks(trainingGoal: string, shutdownTask?: string) {
  const goalTasks: Record<string, string[]> = {
    'Coding Sprint': ['Fix one specific bug', 'Ship one small code change', 'Write the next failing test'],
    'Exam Prep': ['Answer 10 practice questions', 'Review one weak topic', 'Recall one chapter from memory'],
    'Writing Push': ['Draft one section', 'Rewrite the roughest paragraph', 'Outline the next page'],
    'Language Learning': ['Practice one focused lesson', 'Review yesterday\'s vocabulary', 'Do one speaking drill'],
    'General Focus': ['Close one important task', 'Clear one stuck item', 'Finish the next concrete action'],
    'Hard Work': ['Make progress on one hard task', 'Solve the next concrete problem', 'Finish one uncomfortable step'],
  };

  const tasks = goalTasks[trainingGoal] || goalTasks['Hard Work'];
  return [shutdownTask, ...tasks].filter((task): task is string => !!task && task.trim().length > 0).slice(0, 4);
}

export function getDashboardCoachSignal(metrics: ReturnType<typeof getFocusRepMetrics>, staminaTarget: number) {
  if (metrics.totalReps === 0) return 'Start with one honest baseline rep. The first win is learning where focus breaks.';
  if (metrics.latestFirstUrgeMinute !== null) return `Latest urge: ${formatFirstUrge(metrics.latestFirstUrgeMinute)}. Next rep: keep ${staminaTarget}m and remove ${metrics.mainEscapeRoute || 'the easiest trigger'}.`;
  if (metrics.mainEscapeRoute) return `Main escape route: ${metrics.mainEscapeRoute}. ${getRouteAdvice(metrics.mainEscapeRoute)}`;
  if (metrics.failedReps > metrics.returnedReps) return 'Train the return, not a perfect streak. Catch one urge and come back once.';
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
    case 'Zoning out':
      return 'Zoned out';
    default:
      return 'Switched tab/app';
  }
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
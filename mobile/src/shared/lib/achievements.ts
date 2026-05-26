import { SessionData } from '../types';
import { getStaminaTracking } from './stamina';
import { getFirstUrgeMinute, getFocusRepMetrics, getRepStatus, getUrgeCount, hasMeaningfulReturn } from './trainingMetrics';

export type SkillStageId = 'awareness' | 'delay' | 'return' | 'friction' | 'endurance' | 'recovery';

export interface SkillStage {
  id: SkillStageId;
  title: string;
  label: string;
  description: string;
  unlocked: boolean;
  current: boolean;
  progress: number;
  nextAction: string;
  progressLabel: string;
}

export const SKILL_NEXT_ACTIONS: Record<SkillStageId, string> = {
  awareness: 'Log one focus rep to start the pattern map.',
  delay: 'Tap "I want to escape" and wait 30 seconds on your next urge.',
  return: 'After your next urge, tap Return to Focus and finish the rep.',
  friction: 'Predict your escape route before starting your next rep.',
  endurance: 'Complete a clean rep at your trained range.',
  recovery: 'Run a 10-minute reset before your next rep.',
};

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export interface WeeklySnapshot {
  focusReps: number;
  urgesCaught: number;
  returnedReps: number;
  failedReps: number;
  bestCleanMinutes: number;
  mainEscapeRoute: string | null;
  skillImproved: string;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function getFocusSessions(sessions: SessionData[]) {
  return sessions.filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery' && session.durationSeconds >= 60);
}

function getCleanReps(sessions: SessionData[]) {
  return getFocusSessions(sessions).filter(session => getRepStatus(session) === 'completed' && getUrgeCount(session) === 0 && (!session.unloggedEscape || session.unloggedEscape === 'No'));
}

function getRouteCounts(sessions: SessionData[]) {
  return sessions.reduce<Record<string, number>>((counts, session) => {
    const route = session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
      ? session.actualEscapeRoute
      : session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None'
        ? session.predictedEscapeRoute
        : undefined;
    if (route) counts[route] = (counts[route] || 0) + 1;
    return counts;
  }, {});
}

function getTopRoute(sessions: SessionData[]) {
  return Object.entries(getRouteCounts(sessions)).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

function getComebackReps(sessions: SessionData[]) {
  const sorted = getFocusSessions(sessions).sort((a, b) => a.startTime - b.startTime);
  return sorted.filter((session, index) => {
    if (getRepStatus(session) === 'failed') return false;
    const previous = sorted[index - 1];
    return previous && getRepStatus(previous) === 'failed';
  }).length;
}

function getFrictionWins(sessions: SessionData[]) {
  return getFocusSessions(sessions).filter(session => {
    if (!session.predictedEscapeRoute || session.predictedEscapeRoute === 'None') return false;
    if (getRepStatus(session) === 'failed') return false;
    return !session.actualEscapeRoute || session.actualEscapeRoute === 'None' || session.actualEscapeRoute !== session.predictedEscapeRoute;
  }).length;
}

function getLatestFirstUrgeImproved(sessions: SessionData[]) {
  const focusSessions = getFocusSessions(sessions);
  const firstUrges = focusSessions.map(getFirstUrgeMinute).filter((value): value is number => value !== null);
  if (firstUrges.length < 2) return false;
  const latest = [...focusSessions].sort((a, b) => b.startTime - a.startTime).map(getFirstUrgeMinute).find((value): value is number => value !== null);
  if (!latest) return false;
  const previousAverage = Math.round(firstUrges.slice(0, -1).reduce((sum, value) => sum + value, 0) / Math.max(1, firstUrges.length - 1));
  return latest > previousAverage;
}

export function getSkillStages(sessions: SessionData[]): SkillStage[] {
  const metrics = getFocusRepMetrics(sessions);
  const recoveryCount = sessions.filter(session => session.mode === 'Recovery').length;
  const cleanBest = metrics.longestCleanRep;
  const routeCounts = getRouteCounts(getFocusSessions(sessions));
  const repeatedRoute = Object.values(routeCounts).some(count => count >= 2);
  const currentId: SkillStageId =
    metrics.totalReps < 3 ? 'awareness'
      : metrics.urgesHandled > 0 && metrics.successfulReturns === 0 ? 'delay'
        : repeatedRoute && metrics.unloggedEscapeCount >= 2 ? 'friction'
          : metrics.completedReps >= 3 && metrics.failedReps <= Math.max(1, metrics.returnedReps) ? 'endurance'
            : metrics.successfulReturns > 0 ? 'return'
              : recoveryCount > 0 ? 'recovery'
                : 'awareness';

  const stageData: Array<Omit<SkillStage, 'current' | 'nextAction' | 'progressLabel'>> = [
    {
      id: 'awareness',
      title: 'Awareness',
      label: 'Notice',
      description: 'Catch the moment attention starts negotiating.',
      unlocked: metrics.totalReps > 0 || metrics.emergencyUrges > 0,
      progress: Math.min(1, (metrics.totalReps + metrics.emergencyUrges) / 3),
    },
    {
      id: 'delay',
      title: 'Delay',
      label: 'Wait',
      description: 'Put 30 seconds between urge and action.',
      unlocked: metrics.urgesHandled > 0 || metrics.emergencyUrges > 0,
      progress: Math.min(1, (metrics.urgesHandled + metrics.emergencyUrges) / 3),
    },
    {
      id: 'return',
      title: 'Return',
      label: 'Come Back',
      description: 'Resume after discomfort and keep working.',
      unlocked: metrics.successfulReturns > 0,
      progress: Math.min(1, metrics.successfulReturns / 3),
    },
    {
      id: 'friction',
      title: 'Friction',
      label: 'Block',
      description: 'Name the escape route and make it harder.',
      unlocked: repeatedRoute || getFrictionWins(sessions) > 0,
      progress: Math.min(1, Math.max(...Object.values(routeCounts), getFrictionWins(sessions), 0) / 2),
    },
    {
      id: 'endurance',
      title: 'Endurance',
      label: 'Extend',
      description: 'Build longer clean reps without rushing range.',
      unlocked: cleanBest >= 15 || metrics.completedReps >= 2,
      progress: Math.min(1, cleanBest / 25),
    },
    {
      id: 'recovery',
      title: 'Recovery',
      label: 'Reset',
      description: 'Use reset reps before attention gets brittle.',
      unlocked: recoveryCount > 0,
      progress: Math.min(1, recoveryCount / 3),
    },
  ];

  const progressLabels: Record<SkillStageId, string> = {
    awareness: `${metrics.totalReps + metrics.emergencyUrges}/3 reps logged`,
    delay: `${metrics.urgesHandled + metrics.emergencyUrges}/3 urges caught`,
    return: `${metrics.successfulReturns}/3 returns`,
    friction: `${Math.max(...Object.values(routeCounts), getFrictionWins(sessions), 0)}/2 reps protected`,
    endurance: `${cleanBest}/25m longest clean rep`,
    recovery: `${recoveryCount}/3 resets`,
  };

  return stageData.map(stage => ({
    ...stage,
    current: stage.id === currentId,
    nextAction: SKILL_NEXT_ACTIONS[stage.id],
    progressLabel: progressLabels[stage.id],
  }));
}

export function getAchievements(sessions: SessionData[]): Achievement[] {
  const metrics = getFocusRepMetrics(sessions);
  const stamina = getStaminaTracking(sessions);
  const cleanReps = getCleanReps(sessions);
  const repeatedRouteCount = Math.max(0, ...Object.values(getRouteCounts(getFocusSessions(sessions))));
  const frictionWins = getFrictionWins(sessions);
  const comebackReps = getComebackReps(sessions);
  const rangeUnlocks = Math.max(0, stamina.level - 1);
  const longerFuse = getLatestFirstUrgeImproved(sessions);

  const items: Achievement[] = [
    { id: 'first-catch', title: 'First Catch', description: 'Logged an urge instead of letting it stay invisible.', unlocked: metrics.urgesHandled + metrics.emergencyUrges >= 1, progress: metrics.urgesHandled + metrics.emergencyUrges, target: 1 },
    { id: 'delay-win', title: '30-Second Win', description: 'Completed one urge surf.', unlocked: metrics.urgesHandled + metrics.emergencyUrges >= 1, progress: metrics.urgesHandled + metrics.emergencyUrges, target: 1 },
    { id: 'returned-once', title: 'Returned Once', description: 'Came back after an urge and kept working.', unlocked: metrics.successfulReturns >= 1, progress: metrics.successfulReturns, target: 1 },
    { id: 'returned-three', title: 'Return Rep', description: 'Returned after urges three times.', unlocked: metrics.successfulReturns >= 3, progress: metrics.successfulReturns, target: 3 },
    { id: 'pattern-found', title: 'Pattern Found', description: 'Saw the same escape route show up twice.', unlocked: repeatedRouteCount >= 2, progress: repeatedRouteCount, target: 2 },
    { id: 'friction-builder', title: 'Friction Builder', description: 'Prepared for an escape route and kept it from taking the rep.', unlocked: frictionWins >= 1, progress: frictionWins, target: 1 },
    { id: 'clean-rep', title: 'Clean Rep', description: 'Finished a target rep without an urge or escape.', unlocked: cleanReps.length >= 1, progress: cleanReps.length, target: 1 },
    { id: 'longer-fuse', title: 'Longer Fuse', description: 'Latest first urge appeared later than your previous average.', unlocked: longerFuse, progress: longerFuse ? 1 : 0, target: 1 },
    { id: 'range-unlock', title: 'Range Unlock', description: 'Unlocked a longer trained focus range.', unlocked: rangeUnlocks >= 1, progress: rangeUnlocks, target: 1 },
    { id: 'comeback-rep', title: 'Comeback Rep', description: 'Followed a failed rep with a completed or returned rep.', unlocked: comebackReps >= 1, progress: comebackReps, target: 1 },
  ];

  return items.map(item => ({ ...item, progress: Math.min(item.progress, item.target) }));
}

export function getWeeklySnapshot(sessions: SessionData[], now = Date.now()): WeeklySnapshot {
  const weekSessions = sessions.filter(session => session.startTime >= now - WEEK_MS);
  const focusSessions = getFocusSessions(weekSessions);
  const cleanBest = getCleanReps(weekSessions).reduce((best, session) => Math.max(best, Math.floor(session.durationSeconds / 60)), 0);
  const returnedReps = focusSessions.filter(session => getRepStatus(session) === 'returned').length;
  const failedReps = focusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const urgesCaught = weekSessions.reduce((sum, session) => sum + getUrgeCount(session), 0) + weekSessions.filter(session => session.isEmergencyUrge).length;
  const skillImproved = returnedReps > 0
    ? 'Return'
    : urgesCaught > 0
      ? 'Delay'
      : cleanBest > 0
        ? 'Endurance'
        : focusSessions.length > 0
          ? 'Awareness'
          : 'Baseline';

  return {
    focusReps: focusSessions.length,
    urgesCaught,
    returnedReps,
    failedReps,
    bestCleanMinutes: cleanBest,
    mainEscapeRoute: getTopRoute(focusSessions),
    skillImproved,
  };
}

export function getSessionProgressSignals(session: SessionData) {
  const status = getRepStatus(session);
  const urges = getUrgeCount(session);
  const firstUrge = getFirstUrgeMinute(session);
  const isClean = status === 'completed' && urges === 0 && (!session.unloggedEscape || session.unloggedEscape === 'No');
  const returned = urges > 0 && hasMeaningfulReturn(session) && status === 'returned';
  const signals: string[] = [];

  if (session.isEmergencyUrge) signals.push('30-second urge surf logged.');
  if (urges > 0) signals.push('Awareness rep: you caught the urge instead of letting it stay invisible.');
  if (firstUrge !== null) signals.push(`First urge appeared at minute ${firstUrge}.`);
  if (returned) signals.push('Return rep: you came back after discomfort and kept working.');
  if (status === 'failed' && urges > 0) signals.push('Failed urge rep: you noticed the urge, but the rep broke.');
  if (isClean) signals.push('Clean rep: no urge pause or escape route broke the target.');
  if (session.actualEscapeRoute && session.actualEscapeRoute !== 'None') signals.push(`Pattern data improved: ${session.actualEscapeRoute} was named.`);
  if (status === 'failed' && signals.length === 0) signals.push('Failure signal saved. Future reps can be set up against this pattern.');

  return signals.slice(0, 3);
}

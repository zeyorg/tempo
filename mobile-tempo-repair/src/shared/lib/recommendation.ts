import { EscapeRoute, SessionMode, SessionType, UserState } from '../types';
import { getDailyCapacityRemaining } from './load';
import { getStaminaTracking } from './stamina';
import { MIN_COUNTABLE_FOCUS_REP_SECONDS, getRepStatus } from './trainingMetrics';

export interface SessionRecommendation {
  kind?: 'focus' | 'recovery';
  goal: string;
  type: SessionType;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  durationMinutes: number;
  reason: string;
  why?: string;
  predictedEscapeRoute?: EscapeRoute;
}

function getGoalProfile(trainingGoal: string): Pick<SessionRecommendation, 'goal' | 'type'> {
  switch (trainingGoal) {
    case 'Coding Sprint':
      return { goal: '', type: 'Problem Solving' };
    case 'Exam Prep':
      return { goal: '', type: 'Active Recall' };
    case 'Writing Push':
      return { goal: '', type: 'Writing' };
    case 'Language Learning':
      return { goal: '', type: 'Active Recall' };
    case 'General Focus':
      return { goal: '', type: 'Admin' };
    case 'Hard Work':
    default:
      return { goal: '', type: 'Problem Solving' };
  }
}

export function getRecommendedSession(userState: UserState): SessionRecommendation {
  const sessions = userState.sessions;
  const stamina = getStaminaTracking(sessions);
  const capacity = getDailyCapacityRemaining(sessions);
  const latest = sessions[sessions.length - 1];
  const goalProfile = getGoalProfile(userState.trainingGoal);
  const defaultRoute = userState.preferences?.defaultEscapeRoute;
  const recentCountableFocusSessions = sessions
    .filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery' && session.durationSeconds >= MIN_COUNTABLE_FOCUS_REP_SECONDS);
  const recentTags = recentCountableFocusSessions.slice(-4).flatMap(s => s.reflectionTags || []);
  const hasRecentLowEnergy = recentTags.includes('Low energy');
  const hasRecentTooLong = recentTags.includes('Too long');
  const hasRecentPhone = recentTags.includes('Phone nearby');
  const recentFocusSessions = recentCountableFocusSessions.slice(-5);
  const recentFailures = recentFocusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const recentEscapeRoutes = recentFocusSessions
    .map(session => session.actualEscapeRoute)
    .filter(route => route && route !== 'None');
  const hasRepeatedEscapeRoute = recentEscapeRoutes.some(route =>
    recentEscapeRoutes.filter(item => item === route).length >= 2
  );
  const predictedEscapeRoute = (recentEscapeRoutes[recentEscapeRoutes.length - 1] || defaultRoute) as EscapeRoute | undefined;
  const firstWeekDuration = recentCountableFocusSessions.length === 0
    ? 10
    : recentCountableFocusSessions.length < 3
      ? Math.min(15, userState.preferences?.preferredRepLength || stamina.currentDurationTarget)
      : userState.preferences?.preferredRepLength || stamina.currentDurationTarget;

  if (capacity < 20 || hasRecentLowEnergy || recentFailures >= 2 || hasRepeatedEscapeRoute) {
    return {
      kind: 'recovery',
      goal: 'Take a short recovery reset.',
      type: 'Walk',
      mode: 'Recovery',
      depth: 'Shallow',
      durationMinutes: 15,
      reason: capacity < 20
        ? 'Your attention looks low. Reset before another rep.'
        : recentFailures >= 2
          ? 'A few reps broke down recently. Reset before adding more pressure.'
          : hasRepeatedEscapeRoute
            ? 'The same escape pattern keeps showing up. Reset, then remove that trigger.'
            : 'Recent low-energy signals suggest a reset before more focus work.',
      why: capacity < 20
        ? 'Tempo is recommending recovery because today\'s focus load has used most of your available attention.'
        : recentFailures >= 2
          ? 'Tempo is recommending recovery because at least two of your recent focus reps broke down.'
          : hasRepeatedEscapeRoute
            ? 'Tempo is recommending recovery because the same escape route has repeated in recent reps.'
            : 'Tempo is recommending recovery because your recent notes include low-energy signals.',
    };
  }

  if (latest?.earlyEndReason === 'Overestimated duration' || latest?.earlyEndReason === 'Energy low') {
    return {
      goal: '',
      type: goalProfile.type,
      mode: 'Light',
      depth: 'Deep',
      durationMinutes: Math.max(15, Math.min(25, stamina.currentDurationTarget)),
      predictedEscapeRoute,
      reason: 'Your last signal suggests a smaller win will rebuild momentum.',
      why: 'Tempo is keeping the next rep small because your last rep ended from low energy or an overestimated target.',
    };
  }

  if (capacity < 50) {
    return {
      goal: goalProfile.goal,
      type: goalProfile.type === 'Admin' ? 'Planning' : goalProfile.type,
      mode: 'Moderate',
      depth: 'Deep',
      durationMinutes: Math.min(25, stamina.currentDurationTarget),
      predictedEscapeRoute,
      reason: 'You have room for focus, but a moderate rep keeps the target honest.',
      why: 'Tempo is recommending a moderate focus rep because you still have capacity today, but not enough for a bigger push.',
    };
  }

  if (hasRecentTooLong) {
    return {
      goal: goalProfile.goal,
      type: goalProfile.type,
      mode: 'Light',
      depth: 'Deep',
      durationMinutes: Math.max(15, Math.min(25, stamina.currentDurationTarget)),
      predictedEscapeRoute,
      reason: 'Recent notes say reps ran long. Shorten the target and finish cleanly.',
      why: 'Tempo is shortening the next target because recent notes say the reps felt too long.',
    };
  }

  return {
    goal: goalProfile.goal,
    type: goalProfile.type,
    mode: stamina.currentDurationTarget >= 25 ? 'Moderate' : 'Light',
    depth: 'Deep',
    durationMinutes: firstWeekDuration,
    predictedEscapeRoute,
    reason: hasRecentPhone
      ? 'This matches your trained range. Place the phone face down before starting.'
      : `This matches your current trained range and leaves room to finish cleanly.`,
    why: hasRecentPhone
      ? 'Tempo is using your current trained range and adding phone friction because that signal appeared recently.'
      : 'Tempo is using your current trained range because your recent signals do not require a reset or shorter target.',
  };
}

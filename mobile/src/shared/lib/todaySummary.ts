import { EscapeRoute, SessionData } from '../types';
import { MIN_COUNTABLE_FOCUS_REP_SECONDS, getRepStatus } from './trainingMetrics';
import { todayKey, todayKeyFromTime } from './dateTime';

export function getTodaySummary(sessions: SessionData[]) {
  const today = todayKey();
  const todaySessions = sessions.filter(session => todayKeyFromTime(session.startTime) === today);
  const focusSessions = todaySessions.filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery' && session.durationSeconds >= MIN_COUNTABLE_FOCUS_REP_SECONDS);
  const recoverySessions = todaySessions.filter(session => session.mode === 'Recovery');
  const emergencyUrges = todaySessions.filter(session => session.isEmergencyUrge).length;
  const completed = focusSessions.filter(session => getRepStatus(session) === 'completed').length;
  const returned = focusSessions.filter(session => getRepStatus(session) === 'returned').length;
  const failed = focusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const resetMinutes = recoverySessions.reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const routeCounts = todaySessions.reduce<Record<string, number>>((counts, session) => {
    const route = session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
      ? session.actualEscapeRoute
      : session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None'
        ? session.predictedEscapeRoute
        : undefined;
    if (route) counts[route] = (counts[route] || 0) + 1;
    return counts;
  }, {});
  const mainRoute = Object.entries(routeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const latestRoute = [...todaySessions]
    .sort((a, b) => b.startTime - a.startTime)
    .map(session => session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
      ? session.actualEscapeRoute
      : session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None'
        ? session.predictedEscapeRoute
        : null)
    .find(route => route !== null) as Exclude<EscapeRoute, 'None'> | null;

  return {
    focusCount: focusSessions.length,
    completed,
    returned,
    failed,
    resetMinutes,
    emergencyUrges,
    mainRoute,
    latestRoute,
  };
}

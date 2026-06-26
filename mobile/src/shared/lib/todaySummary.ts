import { SessionData } from '../types';
import { getActualEscapeRoutes } from './escapeRoutes';
import { getRepStatus, getSessionEscapeRoute, isCountableFocusRep } from './trainingMetrics';
import { todayKey, todayKeyFromTime } from './dateTime';

export function getTodaySummary(sessions: SessionData[]) {
  const today = todayKey();
  const todaySessions = sessions.filter(session => todayKeyFromTime(session.startTime) === today);
  const focusSessions = todaySessions.filter(isCountableFocusRep);
  const recoverySessions = todaySessions.filter(session => session.mode === 'Recovery');
  const emergencyUrges = todaySessions.filter(session => session.isEmergencyUrge).length;
  const completed = focusSessions.filter(session => getRepStatus(session) === 'completed').length;
  const returned = focusSessions.filter(session => getRepStatus(session) === 'returned').length;
  const failed = focusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const resetMinutes = recoverySessions.reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const routeCounts = todaySessions.reduce<Record<string, number>>((counts, session) => {
    for (const route of getActualEscapeRoutes(session)) {
      counts[route] = (counts[route] || 0) + 1;
    }
    return counts;
  }, {});
  const mainRoute = Object.entries(routeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const latestRoute = [...todaySessions]
    .sort((a, b) => b.startTime - a.startTime)
    .map(getSessionEscapeRoute)
    .find(route => route !== null) || null;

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

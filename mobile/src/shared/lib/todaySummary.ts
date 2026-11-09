import { SessionData } from '../types';
import { getActualEscapeRoutes } from './escapeRoutes';
import { getRepStatus, getSessionEscapeRoute, getUrgeCount, isCountableFocusRep } from './trainingMetrics';
import { todayKeyFromTime } from './dateTime';

// referenceTime lets a caller ask "today" relative to a specific rep's own
// local day (F-044) rather than the wall-clock day at call time -- a rep
// that started before midnight and is saved just after it still belongs to
// the day the user experienced it on, not the new day's (so far empty) tally.
export function getTodaySummary(sessions: SessionData[], referenceTime: number = Date.now()) {
  const today = todayKeyFromTime(referenceTime);
  const todaySessions = sessions.filter(session => todayKeyFromTime(session.startTime) === today);
  const focusSessions = todaySessions.filter(isCountableFocusRep);
  const recoverySessions = todaySessions.filter(session => session.mode === 'Recovery');
  const emergencyUrges = todaySessions.filter(session => session.isEmergencyUrge).length;
  const completed = focusSessions.filter(session => getRepStatus(session) === 'completed').length;
  const returned = focusSessions.filter(session => getRepStatus(session) === 'returned').length;
  const failed = focusSessions.filter(session => getRepStatus(session) === 'failed').length;
  const focusMinutes = focusSessions.reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const urges = focusSessions.reduce((sum, session) => sum + getUrgeCount(session), 0);
  const resetMinutes = recoverySessions.reduce((sum, session) => sum + Math.round((session.durationSeconds || 0) / 60), 0);
  const routeSessions = todaySessions.filter(session => !session.isEmergencyUrge);
  const routeCounts = routeSessions.reduce<Record<string, number>>((counts, session) => {
    for (const route of getActualEscapeRoutes(session)) {
      counts[route] = (counts[route] || 0) + 1;
    }
    return counts;
  }, {});
  const mainRoute = Object.entries(routeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const latestRoute = [...routeSessions]
    .sort((a, b) => b.startTime - a.startTime)
    .map(getSessionEscapeRoute)
    .find(route => route !== null) || null;

  return {
    focusCount: focusSessions.length,
    completed,
    returned,
    failed,
    focusMinutes,
    urges,
    resetMinutes,
    emergencyUrges,
    mainRoute,
    latestRoute,
  };
}

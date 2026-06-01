import { getFrictionActionsForRoute } from '../constants/friction';
import { EscapeRoute, SessionData } from '../types';
import { getFirstUrgeMinute, getRepStatus, isProtectedRep } from './trainingMetrics';

export interface WeeklyPrescription {
  route: EscapeRoute | null;
  averageFirstUrgeMinute: number | null;
  bestReturn: string;
  frictionActionId?: string;
  frictionActionLabel?: string;
  recommendedDurationMinutes: number;
  protectedReturnRate: number | null;
  line: string;
}

function countRoutes(sessions: SessionData[]) {
  const counts = new Map<EscapeRoute, number>();
  for (const session of sessions) {
    const route = session.actualEscapeRoute && session.actualEscapeRoute !== 'None'
      ? session.actualEscapeRoute
      : session.predictedEscapeRoute && session.predictedEscapeRoute !== 'None'
        ? session.predictedEscapeRoute
        : null;
    if (route) counts.set(route, (counts.get(route) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

export function getWeeklyPrescription(sessions: SessionData[]): WeeklyPrescription {
  const focus = sessions
    .filter(session => !session.isEmergencyUrge && session.mode !== 'Recovery' && !session.isManual && (session.durationSeconds || 0) >= 60)
    .slice(-12);
  const route = countRoutes(focus);
  const firstUrges = focus.map(getFirstUrgeMinute).filter((value): value is number => value !== null);
  const averageFirstUrgeMinute = firstUrges.length
    ? Math.round(firstUrges.reduce((sum, value) => sum + value, 0) / firstUrges.length)
    : null;
  const returned = focus.filter(session => getRepStatus(session) === 'returned');
  const completed = focus.filter(session => getRepStatus(session) === 'completed' || getRepStatus(session) === 'returned');
  const avgDuration = completed.length
    ? Math.round(completed.reduce((sum, session) => sum + (session.targetDurationMinutes || Math.max(5, Math.round((session.durationSeconds || 0) / 60))), 0) / completed.length)
    : 10;
  const recommendedDurationMinutes = Math.max(5, Math.min(25, avgDuration || 10));
  const protectedSessions = focus.filter(isProtectedRep);
  const protectedReturnRate = protectedSessions.length
    ? protectedSessions.filter(session => getRepStatus(session) === 'returned' || getRepStatus(session) === 'completed').length / protectedSessions.length
    : null;
  const frictionAction = route ? getFrictionActionsForRoute(route)[0] : undefined;
  const bestReturn = returned[returned.length - 1]?.returnIntent || returned[returned.length - 1]?.goal || 'Return to the exact task you named';
  const line = route
    ? `This week, protect ${route} before minute ${averageFirstUrgeMinute || 5}. Keep reps at ${recommendedDurationMinutes}m and make the comeback the win.`
    : `Start with ${recommendedDurationMinutes}m reps. The comeback is the rep.`;

  return {
    route,
    averageFirstUrgeMinute,
    bestReturn,
    frictionActionId: frictionAction?.id,
    frictionActionLabel: frictionAction?.label,
    recommendedDurationMinutes,
    protectedReturnRate,
    line,
  };
}

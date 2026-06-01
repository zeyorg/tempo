import { SessionData } from '../types';
import { getUrgeCount } from './trainingMetrics';

export type LogFilter = 'reps' | 'urges' | 'resets' | 'all';

export function getVisibleLogSessions(sessions: SessionData[], filter: LogFilter): SessionData[] {
  return sessions.filter(session => {
    if (!session.isEmergencyUrge && !session.isManual && session.durationSeconds < 60) return false;
    if (filter === 'all') return true;
    if (filter === 'urges') return session.isEmergencyUrge || getUrgeCount(session) > 0;
    if (filter === 'resets') return session.mode === 'Recovery';
    return !session.isEmergencyUrge && session.mode !== 'Recovery';
  });
}

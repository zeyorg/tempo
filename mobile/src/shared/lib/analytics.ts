import { SessionData } from '../types';
import { getStartOfToday, todayKeyFromTime } from './dateTime';
import { calculateNetLoad, isCountableLoadSession } from './load';
import { subDays } from 'date-fns';

export interface DailyLoad {
  date: Date;
  load: number;
}

export function getWeeklyLoadTrend(sessions: SessionData[], weekOffset = 0): DailyLoad[] {
  const result: DailyLoad[] = [];
  const today = subDays(new Date(getStartOfToday()), weekOffset * 7);

  // Get the last 7 days
  for (let i = 6; i >= 0; i--) {
    const targetDate = subDays(today, i);

    // Find the countable load sessions that occurred on this day. Excludes sub-60s
    // reps and emergency urges so the bars match the Focus Tank's own drain math.
    const daySessions = sessions.filter(session =>
      todayKeyFromTime(session.startTime) === todayKeyFromTime(targetDate.getTime()) && isCountableLoadSession(session)
    );

    const dayLoad = calculateNetLoad(daySessions);

    result.push({
      date: targetDate,
      load: dayLoad
    });
  }

  return result;
}

export function calculateSessionEfficiency(session: SessionData): number {
  const actualSeconds = session.durationSeconds || 0;
  // If target is missing, fallback gracefully
  const targetSeconds = (session.targetDurationMinutes || (actualSeconds / 60)) * 60;
  
  if (actualSeconds <= 0) return 0;

  let efficiency = 100;

  if (targetSeconds > 0 && actualSeconds < targetSeconds) {
     efficiency -= ((targetSeconds - actualSeconds) / targetSeconds) * 130;
  }

  const urgePauses = session.pauses?.filter(p => p.type === 'urge') || [];
  const validPauses = session.pauses?.filter(p => p.type === 'valid') || [];

  if (session.pauses) {
     efficiency -= urgePauses.length * 8;
     efficiency -= validPauses.length * 2;
  }

  if (session.rating) {
      if (session.rating.focus === 'Poor') efficiency -= 20;
      if (session.rating.focus === 'Okay') efficiency -= 5;
      if (session.rating.focus === 'Strong') efficiency += 10;

      if (session.rating.distraction === 'High') {
        efficiency -= session.depth === 'Deep' ? 35 : 25;
      }
      if (session.rating.distraction === 'Medium') efficiency -= 20; // Harsher penalty
      if (session.rating.distraction === 'Low') efficiency -= 5;
      if (session.rating.distraction === 'None') efficiency += 15;
  }

  if (targetSeconds > 0 && actualSeconds < targetSeconds) {
    const completionRatio = actualSeconds / targetSeconds;
    const targetCap = completionRatio >= 0.9 ? 92 : completionRatio >= 0.7 ? 78 : 58;
    efficiency = Math.min(efficiency, targetCap);
  }

  if (session.depth === 'Deep' && urgePauses.length > 0) {
    efficiency = Math.min(efficiency, Math.max(45, 94 - ((urgePauses.length - 1) * 6)));
  }

  if (session.depth === 'Deep' && session.rating?.distraction === 'High') {
    efficiency = Math.min(efficiency, 45);
  }

  if (validPauses.length > 0) {
    efficiency = Math.min(efficiency, Math.max(70, 98 - (validPauses.length * 2)));
  }

  if (session.isManual) {
    efficiency = Math.min(efficiency, 85);
  }

  return Math.min(100, Math.max(0, Math.round(efficiency)));
}


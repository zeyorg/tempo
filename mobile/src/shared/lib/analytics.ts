import { SessionData } from '../types';
import { calculateNetLoad, isCountableLoadSession } from './load';
import { subDays, startOfDay, isSameDay } from 'date-fns';

export interface DailyLoad {
  date: Date;
  load: number;
}

export function getWeeklyLoadTrend(sessions: SessionData[]): DailyLoad[] {
  const result: DailyLoad[] = [];
  const today = startOfDay(new Date());

  // Get the last 7 days
  for (let i = 6; i >= 0; i--) {
    const targetDate = subDays(today, i);
    
    // Find the countable load sessions that occurred on this day. Excludes sub-60s
    // reps and emergency urges so the bars match the Focus Tank's own drain math.
    const daySessions = sessions.filter(session =>
      isSameDay(new Date(session.startTime), targetDate) && isCountableLoadSession(session)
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

export function generateCoachInsight(sessions: SessionData[], loadScore: number, dailyRemainingPct?: number): string {
  if (sessions.length === 0) {
    return "Complete your first training session to baseline your cognitive load.";
  }

  const latestSession = sessions[sessions.length - 1];
  const recentSessions = sessions.slice(-6);
  const earlyEnds = recentSessions.filter(s => s.earlyEndReason);
  const recentSevereFocusIssue = [...recentSessions].reverse().find(s =>
    s.depth === 'Deep' &&
    (
      (s.rating?.focus === 'Poor' && s.rating.distraction === 'High') ||
      (s.pauses?.filter(p => p.type === 'urge').length || 0) >= 3
    )
  );
  const ritualSessions = recentSessions.filter(s => s.ritual?.dndOn && s.ritual?.distractingAppsClosed && s.ritual?.deskCleared && s.ritual?.threeBreaths);
  const avgEfficiency = recentSessions.reduce((sum, s) => sum + calculateSessionEfficiency(s), 0) / recentSessions.length;
  const avgUrges = recentSessions.reduce((sum, s) => sum + (s.pauses?.filter(p => p.type === 'urge').length || 0), 0) / recentSessions.length;
  const recentTags = recentSessions.flatMap(s => s.reflectionTags || []);
  
  if (dailyRemainingPct !== undefined && dailyRemainingPct <= 0) {
    return "Today's focus capacity is fully spent. Keep any remaining work shallow and use recovery to protect tomorrow.";
  }

  if (dailyRemainingPct !== undefined && dailyRemainingPct < 20) {
    return "Daily capacity is nearly depleted. If you continue, choose recovery or one small shallow task.";
  }

  if (loadScore > 85) {
    return "Load is very high. Choose recovery now and keep tomorrow lighter.";
  } else if (loadScore > 65) {
    return "Strain is building. Consider lighter admin or review tasks for your next few reps.";
  }

  if (earlyEnds.length >= 2) {
    const latestReason = earlyEnds[earlyEnds.length - 1].earlyEndReason;
    return `A few recent reps ended early. Try a shorter target and a clearer first action next time${latestReason ? `; the last signal was ${latestReason.toLowerCase()}` : ''}.`;
  }

  if (recentTags.filter(tag => tag === 'Phone nearby').length >= 2) {
    return "Phone nearby keeps showing up. Put it out of sight before the next rep and keep the target modest.";
  }

  if (recentTags.filter(tag => tag === 'Too long').length >= 2) {
    return "Recent notes say the reps were too long. Shorten the next target and finish cleanly.";
  }

  if (recentTags.filter(tag => tag === 'Good momentum').length >= 2) {
    return "Good momentum is showing up. Repeat the same setup before adding more duration.";
  }

  if (recentSevereFocusIssue) {
    return "A recent deep rep had heavy distraction. Shrink the next target and remove the easiest trigger before adding more intensity.";
  }

  if (avgUrges > 0 && latestSession.pauses?.some(p => p.type === 'urge')) {
    return "You noticed an urge and returned. That is trainable attention, not failure. Protect the next rep by removing the easiest trigger.";
  }

  if (latestSession.rating?.energyAfter === 'Drained') {
    return `Your last ${latestSession.mode} session left you drained. Try a 15-20 min walk before your next deep work.`;
  }

  if (latestSession.rating?.focus === 'Poor' && latestSession.rating.distraction === 'High') {
    return "Distractions were high recently. Try blocking specific sites or physically moving your phone to another room next time.";
  }

  if (sessions.length >= 3 && ritualSessions.length >= 2 && avgEfficiency >= 75) {
    return "Your prepared sessions are holding up well. Keep the setup light and repeatable before adding more duration.";
  }

  if (sessions.length > 3 && loadScore < 30) {
    return "You have plenty of capacity remaining. It's a great time to tackle a high-intensity Problem Solving or Deep Work session.";
  }

  return "Pacing looks optimal. Keep trusting your training rhythm and protecting your recovery windows.";
}

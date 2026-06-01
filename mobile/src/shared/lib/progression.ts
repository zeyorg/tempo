import { SessionData, UserPreferences } from '../types';
import { calculateSessionEfficiency } from './analytics';

export interface ProgressionInfo {
  personalBest: number; // Max duration in minutes
  averageDuration: number; // in minutes
  averageIntensity: number; // average efficiency percentage
  averageUrges: number; // average urges per session
  deepWorkBlocks: number; // count of perfectly focused sessions
  streak: number; // current daily streak (schedule-aware; rest days never break it)
  brokenStreak: number; // length of the run that just ended, when the streak has lapsed (else 0)
  totalSessions: number;
}

function getLocalDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function isTrainingDay(date: Date, trainingDays?: number[]): boolean {
  if (!trainingDays || trainingDays.length === 0) return true; // unset = train every day
  return trainingDays.includes(date.getDay());
}

/**
 * Counts a streak of training-day completions ending at `anchor`, walking backwards.
 * Rest days are transparent: they neither count toward the streak nor break it, so a
 * weekend off (for a weekday trainer) leaves the chain intact. When `allowPendingToday`
 * is set, the anchor day itself may be unfinished without breaking the streak — a day
 * still in progress shouldn't be punished.
 */
function streakEndingAt(
  anchor: Date,
  daysWithActivity: Set<string>,
  trainingDays: number[] | undefined,
  allowPendingToday: boolean,
): number {
  let streak = 0;
  let step = 0;
  const cursor = new Date(anchor);
  cursor.setHours(0, 0, 0, 0);

  // Guard against unbounded walks on long, unbroken histories (~11 years).
  for (let guard = 0; guard < 4000; guard++) {
    if (!isTrainingDay(cursor, trainingDays)) {
      cursor.setDate(cursor.getDate() - 1);
      step++;
      continue;
    }
    if (daysWithActivity.has(getLocalDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
      step++;
      continue;
    }
    // A training day with no activity.
    if (allowPendingToday && step === 0) {
      cursor.setDate(cursor.getDate() - 1);
      step++;
      continue;
    }
    break;
  }
  return streak;
}

/**
 * Resolves which weekdays count as training days: an explicit `trainingDays` setting wins,
 * otherwise we infer from enabled scheduled reps, otherwise undefined (every day trains).
 */
export function resolveTrainingDays(preferences?: UserPreferences): number[] | undefined {
  if (preferences?.trainingDays && preferences.trainingDays.length > 0) {
    return preferences.trainingDays;
  }
  const enabled = (preferences?.scheduledReps || []).filter(r => r.enabled);
  if (enabled.length > 0) {
    const set = new Set<number>();
    enabled.forEach(r => r.daysOfWeek.forEach(d => set.add(d)));
    if (set.size > 0) return Array.from(set).sort((a, b) => a - b);
  }
  return undefined;
}

export function getProgressionInfo(sessions: SessionData[], trainingDays?: number[]): ProgressionInfo {
  if (sessions.length === 0) {
    return {
      personalBest: 0,
      averageDuration: 0,
      averageIntensity: 0,
      averageUrges: 0,
      deepWorkBlocks: 0,
      streak: 0,
      brokenStreak: 0,
      totalSessions: 0,
    };
  }

  let personalBest = 0;
  let totalDurations = 0;
  let totalEfficiency = 0;
  let totalUrges = 0;
  let deepWorkBlocks = 0;

  const sorted = [...sessions].sort((a, b) => a.startTime - b.startTime);

  for (const session of sorted) {
    const m = Math.floor((session.durationSeconds || 0) / 60);
    totalDurations += m;

    if (m > personalBest) personalBest = m;

    const eff = calculateSessionEfficiency(session);
    totalEfficiency += eff;

    if (session.pauses) {
      totalUrges += session.pauses.filter(p => p.type === 'urge').length;
    }

    if (
      eff === 100 &&
      session.mode === 'Intense' &&
      !session.isManual &&
      (!session.pauses || session.pauses.length === 0) &&
      m >= 25
    ) {
      deepWorkBlocks++;
    }
  }

  const averageDuration = totalDurations / sessions.length;
  const averageIntensity = totalEfficiency / sessions.length;
  const averageUrges = totalUrges / sessions.length;

  // Schedule-aware streak: rest days are transparent, and a day still in progress is grace.
  const daysWithActivity = new Set<string>();
  let lastActiveTime = 0;
  for (const s of sorted) {
    daysWithActivity.add(getLocalDateKey(new Date(s.startTime)));
    if (s.startTime > lastActiveTime) lastActiveTime = s.startTime;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const streak = streakEndingAt(today, daysWithActivity, trainingDays, true);

  // If the chain has lapsed, remember how long the run that just ended was — for comeback copy.
  let brokenStreak = 0;
  if (streak === 0 && lastActiveTime > 0) {
    const lastActive = new Date(lastActiveTime);
    lastActive.setHours(0, 0, 0, 0);
    brokenStreak = streakEndingAt(lastActive, daysWithActivity, trainingDays, false);
  }

  return {
    personalBest,
    averageDuration: Math.round(averageDuration),
    averageIntensity: Math.round(averageIntensity),
    averageUrges: Number(averageUrges.toFixed(1)),
    deepWorkBlocks,
    streak,
    brokenStreak,
    totalSessions: sessions.length,
  };
}

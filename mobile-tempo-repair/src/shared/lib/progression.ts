import { SessionData, UserPreferences } from '../types';
import { calculateSessionEfficiency } from './analytics';

export interface ProgressionInfo {
  level: number;
  currentExp: number;
  levelExpTarget: number;
  totalExp: number;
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

export function calculateSessionExp(session: SessionData): number {
  const durationMins = Math.floor((session.durationSeconds || 0) / 60);
  if (durationMins <= 0) return 0;

  let baseExp = durationMins;
  if (session.isManual) baseExp *= 0.85;

  const isDeepTraining = session.depth === 'Deep' && session.mode !== 'Recovery';
  const nonDeepCredit = session.mode === 'Recovery' ? 0.25 : session.depth === 'Shallow' ? 0.35 : 1;

  // 1. Mode Multiplier
  let modeMult = 1;
  switch (session.mode) {
    case 'Intense': modeMult = 1.5; break;
    case 'Moderate': modeMult = 1.2; break;
    case 'Light': modeMult = 1.0; break;
    case 'Recovery': modeMult = 0.8; break;
  }

  // 2. Efficiency Multiplier
  const eff = calculateSessionEfficiency(session);
  let effMult = 1;
  if (eff >= 95) effMult = 1.3;
  else if (eff >= 80) effMult = 1.1;
  else if (eff >= 50) effMult = 0.8;
  else effMult = 0.4; // heavy penalty for low intensity

    const ritualComplete = session.ritual?.dndOn && session.ritual?.distractingAppsClosed && session.ritual?.deskCleared && session.ritual?.threeBreaths;
  if (ritualComplete && session.depth === 'Deep' && !session.isManual) {
    effMult *= 1.05;
  }

  let challengeMult = 1;
  if (isDeepTraining) {
    if (session.rating?.difficulty === 'Hard') challengeMult += 0.08;
    if (session.rating?.difficulty === 'Easy') challengeMult -= 0.08;
    if (session.rating?.effort === 'High') challengeMult += 0.05;
    if (session.rating?.effort === 'Low') challengeMult -= 0.05;
    if (session.rating?.energyAfter === 'Energized') challengeMult += 0.04;
    if (session.rating?.energyAfter === 'Drained') challengeMult -= 0.08;
  }

  // 3. Clean rep credit for uninterrupted, high-intensity work.
  let isPerfect = false;
  if (
    eff === 100 && 
    session.mode === 'Intense' && 
    session.depth === 'Deep' &&
    !session.isManual &&
    (!session.pauses || session.pauses.length === 0) &&
    durationMins >= 25
  ) {
    isPerfect = true;
  }

  const urgeReturns = session.pauses?.filter(p => p.type === 'urge').length || 0;
  const resilienceBonus = isDeepTraining ? Math.min(10, urgeReturns * 2) : 0;
  const rawExp = (baseExp * nonDeepCredit * modeMult * effMult * Math.max(0.75, challengeMult)) + resilienceBonus;
  return Math.round(isPerfect ? rawExp * 1.5 : rawExp);
}

export function getExpNeededForLevel(level: number): number {
  // Lvl 1: 0 (start)
  // Lvl 2: 100
  // Lvl 3: 250
  // Lvl 4: 450
  // Lvl n: (level-1)^1.5 * 100
  if (level <= 1) return 0;
  return Math.floor(Math.pow(level - 1, 1.5) * 100);
}

export function getProgressionInfo(sessions: SessionData[], trainingDays?: number[]): ProgressionInfo {
  if (sessions.length === 0) {
    return {
      level: 1,
      currentExp: 0,
      levelExpTarget: 100,
      totalExp: 0,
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

  let totalExp = 0;
  let personalBest = 0;
  let totalDurations = 0;
  let totalEfficiency = 0;
  let totalUrges = 0;
  let deepWorkBlocks = 0;
  
  const sorted = [...sessions].sort((a, b) => a.startTime - b.startTime);

  for (const session of sorted) {
    totalExp += calculateSessionExp(session);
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

  let level = 1;
  while (totalExp >= getExpNeededForLevel(level + 1)) {
    level++;
  }

  const expForCurrentLevel = getExpNeededForLevel(level);
  const expForNextLevel = getExpNeededForLevel(level + 1);
  const currentExpInLevel = totalExp - expForCurrentLevel;
  const levelExpTarget = expForNextLevel - expForCurrentLevel;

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
    level,
    currentExp: currentExpInLevel,
    levelExpTarget,
    totalExp,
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

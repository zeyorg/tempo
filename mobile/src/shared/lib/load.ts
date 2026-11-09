import { SessionData, SessionMode } from '../types';
import { getStartOfToday } from './dateTime';
import { capStaminaForPlan, getStaminaTracking } from './stamina';

// Daily Deep Work Capacity
// Based on Cal Newport's Deep Work: human experts cap out at around 4 hours (240 mins) of focus.
// However, beginners do not. We calculate this dynamically based on stamina.
export const DAILY_CAPACITY_POINTS = 240;
export const WEEKLY_CAPACITY_POINTS = 1200;

// Below this percentage, the Focus Tank is considered "low" -- the Start Rep
// button gains visual friction (muted, not blocked) and a completed rep
// started in this state gets a neutral post-rep acknowledgment (TEM-109).
export const LOW_FOCUS_TANK_THRESHOLD_PERCENT = 30;

// Single source of truth for per-minute load factors. Both calculateSessionLoad
// and the Plan screen's cost preview read these via getLoadFactor, so the preview
// can never drift from the real math. Shallow work costs a little (admin still
// taxes you) but far less than any deep rep; Recovery restores.
export const LOAD_FACTORS = {
  shallow: 0.25,
  Light: 0.7,
  Moderate: 1.0,
  Intense: 1.5,
} as const;

export function getLoadFactor(mode: SessionMode, depth: 'Deep' | 'Shallow'): number {
  if (mode === 'Recovery') return -0.75; // Recovery restores capacity regardless of depth.
  if (depth === 'Shallow') return LOAD_FACTORS.shallow;
  return LOAD_FACTORS[mode];
}

// Single source of truth for "does this session move the Focus Tank?". Recovery
// always counts (it restores). Otherwise emergency urges and sub-60s reps do not
// count — matching the app-wide rule (see CLAUDE.md) and the tank breakdown rows,
// so the Focus Tank, its breakdown, and the training-load chart never disagree.
export function isCountableLoadSession(session: SessionData): boolean {
  if (session.mode === 'Recovery') return true;
  return !session.isEmergencyUrge && (session.durationSeconds || 0) >= 60;
}

// Capacity as it stood at the start of a given day — only work earned *before*
// that day counts, since capacity upgrades land the next day. Used for both the
// live tank (today) and historical days in the training-load drill-down.
// Daily Focus Tank capacity unlocked at a given stamina level.
// Level 1 starts at 120 abstract load points; each trained range unlock adds +24, capping at 240.
export function capacityForLevel(level: number) {
  return Math.min(DAILY_CAPACITY_POINTS, 120 + ((level - 1) * 24));
}

export function getDailyCapacityPointsAsOf(sessions: SessionData[], dayStart: number, premium: boolean) {
  const earnedBefore = sessions.filter(session => session.startTime < dayStart);
  const stamina = capStaminaForPlan(getStaminaTracking(earnedBefore), premium);
  return capacityForLevel(stamina.level);
}

export function getDailyCapacityPoints(sessions: SessionData[], premium: boolean) {
  return getDailyCapacityPointsAsOf(sessions, getStartOfToday(), premium);
}

/**
 * Calculates the physiological/cognitive "Strain" of a single session.
 * Volume (duration) x Intensity (modifiers based on ratings).
 */
export function calculateSessionLoad(session: SessionData): number {
  const minutes = (session.durationSeconds ?? 0) / 60;
  if (minutes <= 0) return 0;

  // 1. Base per-minute factor for the planned effort (see LOAD_FACTORS).
  let intensityFactor = getLoadFactor(session.mode, session.depth);

  // 2. Modifier derived from their actual post-session perceived feedback
  // (Only apply modifers if not in recovery mode, or let recovery remain absolute)
  if (session.rating && session.mode !== 'Recovery' && session.depth !== 'Shallow') {
    // Nervous system / energy drain reported by the user post-rep
    if (session.rating.energyAfter === 'Drained') intensityFactor *= 1.2;
    if (session.rating.energyAfter === 'Energized') intensityFactor *= 0.8;
  }

  // Calculate final absolute load points
  return minutes * intensityFactor;
}

// Recovery can restore at most this share of the day's positive load.
export const RECOVERY_CAP_RATIO = 0.3;

/** Splits sessions into total strain (>= 0) and total raw recovery (<= 0, uncapped). */
export function splitLoad(sessions: SessionData[]): { positiveLoad: number; recoveryLoad: number } {
  let positiveLoad = 0;
  let recoveryLoad = 0;
  for (const s of sessions) {
    const load = calculateSessionLoad(s);
    if (load > 0) positiveLoad += load;
    else if (load < 0) recoveryLoad += load;
  }
  return { positiveLoad, recoveryLoad };
}

export function calculateNetLoad(sessions: SessionData[], recoveryCapRatio = RECOVERY_CAP_RATIO): number {
  const { positiveLoad, recoveryLoad } = splitLoad(sessions);
  // Recovery can offset some strain, but cannot create extra capacity.
  const cappedRecovery = Math.max(recoveryLoad, -positiveLoad * recoveryCapRatio);
  return positiveLoad + cappedRecovery;
}

/**
 * Calculates a 0-100 unified gauge score based on rolling 7-day strain.
 */
export function calculateWeeklyLoadScore(sessions: SessionData[]): number {
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

  // Filter for ONLY the last rolling week to keep the score active and fresh.
  // Also gate by isCountableLoadSession (F-137), matching calculateDailyLoad's
  // sibling filter -- otherwise emergency urges and sub-60s reps would inflate
  // this score the moment it gains a call site.
  const recentSessions = sessions.filter(s => s.startTime > sevenDaysAgo && isCountableLoadSession(s));

  const rawWeeklyLoad = calculateNetLoad(recentSessions);
  const weeklyCap = WEEKLY_CAPACITY_POINTS;
  
  const score = Math.round((rawWeeklyLoad / weeklyCap) * 100);
  
  return Math.min(100, Math.max(0, score));
}

/**
 * Calculates the absolute load points accumulated today.
 */
export function calculateDailyLoad(sessions: SessionData[]): number {
  const todaySessions = sessions.filter(s => s.startTime >= getStartOfToday() && isCountableLoadSession(s));
  return calculateNetLoad(todaySessions);
}

/**
 * Returns available daily capacity remaining as a percentage (0 to 100).
 */
export function getDailyCapacityRemaining(sessions: SessionData[], premium: boolean): number {
  const dailyLoad = calculateDailyLoad(sessions);
  const userDailyCap = getDailyCapacityPoints(sessions, premium);
  
  const remaining = Math.min(userDailyCap, Math.max(0, userDailyCap - dailyLoad));
  return Math.round((remaining / userDailyCap) * 100);
}

import { SessionData, SessionMode } from '../types';
import { getStaminaTracking } from './stamina';

// Daily Deep Work Capacity
// Based on Cal Newport's Deep Work: human experts cap out at around 4 hours (240 mins) of focus.
// However, beginners do not. We calculate this dynamically based on stamina.
export const DAILY_CAPACITY_POINTS = 240;
export const WEEKLY_CAPACITY_POINTS = 1200;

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

export function getDailyCapacityPoints(sessions: SessionData[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const earnedBeforeToday = sessions.filter(session => session.startTime < startOfToday);
  const stamina = getStaminaTracking(earnedBeforeToday);
  // Stamina level 1 starts at 120 abstract load points.
  // Each trained range unlock adds +24 points, capping at 240.
  // Capacity upgrades start the next day so work done today cannot refill today's tank.
  return Math.min(DAILY_CAPACITY_POINTS, 120 + ((stamina.level - 1) * 24));
}

export function getWeeklyCapacityPoints(sessions: SessionData[]) {
  return WEEKLY_CAPACITY_POINTS;
}

/**
 * Calculates the physiological/cognitive "Strain" of a single session.
 * Volume (duration) x Intensity (modifiers based on ratings).
 */
export function calculateSessionLoad(session: SessionData): number {
  const minutes = session.durationSeconds / 60;
  if (minutes <= 0) return 0;

  // 1. Base per-minute factor for the planned effort (see LOAD_FACTORS).
  let intensityFactor = getLoadFactor(session.mode, session.depth);

  // 2. Modifier derived from their actual post-session perceived feedback
  // (Only apply modifers if not in recovery mode, or let recovery remain absolute)
  if (session.rating && session.mode !== 'Recovery' && session.depth !== 'Shallow') {
    // Effort level
    if (session.rating.effort === 'High') intensityFactor *= 1.25;
    if (session.rating.effort === 'Low') intensityFactor *= 0.75;

    // Cognitive Difficulty
    if (session.rating.difficulty === 'Hard') intensityFactor *= 1.15;
    if (session.rating.difficulty === 'Easy') intensityFactor *= 0.85;

    // Nervous System / Energy drain
    if (session.rating.energyAfter === 'Drained') intensityFactor *= 1.2;
    if (session.rating.energyAfter === 'Energized') intensityFactor *= 0.8;
  }

  // Calculate final absolute load points
  return minutes * intensityFactor;
}

export function calculateNetLoad(sessions: SessionData[], recoveryCapRatio = 0.3): number {
  const positiveLoad = sessions.reduce((acc, s) => {
    const load = calculateSessionLoad(s);
    return load > 0 ? acc + load : acc;
  }, 0);
  const recoveryLoad = sessions.reduce((acc, s) => {
    const load = calculateSessionLoad(s);
    return load < 0 ? acc + load : acc;
  }, 0);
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
  
  // Filter for ONLY the last rolling week to keep the score active and fresh
  const recentSessions = sessions.filter(s => s.startTime > sevenDaysAgo);
  
  const rawWeeklyLoad = calculateNetLoad(recentSessions);
  const weeklyCap = getWeeklyCapacityPoints(sessions);
  
  const score = Math.round((rawWeeklyLoad / weeklyCap) * 100);
  
  return Math.min(100, Math.max(0, score));
}

/**
 * Calculates the absolute load points accumulated today.
 */
export function calculateDailyLoad(sessions: SessionData[]): number {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  
  const todaySessions = sessions.filter(s => s.startTime >= startOfToday);
  return calculateNetLoad(todaySessions);
}

/**
 * Returns available daily capacity remaining as a percentage (0 to 100).
 */
export function getDailyCapacityRemaining(sessions: SessionData[]): number {
  const dailyLoad = calculateDailyLoad(sessions);
  const userDailyCap = getDailyCapacityPoints(sessions);
  
  const remaining = Math.min(userDailyCap, Math.max(0, userDailyCap - dailyLoad));
  return Math.round((remaining / userDailyCap) * 100);
}

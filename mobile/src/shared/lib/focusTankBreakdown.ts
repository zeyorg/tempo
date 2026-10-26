import { addDays } from 'date-fns';
import { getModeLabel } from '../constants/session';
import { SessionData } from '../types';
import { COLORS } from './colors';
import { getStartOfToday } from './dateTime';
import { calculateDailyLoad, calculateNetLoad, calculateSessionLoad, getDailyCapacityPoints, getDailyCapacityPointsAsOf, getDailyCapacityRemaining, getLoadFactor, isCountableLoadSession } from './load';

export type FocusTankBreakdownRow =
  | {
      kind: 'rep';
      id: string;
      label: string;
      durationCost: number;
      modeLabel: string;
      intensityDelta: number | null;
      intensityDeltaRaw: number;
      ratingsDelta: number | null;
      totalCost: number;
    }
  | {
      kind: 'recovery';
      id: string;
      label: string;
      restoredPoints: number;
    };

export interface FocusTankBreakdown {
  rows: FocusTankBreakdownRow[];
  usedPoints: number;
  capacityPoints: number;
  remainingPercent: number;
}

export type FocusTankCapacityTier = 'good' | 'warm' | 'low';

export function getFocusTankCapacityFill(remainingPercent: number): { tier: FocusTankCapacityTier; color: string } {
  if (remainingPercent >= 60) return { tier: 'good', color: COLORS.sage };
  if (remainingPercent >= 30) return { tier: 'warm', color: COLORS.clay };
  return { tier: 'low', color: COLORS.rust };
}

export { getStartOfToday } from './dateTime';

export function formatSignedPoints(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0 pts';
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded)} pts`;
}

function roundDisplayPoints(value: number): number {
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

function buildBreakdownRows(daySessions: SessionData[]): FocusTankBreakdownRow[] {
  let repNumber = 0;

  // Mirror calculateNetLoad's 30%-of-positive-load recovery cap exactly (F-065)
  // -- otherwise a Recovery row's raw, uncapped session load overstates what it
  // actually restored once the cap binds, disagreeing with the header's used/
  // remaining total (which already applies this same cap via calculateNetLoad).
  const positiveLoad = daySessions.reduce((sum, s) => {
    const load = calculateSessionLoad(s);
    return load > 0 ? sum + load : sum;
  }, 0);
  const rawRecoveryLoad = daySessions.reduce((sum, s) => {
    const load = calculateSessionLoad(s);
    return load < 0 ? sum + load : sum;
  }, 0);
  const cappedRecoveryLoad = Math.max(rawRecoveryLoad, -positiveLoad * 0.3);
  // Scales each individual recovery session's raw load down by the same ratio
  // the aggregate cap applies, so the rows' sum reconciles exactly with the
  // capped total. 1 (no scaling) when the cap doesn't bind or there's no
  // recovery load at all.
  const recoveryCapScale = rawRecoveryLoad < 0 ? cappedRecoveryLoad / rawRecoveryLoad : 1;

  return daySessions.map((session): FocusTankBreakdownRow => {
    const minutes = (session.durationSeconds || 0) / 60;
    const total = calculateSessionLoad(session);

    if (session.mode === 'Recovery') {
      const cappedTotal = total * recoveryCapScale;
      return {
        kind: 'recovery',
        id: session.id,
        label: `Recovery · ${formatSignedPoints(cappedTotal)} restored`,
        restoredPoints: Math.abs(Math.round(cappedTotal)),
      };
    }

    repNumber += 1;
    const intensityFactor = getLoadFactor(session.mode, session.depth);
    const durationCost = Math.round(minutes);
    const rawIntensityDelta = minutes * (intensityFactor - 1);
    const ratingsDelta = session.rating ? roundDisplayPoints(total - (minutes * intensityFactor)) : null;

    return {
      kind: 'rep',
      id: session.id,
      label: `Rep ${repNumber} · ${Math.round(minutes)}m · ${getModeLabel(session.mode)}`,
      durationCost,
      modeLabel: getModeLabel(session.mode),
      intensityDelta: intensityFactor === 1 ? null : roundDisplayPoints(rawIntensityDelta),
      intensityDeltaRaw: rawIntensityDelta,
      ratingsDelta,
      totalCost: roundDisplayPoints(total),
    };
  });
}

function getTodayFocusLoadSessions(sessions: SessionData[], now = Date.now()): SessionData[] {
  const startOfToday = getStartOfToday(now);
  return sessions
    .filter(session => session.startTime >= startOfToday && isCountableLoadSession(session))
    .sort((a, b) => a.startTime - b.startTime);
}

export function buildFocusTankBreakdown(sessions: SessionData[], premium: boolean, now = Date.now()): FocusTankBreakdown {
  return {
    rows: buildBreakdownRows(getTodayFocusLoadSessions(sessions, now)),
    usedPoints: roundDisplayPoints(calculateDailyLoad(sessions)),
    capacityPoints: roundDisplayPoints(getDailyCapacityPoints(sessions, premium)),
    remainingPercent: getDailyCapacityRemaining(sessions, premium),
  };
}

// Countable load sessions that fall on the single day starting at `dayStart`.
export function getFocusLoadSessionsForDay(sessions: SessionData[], dayStart: number): SessionData[] {
  // Calendar-day-safe "+1 day" (date-fns `addDays` respects local DST
  // transitions), not a fixed 24h millisecond add -- a fixed 24h step lands an
  // hour into the next calendar day on a 23h spring-forward day, or an hour
  // short of it on a 25h fall-back day, mis-scoping which sessions count
  // toward that day's Focus Tank (F-008).
  const dayEnd = addDays(new Date(dayStart), 1).getTime();
  return sessions
    .filter(session => session.startTime >= dayStart && session.startTime < dayEnd && isCountableLoadSession(session))
    .sort((a, b) => a.startTime - b.startTime);
}

// Focus Tank breakdown for an arbitrary past day (the training-load bar drill-down).
// Used points, capacity, and remaining are all scoped to that day's tank.
export function buildFocusTankBreakdownForDay(sessions: SessionData[], dayStart: number, premium: boolean): FocusTankBreakdown {
  const daySessions = getFocusLoadSessionsForDay(sessions, dayStart);
  const usedPoints = roundDisplayPoints(calculateNetLoad(daySessions));
  const capacityPoints = roundDisplayPoints(getDailyCapacityPointsAsOf(sessions, dayStart, premium));
  const remainingPercent = capacityPoints > 0
    ? Math.round((Math.max(0, Math.min(capacityPoints, capacityPoints - usedPoints)) / capacityPoints) * 100)
    : 0;

  return {
    rows: buildBreakdownRows(daySessions),
    usedPoints,
    capacityPoints,
    remainingPercent,
  };
}

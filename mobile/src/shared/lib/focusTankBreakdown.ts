import { getModeLabel } from '../constants/session';
import { SessionData } from '../types';
import { calculateDailyLoad, calculateSessionLoad, getDailyCapacityPoints, getDailyCapacityRemaining, getLoadFactor } from './load';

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

export function getStartOfToday(now = Date.now()): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function getTodayFocusLoadSessions(sessions: SessionData[], now = Date.now()): SessionData[] {
  const startOfToday = getStartOfToday(now);
  return sessions
    .filter(session => {
      if (session.startTime < startOfToday) return false;
      if (session.mode === 'Recovery') return true;
      return !session.isEmergencyUrge && (session.durationSeconds || 0) >= 60;
    })
    .sort((a, b) => a.startTime - b.startTime);
}

export function formatSignedPoints(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0 pts';
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded)} pts`;
}

function roundDisplayPoints(value: number): number {
  const rounded = Math.round(value);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function buildFocusTankBreakdown(sessions: SessionData[], now = Date.now()): FocusTankBreakdown {
  const todaySessions = getTodayFocusLoadSessions(sessions, now);
  let repNumber = 0;

  const rows = todaySessions.map((session): FocusTankBreakdownRow => {
    const minutes = (session.durationSeconds || 0) / 60;
    const total = calculateSessionLoad(session);

    if (session.mode === 'Recovery') {
      return {
        kind: 'recovery',
        id: session.id,
        label: `Recovery · ${formatSignedPoints(total)} restored`,
        restoredPoints: Math.abs(Math.round(total)),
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

  return {
    rows,
    usedPoints: roundDisplayPoints(calculateDailyLoad(sessions)),
    capacityPoints: roundDisplayPoints(getDailyCapacityPoints(sessions)),
    remainingPercent: getDailyCapacityRemaining(sessions),
  };
}

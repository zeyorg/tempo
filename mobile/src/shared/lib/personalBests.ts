import { SessionData } from '../types';
import { capStaminaForPlan, getStaminaTracking } from './stamina';
import {
  canSaveAsClean,
  getFirstUrgeMinute,
  getRepStatus,
  getUrgeCount,
  getValidPauseCount,
  isCountableFocusRep,
} from './trainingMetrics';
import { getActualEscapeRoutes } from './escapeRoutes';

export type PersonalBestKind = 'range' | 'fuse' | 'clean' | 'returns';

export interface PersonalBest {
  kind: PersonalBestKind;
  /** Short banner line, e.g. "Longest fuse yet". */
  label: string;
  /** One supporting clause, e.g. "First urge held off until minute 9." */
  detail: string;
}

function isCleanRep(session: SessionData): boolean {
  return (
    isCountableFocusRep(session) &&
    getRepStatus(session) === 'completed' &&
    canSaveAsClean(getUrgeCount(session), getActualEscapeRoutes(session).length) &&
    getValidPauseCount(session) === 0
  );
}

function dayKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export interface PersonalRecord {
  kind: PersonalBestKind;
  /** Short record name, e.g. "Longest fuse". */
  label: string;
  /** The record value, formatted for display, e.g. "9m" or "42m". */
  value: string;
}

/**
 * Current personal records snapshot for the YOU screen, in order of how hard-won
 * each milestone is: trained range, longest fuse, longest clean rep, best
 * comeback day. Only records with real data are returned, so empty / low-data
 * accounts render nothing rather than zeros.
 */
export function getPersonalRecords(sessions: SessionData[]): PersonalRecord[] {
  const focus = sessions.filter(isCountableFocusRep);
  if (focus.length === 0) return [];

  const records: PersonalRecord[] = [];

  // Trained range is already safe -- getStaminaTracking excludes manual sessions
  // from level credit internally.
  const range = getStaminaTracking(sessions).currentDurationTarget;
  if (range > 0) {
    records.push({ kind: 'range', label: 'Trained range', value: `${range}m` });
  }

  // Fuse/clean/returns must exclude manual (backfilled) entries -- a user never
  // lived through a manual log today, so it must not set a personal record any
  // more than it should count toward challenges or stamina (F-130; mirrors the
  // existing !isManual guard in stamina.ts/urgeInsights.ts/logFilters.ts).
  const liveFocus = focus.filter(s => !s.isManual);

  const fuses = liveFocus.map(getFirstUrgeMinute).filter((value): value is number => value !== null);
  if (fuses.length > 0) {
    records.push({ kind: 'fuse', label: 'Longest first urge', value: `${Math.max(...fuses)}m` });
  }

  const longestClean = liveFocus.filter(isCleanRep).reduce((best, s) => Math.max(best, Math.floor(s.durationSeconds / 60)), 0);
  if (longestClean > 0) {
    records.push({ kind: 'clean', label: 'Longest clean rep', value: `${longestClean}m` });
  }

  const returnsByDay = liveFocus.reduce<Record<string, number>>((acc, s) => {
    if (getRepStatus(s) !== 'returned') return acc;
    const key = dayKey(s.startTime);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const bestReturnDay = Math.max(0, ...Object.values(returnsByDay));
  if (bestReturnDay > 0) {
    records.push({ kind: 'returns', label: 'Best comeback day', value: String(bestReturnDay) });
  }

  return records;
}

/**
 * Detect the single most meaningful personal best that `newSession` just set,
 * given everything that came before it. Returns null when the rep ties or trails
 * prior bests, so the celebration only crowns genuine milestones.
 *
 * Priority is by how hard-won the milestone is: a new trained range first, then a
 * longer first urge, then a longer clean rep, then a new daily return record.
 */
export function detectPersonalBest(
  priorSessions: SessionData[],
  newSession: SessionData,
  premium: boolean,
): PersonalBest | null {
  // 1. New trained range — the rarest, most structural milestone.
  const prevLevel = capStaminaForPlan(getStaminaTracking(priorSessions), premium).level;
  const nextStamina = capStaminaForPlan(getStaminaTracking([...priorSessions, newSession]), premium);
  if (nextStamina.level > prevLevel) {
    return {
      kind: 'range',
      label: 'New range unlocked',
      detail: `You're now training at ${nextStamina.currentDurationTarget}-minute reps.`,
    };
  }

  if (!isCountableFocusRep(newSession)) return null;

  // A manual/backfilled entry never happened live today -- it must not fire the
  // fuse/clean/returns celebration any more than it should set a record in
  // getPersonalRecords above (F-130). The trained-range milestone above is
  // unaffected: getStaminaTracking already excludes manual sessions from level
  // credit internally.
  if (newSession.isManual) return null;

  const priorFocus = priorSessions.filter(isCountableFocusRep).filter(s => !s.isManual);

  // 2. Longest first urge — held attention longer than ever before the first urge.
  const newFuse = getFirstUrgeMinute(newSession);
  if (newFuse !== null) {
    const priorFuses = priorFocus
      .map(getFirstUrgeMinute)
      .filter((value): value is number => value !== null);
    if (priorFuses.length > 0 && newFuse > Math.max(...priorFuses)) {
      return {
        kind: 'fuse',
        label: 'Longest first urge yet',
        detail: `You held off the first urge until minute ${newFuse}.`,
      };
    }
  }

  // 3. Longest clean rep — a full target rep, no urge, no escape.
  if (isCleanRep(newSession)) {
    const newCleanMinutes = Math.floor(newSession.durationSeconds / 60);
    const priorCleanBest = priorFocus
      .filter(isCleanRep)
      .reduce((best, s) => Math.max(best, Math.floor(s.durationSeconds / 60)), 0);
    if (newCleanMinutes > priorCleanBest && priorCleanBest > 0) {
      return {
        kind: 'clean',
        label: 'Longest clean rep',
        detail: `${newCleanMinutes} minutes, start to finish, no urge.`,
      };
    }
  }

  // 4. Most returns in a day — a new single-day comeback record (needs >= 2).
  if (getRepStatus(newSession) === 'returned') {
    const today = dayKey(newSession.startTime);
    const returnsToday =
      priorFocus.filter(s => dayKey(s.startTime) === today && getRepStatus(s) === 'returned').length + 1;
    if (returnsToday >= 2) {
      const priorDayCounts = priorFocus.reduce<Record<string, number>>((acc, s) => {
        if (getRepStatus(s) !== 'returned') return acc;
        const key = dayKey(s.startTime);
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
      const priorBest = Math.max(0, ...Object.entries(priorDayCounts).filter(([k]) => k !== today).map(([, v]) => v));
      if (returnsToday > priorBest) {
        return {
          kind: 'returns',
          label: 'Most comebacks in a day',
          detail: `${returnsToday} returns after an urge today.`,
        };
      }
    }
  }

  return null;
}

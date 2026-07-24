import { ChallengeProgress, SessionData, UserState } from '../types';
import { todayKey, todayKeyFromTime } from './dateTime';
import { getFocusRepMetrics, getRepStatus } from './trainingMetrics';

export interface ChallengeDefinition {
  id: string;
  name: string;
  description: string;
  target: number;
  durationDays: number;
  computeProgress: (sessions: SessionData[], startDate: string) => number;
}

function dateKeyDaysFromStart(startDate: string, day: number): string {
  const [y, m, d] = startDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + day);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function isAfterOrEqual(a: string, b: string) {
  return a >= b;
}

function sessionsInWindow(sessions: SessionData[], startDate: string, days: number) {
  const endDate = dateKeyDaysFromStart(startDate, days);
  return sessions.filter(s => {
    const key = todayKeyFromTime(s.startTime);
    return isAfterOrEqual(key, startDate) && key < endDate;
  });
}

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'starter-3day',
    name: '3-day starter',
    description: 'Log one focus rep per day for 3 days.',
    target: 3,
    durationDays: 3,
    computeProgress: (sessions, startDate) => {
      const window = sessionsInWindow(sessions, startDate, 3);
      const focus = window.filter(s => !s.isEmergencyUrge && s.mode !== 'Recovery' && s.durationSeconds >= 60);
      const days = new Set(focus.map(s => todayKeyFromTime(s.startTime)));
      return Math.min(3, days.size);
    },
  },
  {
    id: 'return-trio',
    name: 'Return Trio',
    description: 'Return after an urge 3 times this week.',
    target: 3,
    durationDays: 7,
    computeProgress: (sessions, startDate) => {
      const window = sessionsInWindow(sessions, startDate, 7);
      return Math.min(3, window.filter(s => getRepStatus(s) === 'returned').length);
    },
  },
  {
    id: 'deep-cut',
    name: 'Deep Cut',
    description: 'Complete one rep of 45 minutes or more without escaping.',
    target: 1,
    durationDays: 30,
    computeProgress: (sessions, startDate) => {
      const window = sessionsInWindow(sessions, startDate, 30);
      return Math.min(1, window.filter(s =>
        s.durationSeconds >= 45 * 60 &&
        getRepStatus(s) === 'completed' &&
        !s.isEmergencyUrge &&
        s.mode !== 'Recovery'
      ).length);
    },
  },
];

export function getChallengeById(id: string): ChallengeDefinition | undefined {
  return CHALLENGES.find(c => c.id === id);
}

export interface ActiveChallengeView {
  definition: ChallengeDefinition;
  progress: number;
  target: number;
  ratio: number;
  isComplete: boolean;
}

export function getActiveChallengeViews(userState: UserState): ActiveChallengeView[] {
  const list = userState.activeChallenges || [];
  return list
    .map(item => {
      const def = getChallengeById(item.id);
      if (!def) return null;
      const progress = def.computeProgress(userState.sessions, item.startDate);
      return {
        definition: def,
        progress,
        target: def.target,
        ratio: def.target > 0 ? progress / def.target : 0,
        isComplete: progress >= def.target,
      };
    })
    .filter((v): v is ActiveChallengeView => v !== null);
}

export function getSuggestedChallenge(userState: UserState): ChallengeDefinition | null {
  const activeIds = new Set((userState.activeChallenges || []).map(c => c.id));
  const completedIds = new Set((userState.completedChallenges || []).map(c => c.id));
  const metrics = getFocusRepMetrics(userState.sessions);
  // Suggest 3-day starter first for new users
  if (metrics.totalReps < 5 && !activeIds.has('starter-3day') && !completedIds.has('starter-3day')) {
    return CHALLENGES[0];
  }
  if (!activeIds.has('return-trio') && !completedIds.has('return-trio') && metrics.urgesHandled > 0) return CHALLENGES[1];
  // Deep Cut requires 10+ total reps; Return Trio requires at least one urge handled
  return CHALLENGES.find(c => {
    if (activeIds.has(c.id) || completedIds.has(c.id)) return false;
    if (c.id === 'return-trio' && metrics.urgesHandled <= 0) return false;
    if (c.id === 'deep-cut' && metrics.totalReps < 10) return false;
    return true;
  }) || null;
}

export function startChallenge(userState: UserState, challengeId: string): UserState {
  if ((userState.activeChallenges || []).some(c => c.id === challengeId)) return userState;
  const def = getChallengeById(challengeId);
  if (!def) return userState;
  const next: ChallengeProgress = { id: challengeId, startDate: todayKey(), progress: 0 };
  return { ...userState, activeChallenges: [...(userState.activeChallenges || []), next] };
}

export function syncChallengeProgress(userState: UserState): {
  state: UserState;
  newlyCompleted: ChallengeDefinition[];
} {
  const active = userState.activeChallenges || [];
  const completed = userState.completedChallenges || [];
  const newlyCompleted: ChallengeDefinition[] = [];
  const remaining: ChallengeProgress[] = [];
  const newCompleted: ChallengeProgress[] = [...completed];

  for (const item of active) {
    const def = getChallengeById(item.id);
    if (!def) {
      // Drop unknown challenge IDs (e.g. removed challenges like phone-free-5)
      continue;
    }
    const progress = def.computeProgress(userState.sessions, item.startDate);
    if (progress >= def.target) {
      newlyCompleted.push(def);
      newCompleted.push({ ...item, progress, completedAt: Date.now() });
    } else {
      remaining.push({ ...item, progress });
    }
  }

  return {
    state: { ...userState, activeChallenges: remaining, completedChallenges: newCompleted },
    newlyCompleted,
  };
}

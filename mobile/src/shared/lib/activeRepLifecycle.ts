import type { AppStateStatus } from 'react-native';
import type { RepOutcome, SessionData } from '../types';
import { hasMeaningfulReturn } from './trainingMetrics';

export const BACKGROUND_CHECK_THRESHOLD_SECONDS = 20;
export const BACKGROUND_AUTO_END_SECONDS = 30 * 60;

export function shouldStartAwayTracking(nextState: AppStateStatus): boolean {
  return nextState === 'background';
}

export function shouldShowBackgroundCheck(durationSeconds: number): boolean {
  return durationSeconds >= BACKGROUND_CHECK_THRESHOLD_SECONDS;
}

export function shouldAutoEndBackgroundedRep(durationSeconds: number): boolean {
  return durationSeconds >= BACKGROUND_AUTO_END_SECONDS;
}

export function didReachTarget(session: Partial<SessionData>): boolean {
  const targetSeconds = (session.targetDurationMinutes || 0) * 60;
  return targetSeconds > 0 && (session.durationSeconds || 0) >= targetSeconds;
}

export function deriveLiveRepOutcome(activeSession: Partial<SessionData>): RepOutcome {
  if (activeSession.outcome === 'failed') return 'failed';

  const pauses = activeSession.pauses || [];
  const hasUrgePause = pauses.some(p => p.type === 'urge');
  const hasMeaningfulBackgroundPause = pauses.some(
    p => p.type === 'background' && (p.durationSeconds ?? 0) >= BACKGROUND_CHECK_THRESHOLD_SECONDS,
  );

  if (hasUrgePause) {
    return hasMeaningfulReturn(activeSession as SessionData) ? 'returned' : 'failed';
  }

  if (hasMeaningfulBackgroundPause && !didReachTarget(activeSession)) {
    return 'failed';
  }

  return 'completed';
}

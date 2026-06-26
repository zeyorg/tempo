import type { AppStateStatus } from 'react-native';
import type { RepOutcome, SessionData, UserPreferences } from '../types';
import { hasMeaningfulReturn } from './trainingMetrics';

export const BACKGROUND_CHECK_THRESHOLD_SECONDS = 30;
export const BACKGROUND_STRONG_CHECK_SECONDS = 2 * 60;
export const BACKGROUND_RETURN_NOTIFICATION_SECONDS = 3 * 60;
export const BACKGROUND_LIKELY_ESCAPE_SECONDS = 10 * 60;
export const BACKGROUND_AUTO_END_SECONDS = 30 * 60;

export type BackgroundReturnZone = 'soft' | 'strong' | 'likelyEscape' | 'autoEnded';

export function shouldStartAwayTracking(nextState: AppStateStatus): boolean {
  return nextState === 'background';
}

export function shouldShowBackgroundCheck(durationSeconds: number): boolean {
  return durationSeconds >= BACKGROUND_CHECK_THRESHOLD_SECONDS;
}

export function shouldScheduleBackgroundReturnNudge(preferences?: UserPreferences): boolean {
  return preferences?.notificationsEnabled === true;
}

export function shouldAutoEndBackgroundedRep(durationSeconds: number): boolean {
  return durationSeconds >= BACKGROUND_AUTO_END_SECONDS;
}

export function getBackgroundReturnZone(durationSeconds: number): BackgroundReturnZone {
  if (durationSeconds >= BACKGROUND_AUTO_END_SECONDS) return 'autoEnded';
  if (durationSeconds >= BACKGROUND_LIKELY_ESCAPE_SECONDS) return 'likelyEscape';
  if (durationSeconds >= BACKGROUND_STRONG_CHECK_SECONDS) return 'strong';
  return 'soft';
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

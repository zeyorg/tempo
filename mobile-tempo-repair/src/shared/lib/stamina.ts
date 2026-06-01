import { SessionData } from '../types';
import { calculateSessionEfficiency } from './analytics';

export interface StaminaLevelInfo {
  level: number;
  durationTarget: number; // in minutes
  completionsRequired: number;
}

// Progressive ladder: smaller jumps at the bottom (less intimidating onboarding),
// escalating rep requirements as duration grows (real difficulty curve).
export const STAMINA_LEVELS: StaminaLevelInfo[] = [
  { level: 1, durationTarget: 15, completionsRequired: 2 },
  { level: 2, durationTarget: 20, completionsRequired: 3 },
  { level: 3, durationTarget: 30, completionsRequired: 3 },
  { level: 4, durationTarget: 45, completionsRequired: 4 },
  { level: 5, durationTarget: 60, completionsRequired: 5 },
  { level: 6, durationTarget: 75, completionsRequired: 5 },
  { level: 7, durationTarget: 90, completionsRequired: 6 },
  { level: 8, durationTarget: 120, completionsRequired: 7 },
  { level: 9, durationTarget: 150, completionsRequired: 0 }, // peak — no advancement
];

// Demotion safety valve: after this many consecutive failed attempts at the
// current level target (since the last successful clean rep), the user is eased
// back down one tier. Prevents the dashboard from accusing someone who fell off.
const DEMOTION_FAIL_THRESHOLD = 4;

export function getStaminaTracking(sessions: SessionData[]) {
  let currentLevelIdx = 0;
  let completionsAtCurrentLevel = 0;
  let consecutiveFailsAtCurrentLevel = 0;
  let demotedAt: number | null = null; // index in sorted[] when demotion last fired

  const sorted = [...sessions].sort((a, b) => a.startTime - b.startTime);

  sorted.forEach((session, idx) => {
    const eff = calculateSessionEfficiency(session);
    const target = session.targetDurationMinutes || 15;
    const actual = (session.durationSeconds || 0) / 60;

    const currentLevel = STAMINA_LEVELS[currentLevelIdx];

    // Stamina is trained by deep work. Manual logs help, but only as partial credit.
    const isStaminaWork = session.depth === 'Deep' && session.mode !== 'Recovery';
    if (!isStaminaWork) return;

    const attemptedAtLevel = target >= currentLevel.durationTarget;
    const isClean = actual >= target * 0.9 && eff >= 70;

    if (attemptedAtLevel && isClean) {
      completionsAtCurrentLevel += session.isManual ? 0.5 : 1;
      consecutiveFailsAtCurrentLevel = 0;

      if (
        currentLevel.completionsRequired > 0 &&
        completionsAtCurrentLevel >= currentLevel.completionsRequired &&
        currentLevelIdx < STAMINA_LEVELS.length - 1
      ) {
        currentLevelIdx++;
        completionsAtCurrentLevel = 0;
        consecutiveFailsAtCurrentLevel = 0;
      }
    } else if (attemptedAtLevel) {
      // Tried at current target or harder, didn't clear the bar.
      consecutiveFailsAtCurrentLevel += 1;
      if (
        consecutiveFailsAtCurrentLevel >= DEMOTION_FAIL_THRESHOLD &&
        currentLevelIdx > 0
      ) {
        currentLevelIdx -= 1;
        completionsAtCurrentLevel = 0;
        consecutiveFailsAtCurrentLevel = 0;
        demotedAt = idx;
      }
    }
    // Sessions below current target are ignored for both progress and fail count.
  });

  const currentLevelInfo = STAMINA_LEVELS[currentLevelIdx];
  const isMaxLvl = currentLevelIdx === STAMINA_LEVELS.length - 1;
  const reachTarget = isMaxLvl ? currentLevelInfo.durationTarget : STAMINA_LEVELS[currentLevelIdx + 1].durationTarget;

  // "Recently softened" if the demotion happened in the last 3 sessions —
  // gives the UI a chance to show a gentle message.
  const recentlySoftened = demotedAt !== null && sorted.length - demotedAt <= 3;

  return {
    level: currentLevelInfo.level,
    currentDurationTarget: currentLevelInfo.durationTarget,
    completionsHit: completionsAtCurrentLevel,
    completionsRequired: currentLevelInfo.completionsRequired,
    isMaxLvl,
    reachTarget,
    recentlySoftened,
    failsTowardDemotion: consecutiveFailsAtCurrentLevel,
    demotionThreshold: DEMOTION_FAIL_THRESHOLD,
  };
}

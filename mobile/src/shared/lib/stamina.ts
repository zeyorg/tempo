import { SessionData } from '../types';
import { FREE_MAX_LEVEL } from '../constants/premiumGate';
import { getRepStatus } from './trainingMetrics';

export interface StaminaLevelInfo {
  level: number;
  durationTarget: number; // in minutes
  completionsRequired: number;
}

// Progressive ladder: smaller jumps at the bottom, steeper rep requirements as duration grows.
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

// Display names per level, indexed by level - 1. Shared with the Stamina Ladder UI.
export const LEVEL_NAMES = ['Starter', 'Warm-up', 'Builder', 'Steady', 'Focused', 'Deep Work', 'Expert', 'Elite', 'Peak'];

export function getLevelName(level: number): string {
  return LEVEL_NAMES[level - 1] ?? 'Starter';
}

export interface LevelUpPayload {
  prevLevel: number;
  nextLevel: number;
  prevName: string;
  nextName: string;
  newTarget: number; // the new level's duration target in minutes
  nextCompletionsRequired: number; // pips toward the climb beyond the new level
  isMax: boolean;
}

// Compares stamina before/after a saved rep. Returns a payload only on an actual level increase.
export function buildLevelUpPayload(
  prev: ReturnType<typeof getStaminaTracking>,
  next: ReturnType<typeof getStaminaTracking>,
): LevelUpPayload | null {
  if (next.level <= prev.level) return null;
  return {
    prevLevel: prev.level,
    nextLevel: next.level,
    prevName: getLevelName(prev.level),
    nextName: getLevelName(next.level),
    newTarget: next.currentDurationTarget,
    nextCompletionsRequired: next.completionsRequired,
    isMax: next.level === STAMINA_LEVELS[STAMINA_LEVELS.length - 1].level,
  };
}

// Rolling window demotion: look at the last DEMOTION_WINDOW at-level live attempts.
// Each attempt scores: completed=1.0, returned=0.5, failed=0.
// If the sum drops below DEMOTION_MIN_CLEAN, ease back one tier.
// This catches sustained struggling without punishing a single bad day.
const DEMOTION_WINDOW = 6;
const DEMOTION_MIN_CLEAN = 3.0; // need ≥ 3.0 weighted score out of 6 to hold level

export function getStaminaTracking(sessions: SessionData[]) {
  let currentLevelIdx = 0;
  // Level-up counter: always a whole number (live reps only, 1 per rep regardless of outcome).
  let completionsAtCurrentLevel = 0;
  let demotedAt: number | null = null;

  // Rolling buffer of quality scores for demotion sensitivity.
  // Uses weighted values (completed=1.0, returned=0.5) so sustained low quality triggers
  // a soft demotion even when the user is getting pip credit for returning.
  // Cleared on level-up or demotion.
  let recentAttemptScores: number[] = [];

  const sorted = [...sessions].sort((a, b) => a.startTime - b.startTime);

  sorted.forEach((session, idx) => {
    const target = session.targetDurationMinutes || 15;
    const actualMinutes = (session.durationSeconds || 0) / 60;
    const currentLevel = STAMINA_LEVELS[currentLevelIdx];

    // Only Deep, non-Recovery sessions train stamina.
    const isStaminaWork = session.depth === 'Deep' && session.mode !== 'Recovery';
    if (!isStaminaWork) return;

    // Both the planned target AND the actual duration must reach the level threshold.
    // Planned target alone is insufficient — a rep ended early at 7 min of a 15-min target
    // should not count toward the 15-min level even if outcome was 'completed'.
    const attemptedAtLevel = target >= currentLevel.durationTarget && actualMinutes >= currentLevel.durationTarget;
    if (!attemptedAtLevel) return;

    const status = getRepStatus(session);

    // ── Level-up credit ──────────────────────────────────────────────────────
    // Manual logs are historical records, not live training — they don't move the ring.
    // Live completed AND live returned each count as 1 full pip.
    // Tempo's core thesis: the return IS the rep. It earns equal advancement credit.
    // Quality is checked separately via the demotion window below.
    if (!session.isManual) {
      if (status === 'completed' || status === 'returned') {
        completionsAtCurrentLevel += 1;
      }
      // failed = 0 pips
    }

    // ── Demotion quality score ───────────────────────────────────────────────
    // Only live sessions feed the demotion window.
    // Weighted differently from level-up credit: completed > returned > failed.
    // This ensures you can't hold a high level purely on returns over time.
    if (!session.isManual) {
      let demotionScore: number;
      if (status === 'completed') {
        demotionScore = 1.0;
      } else if (status === 'returned') {
        demotionScore = 0.5;
      } else {
        demotionScore = 0;
      }
      recentAttemptScores = [...recentAttemptScores, demotionScore].slice(-DEMOTION_WINDOW);
    }

    // ── Level-up check ───────────────────────────────────────────────────────
    if (
      currentLevel.completionsRequired > 0 &&
      completionsAtCurrentLevel >= currentLevel.completionsRequired &&
      currentLevelIdx < STAMINA_LEVELS.length - 1
    ) {
      currentLevelIdx++;
      completionsAtCurrentLevel = 0;
      recentAttemptScores = [];
      return;
    }

    // ── Demotion check ───────────────────────────────────────────────────────
    // Only fires once we have a full window of data.
    if (recentAttemptScores.length >= DEMOTION_WINDOW && currentLevelIdx > 0) {
      const effectiveClean = recentAttemptScores.reduce((sum, s) => sum + s, 0);
      if (effectiveClean < DEMOTION_MIN_CLEAN) {
        currentLevelIdx -= 1;
        completionsAtCurrentLevel = 0;
        recentAttemptScores = [];
        demotedAt = idx;
      }
    }
  });

  const currentLevelInfo = STAMINA_LEVELS[currentLevelIdx];
  const isMaxLvl = currentLevelIdx === STAMINA_LEVELS.length - 1;
  const reachTarget = isMaxLvl
    ? currentLevelInfo.durationTarget
    : STAMINA_LEVELS[currentLevelIdx + 1].durationTarget;

  // "Recently softened" if demotion happened in the last 3 sessions.
  const recentlySoftened = demotedAt !== null && sorted.length - demotedAt <= 3;

  // Consistently drained: last 3 at-level Deep sessions all ended with Drained energy.
  // Surfaced as a UI coaching nudge — not used for auto-demotion.
  const atLevelDeepSessions = sorted.filter(
    s =>
      s.depth === 'Deep' &&
      s.mode !== 'Recovery' &&
      (s.targetDurationMinutes || 15) >= currentLevelInfo.durationTarget,
  );
  const lastThreeAtLevel = atLevelDeepSessions.slice(-3);
  const consistentlyDrained =
    lastThreeAtLevel.length >= 3 &&
    lastThreeAtLevel.every(s => s.rating?.energyAfter === 'Drained');

  return {
    level: currentLevelInfo.level,
    currentDurationTarget: currentLevelInfo.durationTarget,
    completionsHit: completionsAtCurrentLevel, // always a whole number
    completionsRequired: currentLevelInfo.completionsRequired,
    isMaxLvl,
    reachTarget,
    recentlySoftened,
    consistentlyDrained,
    failsTowardDemotion: 0,
    demotionThreshold: DEMOTION_WINDOW,
  };
}

export type StaminaTracking = ReturnType<typeof getStaminaTracking>;

// Display and award cap only: stored sessions are untouched, so a lapsed Premium user keeps their progress.
export function isLevelLocked(level: number, premium: boolean): boolean {
  return !premium && level > FREE_MAX_LEVEL;
}

export function capStaminaForPlan(stamina: StaminaTracking, premium: boolean): StaminaTracking {
  if (premium || stamina.level < FREE_MAX_LEVEL) return stamina;
  // At the free cap the ring reads full and no next rung exists.
  const top = STAMINA_LEVELS[FREE_MAX_LEVEL - 1];
  return {
    ...stamina,
    level: top.level,
    currentDurationTarget: top.durationTarget,
    completionsHit: top.completionsRequired,
    completionsRequired: top.completionsRequired,
    isMaxLvl: true,
    reachTarget: top.durationTarget,
  };
}

// Short on-ramps always available regardless of level (quick / low-energy / warmup reps).
const DURATION_ANCHORS = [5, 10];

// Cumulative duration ladder for the Plan-rep menu:
//   [5, 10] anchors + every stamina rung unlocked so far + the next rung you're climbing to.
// Grows by one rung each level-up and never removes an option — leveling up *unlocks* a length.
// De-duplicated and sorted ascending. (Custom durations are unioned in by the screen.)
export function getDurationLadder(stamina: ReturnType<typeof getStaminaTracking>): number[] {
  const unlocked = STAMINA_LEVELS.filter(l => l.level <= stamina.level).map(l => l.durationTarget);
  // Look up the next level by value, not array index, so the ladder is robust to reordering.
  // isMaxLvl also marks the free cap, so a capped user is offered no next rung.
  const nextLevel = stamina.isMaxLvl ? undefined : STAMINA_LEVELS.find(l => l.level === stamina.level + 1);
  const nextRung = nextLevel ? [nextLevel.durationTarget] : [];
  return Array.from(new Set([...DURATION_ANCHORS, ...unlocked, ...nextRung])).sort((a, b) => a - b);
}

// Nearest ladder value to a recommendation — used to highlight/pre-select a chip
// without inserting a transient value that would make the chip set fluctuate.
export function snapToLadder(minutes: number, ladder: number[]): number {
  if (ladder.length === 0) return minutes;
  return ladder.reduce(
    (best, v) => (Math.abs(v - minutes) < Math.abs(best - minutes) ? v : best),
    ladder[0],
  );
}

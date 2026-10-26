import { SessionMode, SessionType, UserState } from '../types';
import { getDailyCapacityRemaining } from './load';
import { capStaminaForPlan, getStaminaTracking } from './stamina';
import { getRepStatus, isCountableFocusRep } from './trainingMetrics';

export interface SessionRecommendation {
  kind?: 'focus' | 'recovery';
  goal: string;
  type: SessionType;
  mode: SessionMode;
  depth: 'Deep' | 'Shallow';
  durationMinutes: number;
  reason: string;
  why?: string;
  category?: string;
  /** ScheduledRep.id this recommendation fulfills, if it came from a due scheduled rep. */
  scheduledRepId?: string;
}

export const QUICK_REP_GOAL = 'Focus rep';

// ── Private helpers ───────────────────────────────────────────────────────────

// UserState.sessions is contractually oldest-to-newest (see supabase/merge.ts),
// but a cloud pull is the one place that contract can be violated in practice.
// Every tail operation below (slice(-n), findLast, [length - 1]) depends on it,
// so both public entry points normalize their input rather than trusting it.
export function sortSessionsChronologically<T extends { startTime: number }>(sessions: readonly T[]): T[] {
  return [...sessions].sort((a, b) => a.startTime - b.startTime);
}

function findLast<T>(items: T[], predicate: (item: T) => boolean): T | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    if (predicate(items[i])) return items[i];
  }
  return undefined;
}

// Median duration (minutes) of the last 10 countable focus reps.
// Returns null when fewer than 3 exist — not enough history to trust a pattern.
function getRecentMedianDuration(sessions: UserState['sessions']): number | null {
  const durations = [...sessions]
    .filter(isCountableFocusRep)
    .slice(-10)
    .map(s => Math.round((s.durationSeconds || 0) / 60));

  if (durations.length < 3) return null;

  const sorted = [...durations].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

// Acute:Chronic Workload Ratio — acute minutes (last 7 days) vs chronic weekly avg (last 28 days).
// Safe zone: 0.8–1.3. Returns 1.0 (neutral) when history is too thin to be meaningful.
function getACWR(sessions: UserState['sessions']): number {
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  const twentyEightDaysAgo = now - 28 * 24 * 60 * 60 * 1000;

  const countable = sessions.filter(isCountableFocusRep);
  const chronicSessions = countable.filter(s => s.startTime >= twentyEightDaysAgo);
  if (chronicSessions.length < 3) return 1.0;

  const acuteMinutes = countable
    .filter(s => s.startTime >= sevenDaysAgo)
    .reduce((sum, s) => sum + (s.durationSeconds || 0) / 60, 0);

  const chronicMinutes = chronicSessions.reduce((sum, s) => sum + (s.durationSeconds || 0) / 60, 0);
  const chronicWeeklyAvg = chronicMinutes / 4;
  if (chronicWeeklyAvg === 0) return 0;

  return acuteMinutes / chronicWeeklyAvg;
}

// Suggested duration in minutes:
//   - Starts from recent median (or stamina target if history is thin)
//   - Adjusts down 20% on overreaching (ACWR > 1.3), under-training (ACWR < 0.8), or signals
//   - Adjusts down harder on overestimated-last (cap at 25m)
//   - Caps at 25m when tank is low, and always at the stamina ceiling
//   - Rounded to the nearest 5 for clean display
function computeSuggestedDuration(
  recentMedian: number | null,
  staminaTarget: number,
  acwr: number,
  hasNegativeSignals: boolean,
  overestimatedLast: boolean,
  lowCapacity: boolean,
): number {
  const base = recentMedian ?? staminaTarget;

  let suggested: number;
  if (overestimatedLast) {
    // Last rep broke down — conservative target to rebuild momentum.
    suggested = Math.max(15, Math.min(25, base * 0.7));
  } else if (hasNegativeSignals || acwr > 1.3 || acwr < 0.8) {
    // Soft pullback: overreaching, under-training, or negative signal.
    suggested = Math.max(15, base * 0.8);
  } else {
    suggested = base;
  }

  // Low tank: keep the rep short so it doesn't overdraw.
  if (lowCapacity && suggested > 25) suggested = 25;

  // Hard bounds: never above stamina ceiling, never below 15m.
  suggested = Math.max(15, Math.min(suggested, staminaTarget));

  return Math.round(suggested / 5) * 5;
}

// Suggest an intensity mode from the 3 active stops: Light / Moderate / Intense.
// (Shallow is never auto-suggested — users pick it manually for admin work.)
//
// Priority order:
//  1. Negative signals or ACWR spike → Light
//  2. Duration ceiling: ≥60m or <25m → Light (inverse relationship: long = low intensity)
//  3. Hard-easy alternation: after Intense or Moderate → Light
//  4. Daily Intense budget: only one Intense session per day (Newport depth budget)
//  5. 80/20 polarized check: Intense only after 2 Light reps with <2 Intense in last 10
//  6. Default for rested medium-duration session → Moderate
function computeSuggestedMode(
  sessions: UserState['sessions'],
  duration: number,
  acwr: number,
  hasNegativeSignals: boolean,
): SessionMode {
  // 1. Override conditions → Light
  if (hasNegativeSignals || acwr > 1.3) return 'Light';

  // 2. Duration bands: very short (<25m) or very long (≥60m) → Light.
  //    Short reps don't sustain the cognitive load Moderate/Intense requires;
  //    long reps risk overextension and should be run light until proven.
  if (duration >= 60 || duration < 25) return 'Light';

  // 3. Hard-easy alternation: never follow a hard or moderate session with another.
  const lastCountable = findLast(sessions, isCountableFocusRep);
  const lastMode = lastCountable?.mode;
  if (lastMode === 'Intense' || lastMode === 'Moderate') return 'Light';

  // 4 & 5. One Intense per day + 80/20 gate.
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const hasIntenseToday = sessions.some(
    s => s.startTime >= todayStart.getTime() && s.mode === 'Intense' && isCountableFocusRep(s),
  );

  if (!hasIntenseToday) {
    const last10 = [...sessions].filter(isCountableFocusRep).slice(-10);
    const last2 = last10.slice(-2);
    const last2AllLight = last2.length >= 2 && last2.every(s => s.mode === 'Light');
    const intenseInLast10 = last10.filter(s => s.mode === 'Intense').length;

    // Needs history (≥5 sessions), two recent light reps, and headroom in the 80/20 budget.
    if (last10.length >= 5 && last2AllLight && intenseInLast10 < 2) return 'Intense';
  }

  // 6. Default for rested, medium-duration session.
  return 'Moderate';
}

// ── Public API ────────────────────────────────────────────────────────────────

export function getQuickRepDefaults(userState: UserState, premium: boolean): SessionRecommendation {
  const sessions = sortSessionsChronologically(userState.sessions);
  const stamina = capStaminaForPlan(getStaminaTracking(sessions), premium);
  const recentMedian = getRecentMedianDuration(sessions);
  const acwr = getACWR(sessions);

  const durationMinutes = computeSuggestedDuration(
    recentMedian, stamina.currentDurationTarget, acwr, false, false, false,
  );
  const mode = computeSuggestedMode(sessions, durationMinutes, acwr, false);

  return {
    kind: 'focus',
    goal: QUICK_REP_GOAL,
    type: 'Focus',
    mode,
    depth: 'Deep',
    durationMinutes,
    reason: recentMedian != null
      ? 'Quick Rep is set to your recent rep pattern.'
      : 'Quick Rep uses your current trained range so starting stays light.',
    why: 'Tempo starts a focus rep quickly while keeping Plan Session available for full setup.',
  };
}

export function getRecommendedSession(userState: UserState, premium: boolean): SessionRecommendation {
  const sessions = sortSessionsChronologically(userState.sessions);
  const stamina = capStaminaForPlan(getStaminaTracking(sessions), premium);
  const capacity = getDailyCapacityRemaining(sessions, premium);
  const latest = sessions[sessions.length - 1];
  const recentCountable = sessions.filter(isCountableFocusRep);

  // A completed reset (any length) clears the slate: only signals since the
  // last one should be able to re-trigger the recovery recommendation. This
  // scoped list feeds the recovery trigger only -- lastCountable below stays
  // unscoped so duration/mode suggestions still reflect what actually
  // happened last, reset or no reset.
  const lastResetEnd = findLast(sessions, s => s.mode === 'Recovery')?.endTime ?? 0;
  const recentSinceReset = recentCountable.filter(s => s.startTime >= lastResetEnd);
  const recentTags = recentSinceReset.slice(-4).flatMap(s => s.reflectionTags || []);

  const hasRecentLowEnergy = recentTags.includes('Low energy');
  const hasRecentTooLong = recentTags.includes('Too long');
  const hasRecentPhone = recentTags.includes('Phone nearby');
  const recentFailures = recentSinceReset.slice(-5).filter(s => getRepStatus(s) === 'failed').length;

  // Recovery: tank empty, sustained low energy, or repeated failures.
  if (capacity < 30 || hasRecentLowEnergy || recentFailures >= 2) {
    return {
      kind: 'recovery',
      goal: 'Take a short recovery reset.',
      type: 'Recovery',
      mode: 'Recovery',
      depth: 'Shallow',
      durationMinutes: 15,
      reason: capacity < 30
        ? 'Your tank is running low. A reset sets up a better next rep.'
        : recentFailures >= 2
          ? 'A few reps broke down recently. Reset before adding more pressure.'
          : 'Recent low-energy signals suggest a reset before more focus work.',
      why: capacity < 30
        ? "Tempo is recommending recovery because today's focus load has used most of your available attention."
        : recentFailures >= 2
          ? 'Tempo is recommending recovery because at least two of your recent focus reps broke down.'
          : 'Tempo is recommending recovery because your recent notes include low-energy signals.',
    };
  }

  const recentMedian = getRecentMedianDuration(sessions);
  const acwr = getACWR(sessions);
  const lastCountable = recentCountable[recentCountable.length - 1];
  const overestimatedLast =
    lastCountable?.earlyEndReason === 'Overestimated duration' || lastCountable?.earlyEndReason === 'Energy low';
  const lowCapacity = capacity < 50;

  // Negative signals influence duration and mode (below the recovery threshold).
  const hasNegativeSignals = hasRecentTooLong || overestimatedLast;

  const durationMinutes = computeSuggestedDuration(
    recentMedian,
    stamina.currentDurationTarget,
    acwr,
    hasNegativeSignals,
    overestimatedLast,
    lowCapacity,
  );

  const mode = computeSuggestedMode(sessions, durationMinutes, acwr, hasNegativeSignals);

  // F-141: this priority order must match computeSuggestedDuration/computeSuggestedMode's
  // own priority (overestimatedLast hardest override, then acwr>1.3 overreach protection,
  // then acwr<0.8, then hasRecentTooLong -- all of which actually change durationMinutes/mode)
  // with hasRecentPhone checked LAST, since it never affects hasNegativeSignals (see above)
  // and so never changes the computed number -- it used to be checked first, which could
  // claim a duration "matches your recent pattern" when overreach protection, not the
  // recent pattern, was what actually produced it.
  const reason = overestimatedLast
    ? 'Your last signal suggests a smaller win will rebuild momentum.'
    : acwr > 1.3
      ? 'You pushed hard recently. A lighter load today protects the pattern.'
      : acwr < 0.8
        ? 'Easing back in after a lighter week. Build back to your rhythm.'
        : hasRecentTooLong
          ? 'Recent reps ran long. Shorten the target and finish cleanly.'
          : hasRecentPhone
            ? 'This matches your recent pattern. Place the phone face down before starting.'
            : 'This matches your recent pattern and leaves room to finish cleanly.';

  const why = overestimatedLast
    ? 'Tempo is keeping the next rep small because your last rep ended from low energy or an overestimated target.'
    : acwr > 1.3
      ? 'Tempo is pulling back because your acute load this week is higher than your trained baseline.'
      : acwr < 0.8
        ? 'Tempo is suggesting a conservative target because your training volume has been low this week.'
        : hasRecentTooLong
          ? 'Tempo is shortening the next target because recent notes say the reps felt too long.'
          : hasRecentPhone
            ? 'Tempo is using your recent pattern and adding a phone reminder because that signal appeared recently.'
            : 'Tempo is using your recent pattern because your recent signals do not require a reset or shorter target.';

  return {
    goal: '',
    type: 'Focus',
    mode,
    depth: 'Deep',
    durationMinutes,
    reason,
    why,
  };
}

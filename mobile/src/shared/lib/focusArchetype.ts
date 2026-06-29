import { EscapeRoute, FocusArchetypeLabel } from '../types';

export type { FocusArchetypeLabel as ArchetypeLabel };

export interface ArchetypeResult {
  label: FocusArchetypeLabel;
  baselineScore: number; // 0–100, derived from inputs
  projectedReturns: number; // returns expected over 30 days at this frequency
  blurb: string; // one derived fact using Tempo vocabulary
}

interface ArchetypeInput {
  frequency?: number | null; // 1-7 days per week
  focusGoal?: string | null;
  escapeRoutes?: EscapeRoute[] | null;
}

// Digital routes → short, impulsive exits
const QUICK_ROUTES: EscapeRoute[] = ['Phone', 'Short-form content'];
// Internal / vague routes → drift is harder to notice and interrupt
const MIND_ROUTES: EscapeRoute[] = ['Fatigue', 'Anxiety'];
// Work-adjacent routes → urges that feel productive
const WORK_ROUTES: EscapeRoute[] = ['Email', 'Task switching'];

export function compute({ frequency, focusGoal, escapeRoutes }: ArchetypeInput): ArchetypeResult {
  const normalizedFrequency = typeof frequency === 'number' && Number.isFinite(frequency) ? Math.round(frequency) : 3;
  const weeklyReps = Math.max(1, Math.min(7, normalizedFrequency));
  const routes = escapeRoutes ?? [];

  const quickCount = routes.filter(r => QUICK_ROUTES.includes(r as EscapeRoute)).length;
  const mindCount = routes.filter(r => MIND_ROUTES.includes(r as EscapeRoute)).length;
  const workCount = routes.filter(r => WORK_ROUTES.includes(r as EscapeRoute)).length;

  // freqBonus: 30 at 1×/week, 65 at daily — linear across 1-7
  const freqBonus = Math.round(((weeklyReps - 1) / 6) * 35) + 30;
  const goalBonus = focusGoal ? 15 : 0;
  const routePenalty = Math.min(quickCount * 5 + mindCount * 7 + workCount * 3, 20);
  const baselineScore = Math.min(100, Math.max(0, freqBonus + goalBonus - routePenalty));

  // projectedReturns: ~80% of reps produce a return at this stage (optimistic baseline)
  const projectedReturns = Math.round(weeklyReps * 4 * 0.8); // 4 weeks × return rate

  // Archetype: deterministic mapping
  // "Other" carries no signal — only named routes drive the label.
  const hasNamedRoutes = quickCount + mindCount + workCount > 0;
  let label: FocusArchetypeLabel;
  let blurb: string;

  if (quickCount >= 1 && quickCount >= mindCount && quickCount >= workCount) {
    label = 'Quick-Slip';
    blurb = 'Most urges arrive in the first 6 minutes. Phone-driven exits are your signature escape route.';
  } else if (mindCount >= 1 && mindCount >= quickCount && mindCount >= workCount) {
    label = 'Mind-Wanderer';
    blurb = 'Your urges often start inside the body. Fatigue or anxiety pulls focus before you notice the drift.';
  } else if (workCount >= 1 && workCount >= quickCount && workCount >= mindCount) {
    label = 'Steady-Climber';
    blurb = 'Your escapes tend to feel productive. Email and task switches are the hardest urges to catch.';
  } else {
    label = 'Scattered-Starter';
    // "Other only" or no named routes — don't treat this as a failure state
    blurb = hasNamedRoutes
      ? 'Your urge pattern is still forming. A few reps will reveal your signature drift.'
      : 'Your escape is personal. Tempo will learn your drift pattern from your first few reps.';
  }

  return { label, baselineScore, projectedReturns, blurb };
}

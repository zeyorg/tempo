import { EscapeRoute } from '../types';

export type ArchetypeLabel = 'Quick-Slip' | 'Mind-Wanderer' | 'Steady-Climber' | 'Scattered-Starter';

export interface ArchetypeResult {
  label: ArchetypeLabel;
  baselineScore: number; // 0–100, derived from inputs
  projectedReturns: number; // returns expected over 30 days at this frequency
  blurb: string; // one derived fact using Tempo vocabulary
}

interface ArchetypeInput {
  frequency?: '3x' | '5x' | 'daily' | null;
  focusGoal?: string | null;
  escapeRoutes?: EscapeRoute[] | null;
}

// Weekly rep counts per frequency
const WEEKLY_REPS: Record<'3x' | '5x' | 'daily', number> = { '3x': 3, '5x': 5, daily: 7 };

// Digital routes → short, impulsive exits
const QUICK_ROUTES: EscapeRoute[] = ['Phone', 'Short-form content'];
// Internal / vague routes → drift is harder to notice and interrupt
const MIND_ROUTES: EscapeRoute[] = ['Fatigue', 'Anxiety'];
// Work-adjacent routes → urges that feel productive
const WORK_ROUTES: EscapeRoute[] = ['Email', 'Task switching'];

export function compute({ frequency, focusGoal, escapeRoutes }: ArchetypeInput): ArchetypeResult {
  const freq = frequency ?? '3x';
  const routes = escapeRoutes ?? [];
  const weeklyReps = WEEKLY_REPS[freq];

  const quickCount = routes.filter(r => QUICK_ROUTES.includes(r as EscapeRoute)).length;
  const mindCount = routes.filter(r => MIND_ROUTES.includes(r as EscapeRoute)).length;
  const workCount = routes.filter(r => WORK_ROUTES.includes(r as EscapeRoute)).length;

  // baselineScore: frequency and having a clear goal both lift the score
  const freqBonus = { '3x': 30, '5x': 50, daily: 65 }[freq];
  const goalBonus = focusGoal ? 15 : 0;
  const routePenalty = Math.min(quickCount * 5 + mindCount * 7 + workCount * 3, 20);
  const baselineScore = Math.min(100, Math.max(0, freqBonus + goalBonus - routePenalty));

  // projectedReturns: ~80% of reps produce a return at this stage (optimistic baseline)
  const projectedReturns = Math.round(weeklyReps * 4 * 0.8); // 4 weeks × return rate

  // Archetype: deterministic mapping
  let label: ArchetypeLabel;
  let blurb: string;

  if (quickCount >= 1 && quickCount >= mindCount && quickCount >= workCount) {
    label = 'Quick-Slip';
    blurb = 'Most urges arrive in the first 6 min — phone-driven exits are your signature escape route.';
  } else if (mindCount >= 1 && mindCount >= quickCount && mindCount >= workCount) {
    label = 'Mind-Wanderer';
    blurb = 'Your urges often start internal — fatigue or anxiety pulls focus before you notice the drift.';
  } else if (workCount >= 1 && workCount >= quickCount && workCount >= mindCount) {
    label = 'Steady-Climber';
    blurb = 'Your escapes tend to feel productive — email and task switches are the hardest urges to catch.';
  } else {
    label = 'Scattered-Starter';
    blurb = 'Your urge pattern is still forming — a few reps will reveal your signature drift.';
  }

  return { label, baselineScore, projectedReturns, blurb };
}

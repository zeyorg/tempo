// Free users stop at this level. Levels above it need Premium.
export const FREE_MAX_LEVEL = 4;

export const PREMIUM_GATE_HEADLINE = 'Train your focus with better insights.';

export const PREMIUM_GATE_SUBHEAD =
  'See what pulls you away and how often you come back.';

export function getPremiumGateCtaLabel(trialDays: number): string {
  return `Start ${trialDays}-day free trial`;
}

export const PREMIUM_GATE_LOCKED_ANALYTICS_TITLE = 'Premium analytics preview';

export const PREMIUM_GATE_LOCKED_ANALYTICS_BODY =
  'Sample reps preview the training data Premium unlocks: your trends, urge patterns, records, and history.';

export const PREMIUM_GATE_PREVIEW_SECTIONS = ['Return trend', 'Urge timing', 'Records', 'History'] as const;

export const PREMIUM_GATE_FEATURE_GROUPS = [
  {
    title: 'Return trends',
    detail: 'See whether coming back is getting easier.',
  },
  {
    title: 'Urge patterns',
    detail: 'Learn when and where escapes usually begin.',
  },
] as const;

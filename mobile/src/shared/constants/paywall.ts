import { getPremiumGateCtaLabel } from './premiumGate';

export const PAYWALL_PLANS = ['annual', 'monthly', 'weekly'] as const;
export type PaywallPlan = (typeof PAYWALL_PLANS)[number];
export type PaywallChoice = PaywallPlan | 'free';

export type PaywallPlanOption = {
  id: PaywallPlan;
  label: string;
  billing: string;
  primaryPrice: string;
  primaryCadence: string;
  badge?: string;
};

export const PAYWALL_TRIAL = {
  trialDays: 7,
  reminderDay: 5,
  reminderTiming: '2 days before billing',
  accessLabel: 'Start training with Premium today.',
} as const;

// The plan's store price and the day its trial ends, as the purchase reports them.
export type TrialTerms = { localizedPrice: string; endsAt?: Date };

// RevenueCat can confirm a trial, rule it out, or fail to answer. "unknown" must not claim a charge today.
export type TrialEligibility = 'eligible' | 'ineligible' | 'unknown';
type TrialEligibilityInput = TrialEligibility | boolean;

function normalizeTrialEligibility(value: TrialEligibilityInput | undefined): TrialEligibility {
  if (value === true) return 'eligible';
  if (value === false || value === undefined) return 'ineligible';
  return value;
}

export type PaywallPresentationCopy = {
  ctaLabel: string;
  priceSubline: string;
  trialBadge: string;
  confirmationTitle: string;
  confirmationSubhead: string;
  confirmationCtaLabel: string;
  confirmationCloseLabel: string;
  exitDescription: string;
  weeklyPlanTitle: string;
  weeklyPlanDetail: (billing: string) => string;
  exitCtaLabel: string;
  exitFootnote: string;
};

// Keep all paywall state copy in one model so purchase copy cannot drift from PAYWALL_TRIAL.
// The optional arguments make the contract testable with a changed trial
// length without changing the configured product value.
export function getPaywallCtaLabel(
  trialDays: number = PAYWALL_TRIAL.trialDays,
  trialEligibility: TrialEligibilityInput = false,
): string {
  return normalizeTrialEligibility(trialEligibility) === 'eligible' ? getPremiumGateCtaLabel(trialDays) : 'Continue to purchase';
}

export function getPaywallPresentationCopy(
  trialDays: number = PAYWALL_TRIAL.trialDays,
  trialEligibility: TrialEligibilityInput = false,
  weeklyTrialEligibility: TrialEligibilityInput = false,
): PaywallPresentationCopy {
  const eligibility = normalizeTrialEligibility(trialEligibility);
  const weeklyEligibility = normalizeTrialEligibility(weeklyTrialEligibility);
  const ctaLabel = getPaywallCtaLabel(trialDays, eligibility);

  const weeklyPlanDetail = weeklyEligibility === 'eligible'
    ? (billing: string) => `${trialDays} days free, then ${billing}. Cancel anytime.`
    : weeklyEligibility === 'unknown'
      ? (billing: string) => `${billing}. The App Store shows any trial before you confirm. Cancel anytime.`
      : (billing: string) => `${billing} billed today. Cancel anytime.`;
  const exitDescription = weeklyEligibility === 'eligible'
    ? 'You can keep training for free. If the annual plan felt like too much, start with the weekly trial instead.'
    : 'You can keep training for free. Review the App Store price before choosing a weekly plan.';
  const exitFootnote = weeklyEligibility === 'eligible'
    ? `${trialDays}-day trial applies before billing starts. No charge today.`
    : weeklyEligibility === 'unknown'
      ? 'The App Store will show the final price and any free trial before you confirm.'
      : 'Billing starts today at the App Store price shown. Cancel anytime.';

  // Only confirmed eligibility may promise a trial or a charge today.
  const trialCopy = eligibility === 'eligible'
    ? {
      trialBadge: `${trialDays}-day free trial`,
      confirmationTitle: 'How your trial works.',
      confirmationSubhead: 'Review the trial and billing details before the final tap.',
      confirmationCloseLabel: 'Close trial confirmation',
    }
    : {
      trialBadge: 'Subscription plan',
      confirmationTitle: 'Review your subscription.',
      confirmationSubhead: eligibility === 'unknown'
        ? 'The App Store will show the final price and any free trial before you confirm.'
        : 'Billing starts today at the App Store price shown.',
      confirmationCloseLabel: 'Close subscription confirmation',
    };

  return {
    ctaLabel,
    priceSubline: 'No commitment · cancel anytime',
    ...trialCopy,
    confirmationCtaLabel: ctaLabel,
    exitDescription,
    weeklyPlanTitle: weeklyEligibility === 'eligible' ? 'Weekly trial' : 'Weekly plan',
    weeklyPlanDetail,
    exitCtaLabel: getPaywallCtaLabel(trialDays, weeklyEligibility),
    exitFootnote,
  };
}

// Keep the existing exports as the render-time defaults used by PaywallView.
// They now all derive from the same configured mode/trial model.
export const PAYWALL_CTA_LABEL = getPaywallCtaLabel();
export const PAYWALL_PRICE_SUBLINE = getPaywallPresentationCopy().priceSubline;

export const PAYWALL_PLAN_OPTIONS: Record<PaywallPlan, PaywallPlanOption> = {
  annual: {
    id: 'annual',
    label: 'Annual plan',
    billing: 'Billed annually',
    primaryPrice: '$39.99',
    primaryCadence: '/year',
    badge: 'Best value',
  },
  monthly: {
    id: 'monthly',
    label: 'Monthly plan',
    billing: 'Billed monthly',
    primaryPrice: '$7.99',
    primaryCadence: '/month',
  },
  weekly: {
    id: 'weekly',
    label: 'Weekly plan',
    billing: 'Billed weekly',
    primaryPrice: '$2.99',
    primaryCadence: '/week',
  },
};

export function getPlanPriceLabel(plan: PaywallPlan, localizedPrice = PAYWALL_PLAN_OPTIONS[plan].primaryPrice): string {
  const option = PAYWALL_PLAN_OPTIONS[plan];
  return `${localizedPrice}${option.primaryCadence}`;
}

// Safe default; trial-specific copy is derived only from RevenueCat eligibility.
export const PAYWALL_TRIAL_BADGE = getPaywallPresentationCopy().trialBadge;

// Per-plan fine print shown under each plan card.
export function getPlanFinePrint(
  plan: PaywallPlan,
  localizedPrice?: string,
  trialEligibility: TrialEligibilityInput = false,
): string {
  if (!localizedPrice) return 'App Store pricing is unavailable right now';
  const priceLabel = getPlanPriceLabel(plan, localizedPrice);
  // No final period: every caller adds one. Renewal is stated on each purchase surface (Apple 3.1.2).
  switch (normalizeTrialEligibility(trialEligibility)) {
    case 'eligible':
      return `${PAYWALL_TRIAL.trialDays}-day free trial, then ${priceLabel}. Renews automatically. Cancel anytime in Apple settings`;
    case 'unknown':
      return 'The App Store will show the final price and any free trial before you confirm';
    default:
      return `Billed today at ${priceLabel}. Renews automatically. Cancel anytime in Apple settings`;
  }
}

export function getBillingDate(startDate: Date = new Date(), trialDays = PAYWALL_TRIAL.trialDays) {
  const date = new Date(startDate);
  date.setDate(date.getDate() + trialDays);
  return date;
}

export function getReminderDate(startDate: Date = new Date(), reminderDay = PAYWALL_TRIAL.reminderDay) {
  const date = new Date(startDate);
  date.setDate(date.getDate() + reminderDay);
  return date;
}

export function formatPaywallDate(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

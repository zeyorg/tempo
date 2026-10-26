import { getPremiumGateCtaLabel } from './premiumGate';

export const PAYWALL_PLANS = ['annual', 'monthly', 'weekly'] as const;
export type PaywallPlan = (typeof PAYWALL_PLANS)[number];
export type PaywallChoice = PaywallPlan | 'free';

// Internal EAS profiles explicitly opt into per-profile beta access; other builds
// require the active RevenueCat entitlement. EXPO_PUBLIC values are build metadata.
export const PAYWALL_LIVE = process.env.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK === 'true';

export function resolvePaywallChoice(plan: PaywallChoice, betaUnlock = PAYWALL_LIVE): PaywallChoice {
  return betaUnlock ? plan : 'free';
}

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

// Keep all paywall state copy in one production model so beta never inherits
// trial/billing promises and purchase copy cannot drift from PAYWALL_TRIAL.
// The optional arguments make the contract testable with a changed trial
// length without changing the configured product value.
export function getPaywallCtaLabel(
  betaUnlock = PAYWALL_LIVE,
  trialDays: number = PAYWALL_TRIAL.trialDays,
  trialEligible = false,
): string {
  if (betaUnlock) return 'Unlock free for beta';
  return trialEligible ? getPremiumGateCtaLabel(trialDays) : 'Continue to purchase';
}

export function getPaywallPresentationCopy(
  betaUnlock = PAYWALL_LIVE,
  trialDays: number = PAYWALL_TRIAL.trialDays,
  trialEligible = false,
  weeklyTrialEligible = false,
): PaywallPresentationCopy {
  const ctaLabel = getPaywallCtaLabel(betaUnlock, trialDays, trialEligible);

  if (betaUnlock) {
    return {
      ctaLabel,
      priceSubline: 'Free during beta · no charge',
      trialBadge: 'Free for beta testers',
      confirmationTitle: 'Premium is free during beta.',
      confirmationSubhead: 'Unlock everything at no cost, with no card required.',
      confirmationCtaLabel: ctaLabel,
      confirmationCloseLabel: 'Close Premium confirmation',
      exitDescription: 'You can keep training for free. Premium is free while Tempo is in beta.',
      weeklyPlanTitle: 'Unlock Premium during beta',
      weeklyPlanDetail: () => 'Full Premium access at no charge while Tempo is in beta.',
      exitCtaLabel: ctaLabel,
      exitFootnote: 'Premium stays free while Tempo is in beta. No card or billing is required.',
    };
  }

  const weeklyPlanDetail = weeklyTrialEligible
    ? (billing: string) => `${trialDays} days free, then ${billing}. Cancel anytime.`
    : (billing: string) => `${billing} billed today. Cancel anytime.`;
  const exitDescription = weeklyTrialEligible
    ? 'You can keep training for free. If the annual plan felt like too much, start with the weekly trial instead.'
    : 'You can keep training for free. Review the App Store price before choosing a weekly plan.';
  const exitFootnote = weeklyTrialEligible
    ? `${trialDays}-day trial applies before billing starts. No charge today.`
    : 'Billing starts today at the App Store price shown. Cancel anytime.';

  return trialEligible
    ? {
      ctaLabel,
      priceSubline: 'No commitment · cancel anytime',
      trialBadge: `${trialDays}-day free trial`,
      confirmationTitle: 'How your trial works.',
      confirmationSubhead: 'Review the trial and billing details before the final tap.',
      confirmationCtaLabel: ctaLabel,
      confirmationCloseLabel: 'Close trial confirmation',
      exitDescription,
      weeklyPlanTitle: weeklyTrialEligible ? 'Weekly trial' : 'Weekly plan',
      weeklyPlanDetail,
      exitCtaLabel: getPaywallCtaLabel(betaUnlock, trialDays, weeklyTrialEligible),
      exitFootnote,
    }
    : {
      ctaLabel,
      priceSubline: 'No commitment · cancel anytime',
      trialBadge: 'Subscription plan',
      confirmationTitle: 'Review your subscription.',
      confirmationSubhead: 'Billing starts today at the App Store price shown.',
      confirmationCtaLabel: ctaLabel,
      confirmationCloseLabel: 'Close subscription confirmation',
      exitDescription,
      weeklyPlanTitle: weeklyTrialEligible ? 'Weekly trial' : 'Weekly plan',
      weeklyPlanDetail,
      exitCtaLabel: getPaywallCtaLabel(betaUnlock, trialDays, weeklyTrialEligible),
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

// Per-plan fine print. Prices stay on the cards (useful beta signal), but the
// "...after trial" tail has to go: nothing is charged after anything.
export function getPlanFinePrint(
  plan: PaywallPlan,
  localizedPrice?: string,
  trialEligible = false,
  betaUnlock = PAYWALL_LIVE,
): string {
  if (betaUnlock) return 'Free while Tempo is in beta';
  if (!localizedPrice) return 'App Store pricing is unavailable right now';
  const priceLabel = getPlanPriceLabel(plan, localizedPrice);
  // No final period: every caller adds one. Renewal is stated on each purchase surface (Apple 3.1.2).
  return trialEligible
    ? `${PAYWALL_TRIAL.trialDays}-day free trial, then ${priceLabel}. Renews automatically. Cancel anytime in Apple settings`
    : `Billed today at ${priceLabel}. Renews automatically. Cancel anytime in Apple settings`;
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

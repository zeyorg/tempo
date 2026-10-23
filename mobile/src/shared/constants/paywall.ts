import { getPremiumGateCtaLabel } from './premiumGate';

export const PAYWALL_PLANS = ['annual', 'monthly', 'weekly'] as const;
export type PaywallPlan = (typeof PAYWALL_PLANS)[number];
export type PaywallChoice = PaywallPlan | 'free';

// Premium has no real IAP integration yet. Internal EAS profiles explicitly
// opt into the beta unlock; every other build fails closed so a production
// build can never grant a paid plan merely because someone forgot to flip a
// source-code constant before release. EXPO_PUBLIC values are build metadata,
// never secrets.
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
  finePrint: string;
  badge?: string;
};

export const PAYWALL_TRIAL = {
  trialDays: 7,
  reminderDay: 5,
  reminderTiming: '2 days before billing',
  accessLabel: 'Start training with Premium today.',
} as const;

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
): string {
  return betaUnlock ? 'Unlock free for beta' : getPremiumGateCtaLabel(trialDays);
}

export function getPaywallPresentationCopy(
  betaUnlock = PAYWALL_LIVE,
  trialDays: number = PAYWALL_TRIAL.trialDays,
): PaywallPresentationCopy {
  const ctaLabel = getPaywallCtaLabel(betaUnlock, trialDays);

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

  return {
    ctaLabel,
    priceSubline: 'No commitment · cancel anytime',
    trialBadge: `${trialDays}-day free trial`,
    confirmationTitle: 'How your trial works.',
    confirmationSubhead: 'Review the trial, reminder, and billing details before the final tap.',
    confirmationCtaLabel: ctaLabel,
    confirmationCloseLabel: 'Close trial confirmation',
    exitDescription: 'You can keep training for free. If the annual plan felt like too much, start with the weekly trial instead.',
    weeklyPlanTitle: 'Weekly trial',
    weeklyPlanDetail: billing => `${trialDays} days free, then ${billing}. Cancel anytime.`,
    exitCtaLabel: ctaLabel,
    exitFootnote: `${trialDays}-day trial applies before billing starts. No charge today.`,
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
    billing: '$0.77 per week',
    primaryPrice: '$39.99',
    primaryCadence: '/year',
    finePrint: '$39.99/year after trial',
    badge: 'Best value',
  },
  monthly: {
    id: 'monthly',
    label: 'Monthly plan',
    billing: '$7.99 per month',
    primaryPrice: '$7.99',
    primaryCadence: '/month',
    finePrint: '$7.99/month after trial',
  },
  weekly: {
    id: 'weekly',
    label: 'Weekly plan',
    billing: '$2.99 per week',
    primaryPrice: '$2.99',
    primaryCadence: '/week',
    finePrint: '$2.99/week after trial',
  },
};

// Badge above the headline. During beta there is no trial to count down --
// access simply does not expire -- so promising a fixed trial length would
// start a clock that never runs.
export const PAYWALL_TRIAL_BADGE = getPaywallPresentationCopy().trialBadge;

// Per-plan fine print. Prices stay on the cards (useful beta signal), but the
// "...after trial" tail has to go: nothing is charged after anything.
export function getPlanFinePrint(plan: PaywallPlan): string {
  return PAYWALL_LIVE ? 'Free while Tempo is in beta' : PAYWALL_PLAN_OPTIONS[plan].finePrint;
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

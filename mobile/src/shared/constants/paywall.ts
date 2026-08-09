import { PREMIUM_GATE_CTA_LABEL } from './premiumGate';

export type PaywallPlan = 'annual' | 'monthly' | 'weekly';
export type PaywallChoice = PaywallPlan | 'free';

// Premium has no real IAP integration yet (App Store/Play Store purchases
// aren't wired up). This is the single choke point that lets the paywall's
// "Continue" handlers grant a real plan for free.
// ponytail: true = TestFlight-only free unlock for beta testers, no billing
// ever happens. MUST flip back to false (or wire real IAP) before this build
// is ever promoted to a public App Store / Play Store release, or every
// public user also gets premium free forever.
export const PAYWALL_LIVE = true;

export function resolvePaywallChoice(plan: PaywallChoice): PaywallChoice {
  return PAYWALL_LIVE ? plan : 'free';
}

// Beta-honest paywall copy. Keyed off PAYWALL_LIVE deliberately rather than a
// second IS_BETA flag: while PAYWALL_LIVE is true the app grants premium with
// no billing wired up, so the CTA must not promise a charge that never happens
// (a tester tapping "Start 7-day free trial" and seeing nothing bill them was
// the original confusion). Flipping PAYWALL_LIVE back for a public release
// reverts the behavior and the copy together, so the two can never drift.
// Keep the CTA short: PaywallContinueButton renders it at text-lg bold with
// numberOfLines={1}, so anything past ~24 characters ellipsizes on a 375pt
// screen instead of wrapping.
export const PAYWALL_CTA_LABEL = PAYWALL_LIVE
  ? 'Unlock free for beta'
  : PREMIUM_GATE_CTA_LABEL;

export const PAYWALL_PRICE_SUBLINE = PAYWALL_LIVE
  ? 'Free during beta · no charge'
  : 'No commitment · cancel anytime';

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
// access simply does not expire -- so promising "7-day" would start a clock
// that never runs.
export const PAYWALL_TRIAL_BADGE = PAYWALL_LIVE
  ? 'Free for beta testers'
  : `${PAYWALL_TRIAL.trialDays}-day free trial`;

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

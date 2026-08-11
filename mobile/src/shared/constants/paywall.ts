export type PaywallPlan = 'annual' | 'monthly' | 'weekly';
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

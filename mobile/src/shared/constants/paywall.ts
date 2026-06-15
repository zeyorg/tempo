export type PaywallPlan = 'annual' | 'monthly' | 'weekly';
export type PaywallChoice = PaywallPlan | 'free';

export type PaywallPlanOption = {
  id: PaywallPlan;
  label: string;
  billing: string;
  primaryPrice: string;
  primaryCadence: string;
  finePrint: string;
  badge?: string;
  badgeColor?: string;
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
    billing: '$39.99 per year',
    primaryPrice: '$0.77',
    primaryCadence: '/week',
    finePrint: '$39.99/year after trial',
    badge: 'Best value',
    badgeColor: '#5c8567',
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

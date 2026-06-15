import { PaywallPlan } from '../constants/paywall';

export type PaywallAnalyticsEventName =
  | 'paywall_viewed'
  | 'paywall_plan_selected'
  | 'paywall_view_all_plans_tapped'
  | 'paywall_continue_tapped'
  | 'paywall_trial_confirmation_viewed'
  | 'paywall_trial_confirmation_accepted'
  | 'paywall_trial_confirmation_backed_out'
  | 'paywall_trial_confirmation_dismissed'
  | 'paywall_closed_free_path';

export type PaywallAnalyticsPayload = {
  selectedPlan?: PaywallPlan;
  visiblePlans?: PaywallPlan[];
  source?: 'paywall' | 'trial_confirmation';
};

export type PaywallAnalyticsEvent = {
  name: PaywallAnalyticsEventName;
  payload: PaywallAnalyticsPayload;
  timestamp: string;
};

const events: PaywallAnalyticsEvent[] = [];

export function trackPaywallEvent(name: PaywallAnalyticsEventName, payload: PaywallAnalyticsPayload = {}) {
  const event = {
    name,
    payload,
    timestamp: new Date().toISOString(),
  };

  events.push(event);

  if (typeof console !== 'undefined') {
    console.log('[paywall]', name, payload);
  }

  return event;
}

export function getPaywallAnalyticsEvents() {
  return [...events];
}

export function resetPaywallAnalyticsEvents() {
  events.length = 0;
}

import assert from 'assert';
import { formatPaywallDate, getBillingDate, getReminderDate, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../src/shared/constants/paywall';
import { getPaywallAnalyticsEvents, resetPaywallAnalyticsEvents, trackPaywallEvent } from '../src/shared/lib/paywallAnalytics';

declare const test: (name: string, fn: () => void) => void;

test('paywall plan price display metadata matches baseline hierarchy', () => {
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryPrice, '$0.77');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryCadence, '/week');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.billing, '$39.99 per year');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.monthly.primaryPrice, '$7.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.monthly.primaryCadence, '/month');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.weekly.primaryPrice, '$2.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.weekly.primaryCadence, '/week');
});

test('paywall trial metadata drives reminder and billing dates', () => {
  const start = new Date('2026-06-15T10:00:00.000Z');
  assert.strictEqual(PAYWALL_TRIAL.trialDays, 7);
  assert.strictEqual(PAYWALL_TRIAL.reminderDay, 5);
  assert.strictEqual(getReminderDate(start).toISOString(), '2026-06-20T10:00:00.000Z');
  assert.strictEqual(getBillingDate(start).toISOString(), '2026-06-22T10:00:00.000Z');
  assert.strictEqual(formatPaywallDate(new Date('2026-06-22T10:00:00.000Z')), 'Jun 22');
});

test('paywall analytics records stable funnel events with selected plan payloads', () => {
  resetPaywallAnalyticsEvents();
  trackPaywallEvent('paywall_viewed', { selectedPlan: 'annual', visiblePlans: ['annual', 'monthly'] });
  trackPaywallEvent('paywall_plan_selected', { selectedPlan: 'monthly' });
  trackPaywallEvent('paywall_continue_tapped', { selectedPlan: 'monthly' });
  trackPaywallEvent('paywall_trial_confirmation_viewed', { selectedPlan: 'monthly' });
  trackPaywallEvent('paywall_trial_confirmation_accepted', { selectedPlan: 'monthly' });
  trackPaywallEvent('paywall_trial_confirmation_dismissed', { selectedPlan: 'monthly', source: 'trial_confirmation' });
  trackPaywallEvent('paywall_closed_free_path', { selectedPlan: 'annual', source: 'paywall' });

  const events = getPaywallAnalyticsEvents();
  assert.deepStrictEqual(events.map(event => event.name), [
    'paywall_viewed',
    'paywall_plan_selected',
    'paywall_continue_tapped',
    'paywall_trial_confirmation_viewed',
    'paywall_trial_confirmation_accepted',
    'paywall_trial_confirmation_dismissed',
    'paywall_closed_free_path',
  ]);
  assert.strictEqual(events[2].payload.selectedPlan, 'monthly');
  assert.strictEqual(events[5].payload.source, 'trial_confirmation');
  assert.strictEqual(events[6].payload.source, 'paywall');
});

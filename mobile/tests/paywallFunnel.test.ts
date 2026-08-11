import assert from 'assert';
import { formatPaywallDate, getBillingDate, getReminderDate, PAYWALL_LIVE, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL, resolvePaywallChoice } from '../src/shared/constants/paywall';

declare const test: (name: string, fn: () => void) => void;

test('paywall plan price display metadata matches baseline hierarchy', () => {
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryPrice, '$39.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryCadence, '/year');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.billing, '$0.77 per week');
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

test('the build flag selects the paywall mode while the resolver supports both paths', () => {
  assert.strictEqual(PAYWALL_LIVE, process.env.EXPO_PUBLIC_BETA_PREMIUM_UNLOCK === 'true');
  assert.strictEqual(resolvePaywallChoice('annual', false), 'free');
  assert.strictEqual(resolvePaywallChoice('annual', true), 'annual');
  assert.strictEqual(resolvePaywallChoice('monthly', true), 'monthly');
  assert.strictEqual(resolvePaywallChoice('weekly', true), 'weekly');
  assert.strictEqual(resolvePaywallChoice('free', false), 'free');
  assert.strictEqual(resolvePaywallChoice('free', true), 'free');
});

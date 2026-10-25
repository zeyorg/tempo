import assert from 'assert';
import { formatPaywallDate, getBillingDate, getPaywallPresentationCopy, getPlanFinePrint, getPlanPriceLabel, PAYWALL_LIVE, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL, resolvePaywallChoice } from '../src/shared/constants/paywall';

declare const test: (name: string, fn: () => void) => void;

test('paywall plan price display metadata uses clear billing cadence', () => {
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryPrice, '$39.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.primaryCadence, '/year');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.annual.billing, 'Billed annually');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.monthly.primaryPrice, '$7.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.monthly.primaryCadence, '/month');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.weekly.primaryPrice, '$2.99');
  assert.strictEqual(PAYWALL_PLAN_OPTIONS.weekly.primaryCadence, '/week');
});

test('trial confirmation shows the actual renewal amount and cadence', () => {
  assert.strictEqual(getPlanPriceLabel('annual'), '$39.99/year');
  assert.strictEqual(getPlanPriceLabel('monthly'), '$7.99/month');
  assert.strictEqual(getPlanPriceLabel('weekly'), '$2.99/week');

  const localizedPriceLabel = getPlanPriceLabel as unknown as (plan: 'annual', localizedPrice: string) => string;
  assert.strictEqual(localizedPriceLabel('annual', '€39,99'), '€39,99/year');
});

test('production paywall copy does not promise a trial without confirmed eligibility', () => {
  const copy = getPaywallPresentationCopy(false);

  assert.strictEqual(copy.ctaLabel, 'Continue to purchase');
  assert.strictEqual(copy.confirmationTitle, 'Review your subscription.');
  assert.strictEqual(copy.weeklyPlanTitle, 'Weekly plan');
  assert.doesNotMatch(copy.exitFootnote, /trial|no charge today/i);
  assert.strictEqual(copy.weeklyPlanDetail('€2.99/week'), '€2.99/week billed today. Cancel anytime.');
});

test('eligible trial and renewal disclosures use the localized store price', () => {
  const copy = getPaywallPresentationCopy(false, PAYWALL_TRIAL.trialDays, true);

  assert.strictEqual(copy.ctaLabel, 'Start 7-day free trial');
  assert.strictEqual(copy.trialBadge, '7-day free trial');
  assert.strictEqual(copy.confirmationSubhead, 'Review the trial and billing details before the final tap.');
  assert.strictEqual(getPlanFinePrint('annual', '€39,99', true), '7-day free trial, then €39,99/year. Renews automatically. Cancel anytime in Apple settings');
  assert.strictEqual(getPlanFinePrint('annual', '€39,99', false), 'Billed today at €39,99/year. Renews automatically. Cancel anytime in Apple settings');
});

test('paywall trial metadata drives its billing date', () => {
  const start = new Date('2026-06-15T10:00:00.000Z');
  assert.strictEqual(PAYWALL_TRIAL.trialDays, 7);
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

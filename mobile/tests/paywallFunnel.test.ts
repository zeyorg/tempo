import assert from 'assert';
import { formatPaywallDate, getBillingDate, getPaywallPresentationCopy, getPlanFinePrint, getPlanPriceLabel, PAYWALL_PLAN_OPTIONS, PAYWALL_TRIAL } from '../src/shared/constants/paywall';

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
  const copy = getPaywallPresentationCopy();

  assert.strictEqual(copy.ctaLabel, 'Continue to purchase');
  assert.strictEqual(copy.confirmationTitle, 'Review your subscription.');
  assert.strictEqual(copy.weeklyPlanTitle, 'Weekly plan');
  assert.doesNotMatch(copy.exitFootnote, /trial|no charge today/i);
  assert.strictEqual(copy.weeklyPlanDetail('€2.99/week'), '€2.99/week billed today. Cancel anytime.');
});

test('eligible trial and renewal disclosures use the localized store price', () => {
  const copy = getPaywallPresentationCopy(PAYWALL_TRIAL.trialDays, true);

  assert.strictEqual(copy.ctaLabel, 'Start 7-day free trial');
  assert.strictEqual(copy.trialBadge, '7-day free trial');
  assert.strictEqual(copy.confirmationSubhead, 'Review the trial and billing details before the final tap.');
  assert.strictEqual(getPlanFinePrint('annual', '€39,99', true), '7-day free trial, then €39,99/year. Renews automatically. Cancel anytime in Apple settings');
  assert.strictEqual(getPlanFinePrint('annual', '€39,99', false), 'Billed today at €39,99/year. Renews automatically. Cancel anytime in Apple settings');
});

test('unknown trial eligibility defers to the App Store and never claims a charge today', () => {
  const copy = getPaywallPresentationCopy(PAYWALL_TRIAL.trialDays, 'unknown', 'unknown');

  assert.strictEqual(copy.ctaLabel, 'Continue to purchase');
  assert.strictEqual(copy.trialBadge, 'Subscription plan');
  assert.strictEqual(copy.confirmationSubhead, 'The App Store will show the final price and any free trial before you confirm.');
  assert.strictEqual(copy.exitFootnote, 'The App Store will show the final price and any free trial before you confirm.');
  assert.doesNotMatch(`${copy.confirmationSubhead} ${copy.exitFootnote}`, /billed today|no charge today|free trial,/i);
  assert.strictEqual(copy.weeklyPlanTitle, 'Weekly plan');
  assert.strictEqual(copy.weeklyPlanDetail('€2.99/week'), '€2.99/week. The App Store shows any trial before you confirm. Cancel anytime.');
  assert.strictEqual(
    getPlanFinePrint('annual', '€39,99', 'unknown'),
    'The App Store will show the final price and any free trial before you confirm',
  );
  assert.strictEqual(
    getPlanFinePrint('annual', '€39,99', 'ineligible'),
    'Billed today at €39,99/year. Renews automatically. Cancel anytime in Apple settings',
  );
});

test('paywall trial metadata drives its billing date', () => {
  const start = new Date('2026-06-15T10:00:00.000Z');
  assert.strictEqual(PAYWALL_TRIAL.trialDays, 7);
  assert.strictEqual(getBillingDate(start).toISOString(), '2026-06-22T10:00:00.000Z');
  assert.strictEqual(formatPaywallDate(new Date('2026-06-22T10:00:00.000Z')), 'Jun 22');
});

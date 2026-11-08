import assert from 'assert';
import {
  getPlanFinePrint,
  getPaywallCtaLabel,
  getPaywallPresentationCopy,
  PaywallPlan,
  PAYWALL_CTA_LABEL,
  PAYWALL_PRICE_SUBLINE,
  PAYWALL_TRIAL_BADGE,
} from '../src/shared/constants/paywall';

declare const test: (name: string, fn: () => void) => void;

const PLANS: PaywallPlan[] = ['annual', 'monthly', 'weekly'];

// Premium comes only from the RevenueCat entitlement (TEM-297), so the default
// copy is always the real purchase copy.
test('the default paywall copy is the real purchase copy', () => {
  assert.strictEqual(PAYWALL_CTA_LABEL, 'Continue to purchase');
  assert.strictEqual(PAYWALL_PRICE_SUBLINE, 'No commitment · cancel anytime');
  assert.strictEqual(PAYWALL_TRIAL_BADGE, 'Subscription plan');
  for (const plan of PLANS) {
    assert.strictEqual(getPlanFinePrint(plan), 'App Store pricing is unavailable right now');
  }
});

test('live purchase CTA and confirmation copy follow a changed configured trial length', () => {
  assert.strictEqual(getPaywallCtaLabel(14, true), 'Start 14-day free trial');
  const copy = getPaywallPresentationCopy(14, true, true);
  assert.strictEqual(copy.ctaLabel, 'Start 14-day free trial');
  assert.strictEqual(copy.confirmationCtaLabel, 'Start 14-day free trial');
  assert.strictEqual(copy.trialBadge, '14-day free trial');
  assert.match(copy.exitFootnote, /^14-day trial/);
});

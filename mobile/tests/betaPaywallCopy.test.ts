import assert from 'assert';
import {
  getPlanFinePrint,
  getPaywallCtaLabel,
  getPaywallPresentationCopy,
  PaywallPlan,
  PAYWALL_CTA_LABEL,
  PAYWALL_LIVE,
  PAYWALL_PLAN_OPTIONS,
  PAYWALL_PRICE_SUBLINE,
  PAYWALL_TRIAL,
  PAYWALL_TRIAL_BADGE,
} from '../src/shared/constants/paywall';

declare const test: (name: string, fn: () => void) => void;

const PLANS: PaywallPlan[] = ['annual', 'monthly', 'weekly'];

// Anything that reads as "you will be charged": a price, a renewal, a trial
// that expires. None of it can appear while nothing can actually bill.
const BILLING_PROMISE = /trial|\$|\/(mo|yr)|per (month|year|week)|renew|after trial|billed|charge[ds]?\b/i;

// The paywall grants premium with no billing wired up while PAYWALL_LIVE is
// true, so the copy must never promise a charge that cannot happen. These two
// assertions are what stop the "tapped the trial, nothing billed me" confusion
// from coming back if someone edits the strings without reading the flag.
test('beta paywall copy never promises a charge while PAYWALL_LIVE is true', () => {
  if (!PAYWALL_LIVE) return;
  assert.ok(
    !/trial|\$|\/(mo|yr)|per (month|year)/i.test(PAYWALL_CTA_LABEL),
    `CTA must not imply billing during beta, got: ${PAYWALL_CTA_LABEL}`,
  );
  assert.ok(
    /free/i.test(PAYWALL_CTA_LABEL) && /free/i.test(PAYWALL_PRICE_SUBLINE),
    'beta CTA and price subline should both say the plan is free',
  );
});

// Every other paywall surface that used to name a charge: the trial badge and
// the per-plan fine print. The plan PRICES stay visible on purpose (useful beta
// signal) -- it is only the promise of being billed that has to go.
test('no beta paywall surface promises a charge while PAYWALL_LIVE is true', () => {
  if (!PAYWALL_LIVE) return;
  assert.ok(
    !BILLING_PROMISE.test(PAYWALL_TRIAL_BADGE),
    `trial badge implies billing: ${PAYWALL_TRIAL_BADGE}`,
  );
  for (const plan of PLANS) {
    const fine = getPlanFinePrint(plan);
    assert.ok(!BILLING_PROMISE.test(fine), `${plan} fine print implies billing: ${fine}`);
    assert.ok(/free/i.test(fine), `${plan} fine print should say it is free, got: ${fine}`);
  }
});

// The public-release profile leaves the beta flag off and must fall back to
// the real purchase copy.
test('the production-default path restores the real purchase copy', () => {
  if (PAYWALL_LIVE) return;
  assert.strictEqual(PAYWALL_CTA_LABEL, getPaywallCtaLabel(false));
  assert.strictEqual(PAYWALL_PRICE_SUBLINE, 'No commitment · cancel anytime');
  assert.strictEqual(PAYWALL_TRIAL_BADGE, `${PAYWALL_TRIAL.trialDays}-day free trial`);
  for (const plan of PLANS) {
    assert.strictEqual(getPlanFinePrint(plan), PAYWALL_PLAN_OPTIONS[plan].finePrint);
  }
});

test('live purchase CTA and confirmation copy follow a changed configured trial length', () => {
  assert.strictEqual(getPaywallCtaLabel(false, 14), 'Start 14-day free trial');
  const copy = getPaywallPresentationCopy(false, 14);
  assert.strictEqual(copy.ctaLabel, 'Start 14-day free trial');
  assert.strictEqual(copy.confirmationCtaLabel, 'Start 14-day free trial');
  assert.strictEqual(copy.trialBadge, '14-day free trial');
  assert.match(copy.exitFootnote, /^14-day trial/);
});

test('beta confirmation and exit copy make free access explicit without trial or billing promises', () => {
  const copy = getPaywallPresentationCopy(true, 14);
  const confirmation = `${copy.confirmationTitle} ${copy.confirmationSubhead} ${copy.confirmationCtaLabel}`;
  const exit = `${copy.exitDescription} ${copy.weeklyPlanTitle} ${copy.weeklyPlanDetail('$2.99 per week')} ${copy.exitCtaLabel} ${copy.exitFootnote}`;

  assert.match(confirmation, /free/i);
  assert.doesNotMatch(confirmation, /trial|billing|renew|charge[ds]?\b|\$/i);
  assert.match(exit, /free|no charge/i);
  assert.doesNotMatch(exit, /\btrial\b|\brenew(?:s|al)?\b|\bbilled\b|\$/i);
});

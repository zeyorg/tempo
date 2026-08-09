import assert from 'assert';
import {
  getPlanFinePrint,
  PaywallPlan,
  PAYWALL_CTA_LABEL,
  PAYWALL_LIVE,
  PAYWALL_PLAN_OPTIONS,
  PAYWALL_PRICE_SUBLINE,
  PAYWALL_TRIAL_BADGE,
} from '../src/shared/constants/paywall';
import { PREMIUM_GATE_CTA_LABEL } from '../src/shared/constants/premiumGate';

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

// The public-release path must fall back to the real purchase copy, so flipping
// PAYWALL_LIVE back to false restores behavior and wording in one move.
test('flipping PAYWALL_LIVE off restores the real purchase copy', () => {
  if (PAYWALL_LIVE) return;
  assert.strictEqual(PAYWALL_CTA_LABEL, PREMIUM_GATE_CTA_LABEL);
  assert.strictEqual(PAYWALL_PRICE_SUBLINE, 'No commitment · cancel anytime');
  assert.strictEqual(PAYWALL_TRIAL_BADGE, '7-day free trial');
  for (const plan of PLANS) {
    assert.strictEqual(getPlanFinePrint(plan), PAYWALL_PLAN_OPTIONS[plan].finePrint);
  }
});

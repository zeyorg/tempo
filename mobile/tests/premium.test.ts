import assert from 'assert';
import { isPremiumUser } from '../src/shared/lib/premium';

declare const test: (name: string, fn: () => void) => void;

test('an active RevenueCat premium entitlement grants Premium even when the plan choice is free', () => {
  assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: 'free' }, true, false), true);
});

test('a stored paid plan choice does not grant Premium in a production profile', () => {
  for (const choice of ['annual', 'monthly', 'weekly'] as const) {
    assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: choice }, false, false), false);
  }
});

test('internal beta profiles keep their per-profile unlock while free profiles stay locked', () => {
  assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: 'annual' }, false, true), true);
  assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: 'free' }, false, true), false);
  assert.strictEqual(isPremiumUser(undefined, false, true), false);
});

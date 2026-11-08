import assert from 'assert';
import { isPremiumUser } from '../src/shared/lib/premium';

declare const test: (name: string, fn: () => void) => void;

test('an active RevenueCat premium entitlement grants Premium even when the plan choice is free', () => {
  assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: 'free' }, true), true);
});

// TEM-297: the stored plan preference alone never grants Premium.
test('a stored plan preference alone never grants Premium', () => {
  for (const choice of ['annual', 'monthly', 'weekly', 'free', undefined] as const) {
    assert.strictEqual(isPremiumUser({ onboardingPaywallChoice: choice }, false), false);
  }
  assert.strictEqual(isPremiumUser(undefined, false), false);
});

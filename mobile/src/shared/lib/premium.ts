import { UserPreferences } from '../types';
import { PAYWALL_LIVE } from '../constants/paywall';

export function isPremiumUser(
  preferences?: UserPreferences,
  hasPremiumEntitlement = false,
  betaUnlock = PAYWALL_LIVE,
): boolean {
  return hasPremiumEntitlement || Boolean(betaUnlock && preferences?.onboardingPaywallChoice && preferences.onboardingPaywallChoice !== 'free');
}

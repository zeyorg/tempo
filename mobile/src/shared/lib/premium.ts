import { UserPreferences } from '../types';

export function isPremiumUser(preferences?: UserPreferences): boolean {
  return Boolean(preferences?.onboardingPaywallChoice && preferences.onboardingPaywallChoice !== 'free');
}

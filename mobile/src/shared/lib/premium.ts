import { UserPreferences } from '../types';

// The stored plan preference never grants Premium; only the RevenueCat entitlement does (TEM-297).
export function isPremiumUser(
  _preferences?: UserPreferences,
  hasPremiumEntitlement = false,
): boolean {
  return hasPremiumEntitlement;
}

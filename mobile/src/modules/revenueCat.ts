import { Platform } from 'react-native';
import { isBlockedTestKey } from '../shared/lib/revenueCatKey';
import type { CustomerInfo, PurchasesOfferings, PurchasesPackage } from 'react-native-purchases';
import type { PaywallPlan, TrialEligibility, TrialTerms } from '../shared/constants/paywall';
import { getBillingDate, getPlanPriceLabel, PAYWALL_TRIAL } from '../shared/constants/paywall';

export interface IdentitySdk {
  logIn(appUserID: string): Promise<unknown>;
  logOut(): Promise<unknown>;
  isAnonymous(): Promise<boolean>;
  getAppUserID?(): Promise<string>;
}

export interface RevenueCatSdk extends IdentitySdk {
  PURCHASES_ERROR_CODE?: {
    PURCHASE_CANCELLED_ERROR: string;
    PAYMENT_PENDING_ERROR: string;
  };
  INTRO_ELIGIBILITY_STATUS?: {
    INTRO_ELIGIBILITY_STATUS_ELIGIBLE: number;
  };
  getOfferings?: () => Promise<PurchasesOfferings>;
  checkTrialOrIntroductoryPriceEligibility?: (productIdentifiers: string[]) => Promise<Record<string, { status: number }>>;
  purchasePackage?: (packageToPurchase: PurchasesPackage) => Promise<{ customerInfo: CustomerInfo }>;
  restorePurchases?: () => Promise<CustomerInfo>;
  getCustomerInfo?: () => Promise<CustomerInfo>;
  addCustomerInfoUpdateListener?: (listener: (info: CustomerInfo) => void) => void;
  removeCustomerInfoUpdateListener?: (listener: (info: CustomerInfo) => void) => void;
  showManageSubscriptions?: () => Promise<void>;
}

export type RevenueCatResult =
  | { status: 'purchased'; hasPremium: true; trial?: TrialTerms }
  | { status: 'restored'; hasPremium: true }
  | { status: 'nothing_to_restore'; hasPremium: false }
  | { status: 'pending'; hasPremium?: boolean }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export type PremiumEntitlementState = 'active' | 'inactive' | 'unknown';

export type RevenueCatStatus = RevenueCatResult['status'] | 'purchasing' | 'restoring' | 'refreshing_prices';
export type RevenueCatOperationState = { status: RevenueCatStatus; message?: string } | null;
export type RevenueCatPlanDetails = Partial<Record<PaywallPlan, {
  localizedPrice: string;
  // True only for confirmed eligibility; 'unknown' must never read as ineligible for copy.
  trialEligible: boolean;
  trialEligibility: TrialEligibility;
  productIdentifier: string;
}>>;

export function getRevenueCatStatusCopy(status: RevenueCatStatus, message?: string): string {
  switch (status) {
    case 'purchasing': return 'Connecting to the App Store…';
    case 'restoring': return 'Checking previous purchases…';
    case 'refreshing_prices': return 'Checking App Store prices…';
    case 'purchased': return 'Premium is active.';
    case 'restored': return 'Purchases restored. Premium is active.';
    case 'nothing_to_restore': return 'No active Premium purchase was found.';
    case 'pending': return 'Purchase approval is pending. Premium will appear after the store confirms it.';
    case 'cancelled': return 'Purchase cancelled. No charge was made.';
    case 'error': return message ?? 'We could not complete that action. Please try again.';
  }
}

type ManageSubscriptionsResult = { status: 'error'; message: string } | undefined;
const MANAGE_SUBSCRIPTIONS_ERROR = 'We could not open subscription settings. Open Settings, tap your name, then Subscriptions.';

const PACKAGE_ID: Record<PaywallPlan, string> = {
  annual: '$rc_annual',
  monthly: '$rc_monthly',
  weekly: '$rc_weekly',
};

export function hasPremiumEntitlement(customerInfo: CustomerInfo): boolean {
  return Boolean(customerInfo.entitlements.active.tempo_premium?.isActive);
}

export function isPremiumTrial(customerInfo: CustomerInfo): boolean {
  const entitlement = customerInfo.entitlements.active.tempo_premium;
  return Boolean(entitlement?.isActive) && String(entitlement?.periodType).toUpperCase() === 'TRIAL';
}

// A trial the user switched off (for example in Apple settings): its reminder would be wrong.
export function isPremiumTrialCancelled(customerInfo: CustomerInfo): boolean {
  return isPremiumTrial(customerInfo) && customerInfo.entitlements.active.tempo_premium?.willRenew === false;
}

export type PremiumPeriod = 'trial' | 'paid' | 'none';

export function premiumPeriod(customerInfo: CustomerInfo): PremiumPeriod {
  if (!hasPremiumEntitlement(customerInfo)) return 'none';
  return isPremiumTrial(customerInfo) ? 'trial' : 'paid';
}

// The trial's end while it is set not to renew. Null when the store reports no end date to tell the user.
export function cancelledTrialEndsAt(customerInfo: CustomerInfo): Date | null {
  const expirationDateMillis = customerInfo.entitlements.active.tempo_premium?.expirationDateMillis;
  return isPremiumTrialCancelled(customerInfo) && expirationDateMillis ? new Date(expirationDateMillis) : null;
}

// The store's trial end; the purchase time plus the trial length is only a fallback for an SDK response with no expiry.
function trialEndsAt(customerInfo: CustomerInfo): Date {
  const entitlement = customerInfo.entitlements.active.tempo_premium;
  if (entitlement?.expirationDateMillis) return new Date(entitlement.expirationDateMillis);
  const purchasedAt = new Date(entitlement?.latestPurchaseDateMillis ?? NaN);
  return getBillingDate(Number.isNaN(purchasedAt.getTime()) ? undefined : purchasedAt);
}

export function renewingTrialTerms(customerInfo: CustomerInfo, planDetails: RevenueCatPlanDetails | null): TrialTerms | null {
  const entitlement = customerInfo.entitlements.active.tempo_premium;
  if (!isPremiumTrial(customerInfo) || entitlement?.willRenew !== true) return null;
  const plan = (Object.keys(planDetails ?? {}) as PaywallPlan[]).find(key => planDetails?.[key]?.productIdentifier === entitlement.productIdentifier);
  const details = plan ? planDetails?.[plan] : undefined;
  const expirationDateMillis = entitlement.expirationDateMillis;
  return plan && details
    ? { localizedPrice: getPlanPriceLabel(plan, details.localizedPrice), endsAt: expirationDateMillis == null ? undefined : new Date(expirationDateMillis) }
    : null;
}

const INTRO_ELIGIBILITY_UNKNOWN = 0;
const INTRO_ELIGIBILITY_INELIGIBLE = 1;
const INTRO_ELIGIBILITY_ELIGIBLE = 2;
const INTRO_ELIGIBILITY_NO_INTRO_OFFER = 3;

// An unanswered or failed eligibility check stays 'unknown' so the paywall cannot claim a charge today.
function resolveTrialEligibility(
  status: number | undefined,
  eligibleStatus: number | undefined,
  hasConfiguredTrial: boolean,
): TrialEligibility {
  if (status === undefined || status === INTRO_ELIGIBILITY_UNKNOWN) return 'unknown';
  if (status === INTRO_ELIGIBILITY_INELIGIBLE || status === INTRO_ELIGIBILITY_NO_INTRO_OFFER) return 'ineligible';
  if (status === (eligibleStatus ?? INTRO_ELIGIBILITY_ELIGIBLE)) return hasConfiguredTrial ? 'eligible' : 'ineligible';
  return 'unknown';
}

export function createRevenueCatBilling(loadSdk: () => Promise<RevenueCatSdk | null>) {
  let sdkPromise: Promise<RevenueCatSdk | null> | null = null;
  let lastSyncedUserId: string | null | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  const getSdk = () => {
    if (!sdkPromise) sdkPromise = loadSdk();
    return sdkPromise;
  };

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation, operation);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  async function applyIdentity(sdk: IdentitySdk, userId: string | null): Promise<boolean> {
    if (userId === lastSyncedUserId) return true;
    try {
      // RevenueCat keeps the account on the phone, so a relaunch offline needs no login.
      if (userId) {
        if ((await sdk.getAppUserID?.()) !== userId) await sdk.logIn(userId);
      } else if (!(await sdk.isAnonymous())) {
        await sdk.logOut();
      }
      lastSyncedUserId = userId;
      return true;
    } catch (error) {
      console.warn('RevenueCat identity sync failed', error);
      return false;
    }
  }

  const syncUser = (userId: string | null) => enqueue(async () => {
    try {
      const sdk = await getSdk();
      return sdk ? applyIdentity(sdk, userId) : false;
    } catch (error) {
      console.warn('RevenueCat identity sync failed', error);
      return false;
    }
  });

  const purchase = (userId: string | null, plan: PaywallPlan): Promise<RevenueCatResult> => enqueue(async () => {
    try {
      const sdk = await getSdk();
      if (!sdk?.getOfferings || !sdk.purchasePackage || !sdk.PURCHASES_ERROR_CODE) {
        return { status: 'error', message: 'Purchases are unavailable in this build.' };
      }
      if (!(await applyIdentity(sdk, userId))) {
        return { status: 'error', message: 'We could not confirm your Tempo account. Please try again.' };
      }
      const offerings = await sdk.getOfferings();
      const selectedPackage = offerings.current?.availablePackages.find(item => item.identifier === PACKAGE_ID[plan]);
      if (!selectedPackage) {
        return { status: 'error', message: 'That plan is not available right now. Please try again later.' };
      }
      const result = await sdk.purchasePackage(selectedPackage);
      const hasPremium = hasPremiumEntitlement(result.customerInfo);
      return hasPremium
        ? { status: 'purchased', hasPremium: true, ...(isPremiumTrial(result.customerInfo) ? { trial: { localizedPrice: getPlanPriceLabel(plan, selectedPackage.product.priceString), endsAt: trialEndsAt(result.customerInfo) } } : {}) }
        : { status: 'error', message: 'Purchase completed, but Premium could not be confirmed. Restore purchases or contact support.' };
    } catch (error) {
      const sdk = await getSdk().catch(() => null);
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (code === sdk?.PURCHASES_ERROR_CODE?.PURCHASE_CANCELLED_ERROR) return { status: 'cancelled' };
      if (code === sdk?.PURCHASES_ERROR_CODE?.PAYMENT_PENDING_ERROR) return { status: 'pending' };
      console.warn('RevenueCat purchase failed', error);
      return { status: 'error', message: 'We could not complete that purchase. Please try again.' };
    }
  });

  const restore = (userId: string | null): Promise<RevenueCatResult> => enqueue(async () => {
    try {
      const sdk = await getSdk();
      if (!sdk?.restorePurchases) return { status: 'error', message: 'Restore purchases is unavailable in this build.' };
      if (!(await applyIdentity(sdk, userId))) {
        return { status: 'error', message: 'We could not confirm your Tempo account. Please try again.' };
      }
      const hasPremium = hasPremiumEntitlement(await sdk.restorePurchases());
      return hasPremium ? { status: 'restored', hasPremium: true } : { status: 'nothing_to_restore', hasPremium: false };
    } catch (error) {
      console.warn('RevenueCat restore failed', error);
      return { status: 'error', message: 'We could not restore purchases. Please try again.' };
    }
  });

  // 'unknown' when RevenueCat cannot answer; callers keep the last verified state.
  // Offline reads follow RevenueCat's own CustomerInfo cache rules (TEM-297).
  const getPremium = (userId: string | null): Promise<PremiumEntitlementState> => enqueue(async () => {
    try {
      const sdk = await getSdk();
      if (!sdk?.getCustomerInfo) return 'inactive';
      // A failed identity sync is temporary, so it must not read as a confirmed 'inactive'.
      if (!(await applyIdentity(sdk, userId))) return 'unknown';
      return hasPremiumEntitlement(await sdk.getCustomerInfo()) ? 'active' : 'inactive';
    } catch (error) {
      console.warn('RevenueCat entitlement refresh failed', error);
      return 'unknown';
    }
  });

  // Null when the account cannot be synced, so callers keep their last known state instead of reading a false "none".
  const getCustomerInfo = (userId: string | null): Promise<CustomerInfo | null> => enqueue(async () => {
    try {
      const sdk = await getSdk();
      if (!sdk?.getCustomerInfo || !(await applyIdentity(sdk, userId))) return null;
      return await sdk.getCustomerInfo();
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      console.warn('RevenueCat customer info unavailable', code);
      return null;
    }
  });

  // RevenueCat's IntroEligibility enum: 0 unknown, 1 ineligible, 2 eligible, 3 no intro offer.
  // Only confirmed answers may drive "trial" or "billed today" copy.
  const getPlanDetails = (userId: string | null): Promise<RevenueCatPlanDetails | null> => enqueue(async () => {
    try {
      const sdk = await getSdk();
      if (!sdk?.getOfferings || !(await applyIdentity(sdk, userId))) return null;
      const offering = await sdk.getOfferings();
      if (!offering.current) return null;

      const packages = offering.current.availablePackages.flatMap(packageItem => {
        const plan = (Object.keys(PACKAGE_ID) as PaywallPlan[]).find(key => PACKAGE_ID[key] === packageItem.identifier);
        return plan && packageItem.product.priceString.trim() ? [{ plan, packageItem }] : [];
      });
      if (!packages.length) return null;

      let eligibility: Record<string, { status: number }> = {};
      if (sdk.checkTrialOrIntroductoryPriceEligibility) {
        try {
          eligibility = await sdk.checkTrialOrIntroductoryPriceEligibility(
            packages.map(({ packageItem }) => packageItem.product.identifier),
          );
        } catch (error) {
          console.warn('RevenueCat intro eligibility unavailable', error);
        }
      }

      const eligibleStatus = sdk.INTRO_ELIGIBILITY_STATUS?.INTRO_ELIGIBILITY_STATUS_ELIGIBLE;
      return Object.fromEntries(packages.map(({ plan, packageItem }) => {
        const product = packageItem.product;
        const introPrice = product.introPrice;
        // StoreKit may report the ASC "1 week" trial as WEEK x 1 instead of DAY x 7.
        const hasConfiguredTrial = introPrice?.price === 0
          && ((introPrice.periodUnit === 'DAY' && introPrice.periodNumberOfUnits === PAYWALL_TRIAL.trialDays)
            || (introPrice.periodUnit === 'WEEK' && introPrice.periodNumberOfUnits * 7 === PAYWALL_TRIAL.trialDays));
        const trialEligibility = resolveTrialEligibility(
          eligibility[product.identifier]?.status,
          eligibleStatus,
          hasConfiguredTrial,
        );
        return [plan, {
          localizedPrice: product.priceString,
          trialEligible: trialEligibility === 'eligible',
          trialEligibility,
          productIdentifier: product.identifier,
        }];
      })) as RevenueCatPlanDetails;
    } catch (error) {
      console.warn('RevenueCat offering details unavailable', error);
      return null;
    }
  });

  const manageSubscriptions = (): Promise<ManageSubscriptionsResult> => enqueue(async (): Promise<ManageSubscriptionsResult> => {
    try {
      const sdk = await getSdk();
      if (!sdk?.showManageSubscriptions) return { status: 'error', message: MANAGE_SUBSCRIPTIONS_ERROR };
      await sdk.showManageSubscriptions();
      return undefined;
    } catch (error) {
      console.warn('RevenueCat manage subscriptions failed', error);
      return { status: 'error', message: MANAGE_SUBSCRIPTIONS_ERROR };
    }
  });

  const addCustomerInfoUpdateListener = async (listener: (info: CustomerInfo) => void) => {
    try {
      const sdk = await getSdk();
      if (!sdk?.addCustomerInfoUpdateListener) return () => undefined;
      sdk.addCustomerInfoUpdateListener(listener);
      return () => sdk.removeCustomerInfoUpdateListener?.(listener);
    } catch (error) {
      console.warn('RevenueCat listener unavailable', error);
      return () => undefined;
    }
  };

  return { syncUser, purchase, restore, getPremium, getCustomerInfo, getPlanDetails, addCustomerInfoUpdateListener, manageSubscriptions };
}

export function createRevenueCatIdentity(loadSdk: () => Promise<IdentitySdk | null>) {
  return createRevenueCatBilling(async () => loadSdk() as Promise<RevenueCatSdk | null>).syncUser;
}

async function loadPurchasesSdk(): Promise<RevenueCatSdk | null> {
  const apiKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  // shortcut: purchases are iOS-only; add Play Billing before Android subscriptions ship.
  if (Platform.OS !== 'ios' || !apiKey) return null;
  if (isBlockedTestKey(apiKey, __DEV__)) {
    console.error('RevenueCat Test Store key refused: release builds need the App Store key.');
    return null;
  }
  try {
    const { default: Purchases } = await import('react-native-purchases');
    Purchases.configure({ apiKey });
    return Purchases;
  } catch (error) {
    console.warn('RevenueCat unavailable in this build', error);
    return null;
  }
}

const billing = createRevenueCatBilling(loadPurchasesSdk);

// Identity and billing actions share one queue so account changes cannot race a purchase or restore.
export const syncRevenueCatUser = billing.syncUser;
export const purchaseRevenueCatPlan = billing.purchase;
export const restoreRevenueCatPurchases = billing.restore;
export const getRevenueCatPremium = billing.getPremium;
export const getRevenueCatCustomerInfo = billing.getCustomerInfo;
export const getRevenueCatPlanDetails = billing.getPlanDetails;
export const manageRevenueCatSubscriptions = billing.manageSubscriptions;
export const addRevenueCatCustomerInfoUpdateListener = billing.addCustomerInfoUpdateListener;

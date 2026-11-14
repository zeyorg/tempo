import assert from 'assert';
import {
  createRevenueCatBilling,
  getRevenueCatStatusCopy,
  hasPremiumEntitlement,
  isPremiumTrial,
  isPremiumTrialCancelled,
  cancelledTrialEndsAt,
  premiumPeriod,
  renewingTrialTerms,
  type RevenueCatSdk,
} from '../src/modules/revenueCat';
import type {
  CustomerInfo,
  PurchasesOfferings,
  PurchasesPackage,
} from 'react-native-purchases';

declare const test: (name: string, fn: () => void) => void;

const packageFor = (identifier: string) => {
  const plan = identifier.replace('$rc_', '') as 'annual' | 'monthly' | 'weekly';
  const products = {
    annual: { priceString: '€39,99', introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } },
    monthly: { priceString: '£7.99', introPrice: { price: 0.99, periodUnit: 'DAY', periodNumberOfUnits: 7 } },
    weekly: { priceString: '¥2.99', introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } },
  } as const;
  return {
    identifier,
    product: { identifier: `product-${plan}`, ...products[plan] },
  } as PurchasesPackage;
};

function customerInfo(active: boolean): CustomerInfo {
  return {
    entitlements: { active: active ? { tempo_premium: { isActive: true } } : {} },
  } as CustomerInfo;
}

test('RevenueCat entitlement lookup matches the configured Tempo entitlement key', () => {
  assert.strictEqual(hasPremiumEntitlement(customerInfo(true)), true);
});

function fakeSdk(options: {
  active?: boolean;
  purchaseError?: string;
  loginError?: boolean;
  appUserId?: string;
  restoreActive?: boolean;
  packages?: string[];
  purchaseGate?: Promise<void>;
  purchaseInfo?: CustomerInfo;
} = {}) {
  const calls: string[] = [];
  let anonymous = true;
  let info = customerInfo(options.active ?? false);
  const sdk: RevenueCatSdk = {
    PURCHASES_ERROR_CODE: {
      PURCHASE_CANCELLED_ERROR: '1',
      PAYMENT_PENDING_ERROR: '20',
    },
    async logIn(userId) {
      calls.push(`logIn:${userId}`);
      if (options.loginError) throw new Error('identity failed');
      anonymous = false;
      return undefined;
    },
    async logOut() {
      calls.push('logOut');
      anonymous = true;
      info = customerInfo(false);
      return info;
    },
    async isAnonymous() {
      return anonymous;
    },
    async getAppUserID() {
      return options.appUserId ?? '$RCAnonymousID:test';
    },
    async getOfferings() {
      calls.push('getOfferings');
      return {
        current: options.packages === undefined
          ? { availablePackages: ['$rc_weekly', '$rc_monthly', '$rc_annual'].map(packageFor) }
          : options.packages.length
            ? { availablePackages: options.packages.map(packageFor) }
            : null,
      } as PurchasesOfferings;
    },
    async purchasePackage(selectedPackage) {
      calls.push(`purchase:${selectedPackage.identifier}:start`);
      if (options.purchaseGate) await options.purchaseGate;
      if (options.purchaseError) throw { code: options.purchaseError };
      info = options.purchaseInfo ?? customerInfo(options.active ?? true);
      calls.push(`purchase:${selectedPackage.identifier}:end`);
      return { productIdentifier: 'com.tempo.premium', customerInfo: info } as never;
    },
    async restorePurchases() {
      calls.push('restorePurchases');
      info = customerInfo(options.restoreActive ?? false);
      return info;
    },
    async getCustomerInfo() {
      calls.push('getCustomerInfo');
      return info;
    },
    addCustomerInfoUpdateListener() {},
    removeCustomerInfoUpdateListener() { return true; },
  };
  return { sdk, calls };
}

function trialCustomerInfo(willRenew: boolean, expirationDateMillis: number | null = Date.parse('2026-06-22T10:00:00.000Z'), productIdentifier = 'product-annual'): CustomerInfo {
  return {
    entitlements: { active: { tempo_premium: {
      isActive: true,
      periodType: 'TRIAL',
      willRenew,
      expirationDateMillis,
      productIdentifier,
      latestPurchaseDateMillis: Date.parse('2026-06-15T10:00:00.000Z'),
    } } },
  } as unknown as CustomerInfo;
}

test('a purchase that starts a free trial reports the plan price and the store trial end date', async () => {
  const info = trialCustomerInfo(true);
  info.entitlements.active.tempo_premium = {
    ...info.entitlements.active.tempo_premium,
    latestPurchaseDateMillis: Date.parse('2026-01-01T10:00:00.000Z'),
  };
  const { sdk } = fakeSdk({ purchaseInfo: info });

  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');

  assert.deepStrictEqual(result, {
    status: 'purchased',
    hasPremium: true,
    trial: { localizedPrice: '€39,99/year', endsAt: new Date('2026-06-22T10:00:00.000Z') },
  });
});

test('a trial with no store expiry date ends one trial length after the SDK purchase timestamp', async () => {
  const info = trialCustomerInfo(true, null);
  const purchasedAt = new Date(2026, 5, 15, 23, 59);
  info.entitlements.active.tempo_premium = {
    ...info.entitlements.active.tempo_premium,
    latestPurchaseDateMillis: purchasedAt.getTime(),
  };
  const { sdk } = fakeSdk({ purchaseInfo: info });

  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');

  assert.ok(result.status === 'purchased' && result.trial);
  if (result.status !== 'purchased' || !result.trial?.endsAt) throw new Error('expected a trial end date');
  assert.deepStrictEqual(result.trial.endsAt, new Date(2026, 5, 22, 23, 59));
});

test('a trial with missing or invalid purchase timestamps keeps the current-time fallback', async () => {
  for (const timestamp of [undefined, null, NaN, Infinity, -Infinity, 8.64e15 + 1]) {
    const info = trialCustomerInfo(true, null);
    const entitlement = info.entitlements.active.tempo_premium;
    Reflect.deleteProperty(entitlement, 'latestPurchaseDateMillis');
    if (timestamp !== undefined) Reflect.set(entitlement, 'latestPurchaseDateMillis', timestamp);
    const { sdk } = fakeSdk({ purchaseInfo: info });
    const earliest = new Date();
    earliest.setDate(earliest.getDate() + 7);

    const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');

    const latest = new Date();
    latest.setDate(latest.getDate() + 7);
    if (result.status !== 'purchased' || !result.trial?.endsAt) throw new Error('expected a trial end date');
    assert.ok(result.trial.endsAt >= earliest && result.trial.endsAt <= latest, String(timestamp));
  }
});

test('trial state reads the Tempo entitlement: on trial, cancelled trial, and no entitlement', () => {
  assert.strictEqual(isPremiumTrial(trialCustomerInfo(true)), true);
  assert.strictEqual(isPremiumTrialCancelled(trialCustomerInfo(false)), true);
  assert.strictEqual(isPremiumTrialCancelled(trialCustomerInfo(true)), false);
  assert.strictEqual(isPremiumTrial(customerInfo(true)), false);
  assert.strictEqual(isPremiumTrialCancelled(customerInfo(false)), false);
});

test('RevenueCat purchase uses the selected package and reports active Premium', async () => {
  const { sdk, calls } = fakeSdk({ active: true });
  const billing = createRevenueCatBilling(async () => sdk);

  const result = await billing.purchase('user-a', 'annual');

  assert.deepStrictEqual(result, { status: 'purchased', hasPremium: true });
  assert.deepStrictEqual(calls, ['logIn:user-a', 'getOfferings', 'purchase:$rc_annual:start', 'purchase:$rc_annual:end']);
});

test('each plan purchases its live RevenueCat package lookup key', async () => {
  for (const plan of ['weekly', 'monthly', 'annual'] as const) {
    const { sdk, calls } = fakeSdk({ active: true });
    await createRevenueCatBilling(async () => sdk).purchase('user-a', plan);
    assert.ok(calls.includes(`purchase:$rc_${plan}:end`), plan);
  }
});

test('RevenueCat purchase reports cancellation and pending without granting access', async () => {
  const cancelled = fakeSdk({ purchaseError: '1' });
  const cancelledResult = await createRevenueCatBilling(async () => cancelled.sdk).purchase('user-a', 'monthly');
  assert.deepStrictEqual(cancelledResult, { status: 'cancelled' });

  const pending = fakeSdk({ purchaseError: '20' });
  const pendingResult = await createRevenueCatBilling(async () => pending.sdk).purchase('user-a', 'weekly');
  assert.deepStrictEqual(pendingResult, { status: 'pending' });
});

test('a resolved purchase without Premium reports a confirmation error, not pending approval', async () => {
  const { sdk } = fakeSdk({ active: false });
  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');

  assert.strictEqual(result.status, 'error');
  assert.match(result.status === 'error' ? result.message : '', /purchase completed.*premium could not be confirmed/i);
});

test('RevenueCat purchase fails clearly when the current offering lacks the selected package', async () => {
  const { sdk } = fakeSdk({ packages: ['$rc_monthly'] });
  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');
  assert.strictEqual(result.status, 'error');
  assert.match(result.message ?? '', /not available/i);
});

test('RevenueCat purchase fails closed when the account identity cannot be synchronized', async () => {
  const { sdk, calls } = fakeSdk({ loginError: true });
  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'annual');
  assert.strictEqual(result.status, 'error');
  assert.ok(!calls.includes('getOfferings'));
});

test('RevenueCat restore distinguishes an active entitlement from no purchases', async () => {
  const restored = fakeSdk({ restoreActive: true });
  assert.deepStrictEqual(
    await createRevenueCatBilling(async () => restored.sdk).restore('user-a'),
    { status: 'restored', hasPremium: true },
  );

  const empty = fakeSdk({ restoreActive: false });
  assert.deepStrictEqual(
    await createRevenueCatBilling(async () => empty.sdk).restore('user-a'),
    { status: 'nothing_to_restore', hasPremium: false },
  );
});

test('RevenueCat customer info reads the active Tempo entitlement', async () => {
  const { sdk } = fakeSdk({ active: true });
  const billing = createRevenueCatBilling(async () => sdk);
  assert.strictEqual(await billing.getPremium('user-a'), 'active');
  assert.strictEqual(await billing.getPremium('user-a'), 'active');
});

test('offline, RevenueCat already holds this account: Premium is read from its cache without a login', async () => {
  const { sdk, calls } = fakeSdk({ active: true, loginError: true, appUserId: 'user-a' });
  assert.strictEqual(await createRevenueCatBilling(async () => sdk).getPremium('user-a'), 'active');
  assert.ok(!calls.some(call => call.startsWith('logIn')));
});

test('offline, RevenueCat holds a different account: the check is unknown, never active, for this account', async () => {
  const { sdk } = fakeSdk({ active: true, loginError: true, appUserId: 'user-b' });
  assert.strictEqual(await createRevenueCatBilling(async () => sdk).getPremium('user-a'), 'unknown');
});

test('a purchase that fails on the network reports a retryable error and grants no Premium', async () => {
  const NETWORK_ERROR_CODE = '10';
  const { sdk, calls } = fakeSdk({ purchaseError: NETWORK_ERROR_CODE });

  const result = await createRevenueCatBilling(async () => sdk).purchase('user-a', 'monthly');

  assert.deepStrictEqual(result, { status: 'error', message: 'We could not complete that purchase. Please try again.' });
  assert.ok(!calls.includes('purchase:$rc_monthly:end'));
});

test('signing out or switching accounts never carries Premium over to the next account', async () => {
  const entitlements: Record<string, CustomerInfo> = {
    'user-a': customerInfo(true),
    'user-b': customerInfo(false),
  };
  let appUserId = '$RCAnonymousID:test';
  let info = customerInfo(false);
  const sdk = {
    PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1', PAYMENT_PENDING_ERROR: '20' },
    async logIn(userId: string) {
      appUserId = userId;
      info = entitlements[userId];
      return undefined;
    },
    async logOut() {
      appUserId = '$RCAnonymousID:test';
      info = customerInfo(false);
      return info;
    },
    async isAnonymous() {
      return appUserId.startsWith('$RCAnonymousID');
    },
    async getAppUserID() {
      return appUserId;
    },
    async getCustomerInfo() {
      return info;
    },
  } as unknown as RevenueCatSdk;
  const billing = createRevenueCatBilling(async () => sdk);

  assert.strictEqual(await billing.getPremium('user-a'), 'active');
  assert.strictEqual(await billing.getPremium(null), 'inactive');
  assert.strictEqual(await billing.getPremium('user-b'), 'inactive');
  assert.strictEqual(await billing.getPremium('user-a'), 'active');
});

test('renewing trial reminder terms use the matching RevenueCat product price and expiry', () => {
  assert.strictEqual(typeof renewingTrialTerms, 'function');
  const planDetails = {
    annual: { localizedPrice: '€39,99', trialEligible: true, trialEligibility: 'eligible' as const, productIdentifier: 'product-annual' },
    monthly: { localizedPrice: '£7.99', trialEligible: false, trialEligibility: 'ineligible' as const, productIdentifier: 'product-monthly' },
  };

  assert.deepStrictEqual(renewingTrialTerms(trialCustomerInfo(true), planDetails), {
    localizedPrice: '€39,99/year',
    endsAt: new Date('2026-06-22T10:00:00.000Z'),
  });
  assert.strictEqual(renewingTrialTerms(trialCustomerInfo(false), planDetails), null);
  assert.strictEqual(renewingTrialTerms(trialCustomerInfo(true, undefined, 'unknown-product'), planDetails), null);
  assert.strictEqual(renewingTrialTerms(trialCustomerInfo(true, null), planDetails)?.endsAt, undefined);
});

test('customer-info errors log only the safe RevenueCat error code', async () => {
  const { sdk } = fakeSdk();
  const sensitiveError = Object.assign(new Error('sensitive customer details'), { code: 'NETWORK_ERROR' });
  sdk.getCustomerInfo = async () => { throw sensitiveError; };
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };

  try {
    assert.strictEqual(await createRevenueCatBilling(async () => sdk).getCustomerInfo('user-a'), null);
    assert.deepStrictEqual(warnings, [['RevenueCat customer info unavailable', 'NETWORK_ERROR']]);
  } finally {
    console.warn = originalWarn;
  }
});

test('RevenueCat plan details use localized prices and only confirm a free seven-day trial', async () => {
  const { sdk, calls } = fakeSdk();
  const sdkWithEligibility = {
    ...sdk,
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    async checkTrialOrIntroductoryPriceEligibility(productIdentifiers: string[]) {
      calls.push(`checkEligibility:${productIdentifiers.length}`);
      return {
        'product-annual': { status: 2, description: 'Eligible' },
        'product-monthly': { status: 2, description: 'Eligible' },
        'product-weekly': { status: 1, description: 'Ineligible' },
      };
    },
  } as unknown as RevenueCatSdk;
  const billing = createRevenueCatBilling(async () => sdkWithEligibility);
  const details = await billing.getPlanDetails('user-a');

  assert.deepStrictEqual(details, {
    annual: { localizedPrice: '€39,99', trialEligible: true, trialEligibility: 'eligible', productIdentifier: 'product-annual' },
    monthly: { localizedPrice: '£7.99', trialEligible: false, trialEligibility: 'ineligible', productIdentifier: 'product-monthly' },
    weekly: { localizedPrice: '¥2.99', trialEligible: false, trialEligibility: 'ineligible', productIdentifier: 'product-weekly' },
  });
  assert.ok(calls.includes('checkEligibility:3'));
});

test('RevenueCat plan details accept a one-week trial reported as WEEK x 1', async () => {
  const { sdk } = fakeSdk();
  const weekPackage = packageFor('$rc_weekly');
  const weekProduct = { ...weekPackage.product, introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1 } };
  const sdkWithEligibility = {
    ...sdk,
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    async getOfferings() {
      const offerings = await sdk.getOfferings!();
      const current = offerings.current!;
      return {
        ...offerings,
        current: {
          ...current,
          availablePackages: current.availablePackages.map((p) => (
            p.identifier === '$rc_weekly' ? { ...p, product: weekProduct } : p
          )),
        },
      };
    },
    async checkTrialOrIntroductoryPriceEligibility() {
      return { 'product-weekly': { status: 2, description: 'Eligible' } };
    },
  } as unknown as RevenueCatSdk;
  const details = await createRevenueCatBilling(async () => sdkWithEligibility).getPlanDetails('user-a');

  assert.strictEqual(details?.weekly?.trialEligible, true);
  assert.strictEqual(details?.weekly?.trialEligibility, 'eligible');
});

test('RevenueCat plan details report unknown eligibility when the check cannot answer', async () => {
  const { sdk } = fakeSdk();
  const details = await createRevenueCatBilling(async () => sdk).getPlanDetails('user-a');

  assert.deepStrictEqual(details, {
    annual: { localizedPrice: '€39,99', trialEligible: false, trialEligibility: 'unknown', productIdentifier: 'product-annual' },
    monthly: { localizedPrice: '£7.99', trialEligible: false, trialEligibility: 'unknown', productIdentifier: 'product-monthly' },
    weekly: { localizedPrice: '¥2.99', trialEligible: false, trialEligibility: 'unknown', productIdentifier: 'product-weekly' },
  });
});

test('a thrown intro eligibility check leaves every plan unknown, never ineligible', async () => {
  const { sdk } = fakeSdk();
  const sdkWithFailingEligibility = {
    ...sdk,
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    async checkTrialOrIntroductoryPriceEligibility() {
      throw new Error('offline');
    },
  } as unknown as RevenueCatSdk;

  const details = await createRevenueCatBilling(async () => sdkWithFailingEligibility).getPlanDetails('user-a');

  for (const plan of ['annual', 'monthly', 'weekly'] as const) {
    assert.strictEqual(details?.[plan]?.trialEligibility, 'unknown', plan);
    assert.strictEqual(details?.[plan]?.trialEligible, false, plan);
  }
});

test('an unknown StoreKit eligibility status stays unknown instead of billing today', async () => {
  const { sdk } = fakeSdk();
  const sdkWithUnknownEligibility = {
    ...sdk,
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    async checkTrialOrIntroductoryPriceEligibility() {
      return {
        'product-annual': { status: 0 },
        'product-monthly': { status: 2 },
        'product-weekly': { status: 2 },
      };
    },
  } as unknown as RevenueCatSdk;

  const details = await createRevenueCatBilling(async () => sdkWithUnknownEligibility).getPlanDetails('user-a');

  assert.strictEqual(details?.annual?.trialEligibility, 'unknown');
  // Eligible status but a paid intro price is a confirmed non-trial, not an unknown.
  assert.strictEqual(details?.monthly?.trialEligibility, 'ineligible');
  assert.strictEqual(details?.weekly?.trialEligibility, 'eligible');
});

test('RevenueCat status copy includes loading and transaction outcomes', () => {
  assert.match(getRevenueCatStatusCopy('purchasing'), /connecting/i);
  assert.match(getRevenueCatStatusCopy('refreshing_prices'), /checking.*price/i);
  assert.match(getRevenueCatStatusCopy('cancelled'), /cancelled/i);
  assert.match(getRevenueCatStatusCopy('pending'), /pending/i);
  assert.match(getRevenueCatStatusCopy('error', 'Try again.'), /Try again/);
  assert.match(getRevenueCatStatusCopy('restored'), /active/i);
  assert.match(getRevenueCatStatusCopy('nothing_to_restore'), /no active/i);
});

test('a queued account switch waits until an in-flight purchase finishes', async () => {
  let finishPurchase!: () => void;
  const purchaseGate = new Promise<void>(resolve => { finishPurchase = resolve; });
  const { sdk, calls } = fakeSdk({ active: true, purchaseGate });
  const billing = createRevenueCatBilling(async () => sdk);

  const purchase = billing.purchase('user-a', 'monthly');
  await Promise.resolve();
  const switchAccount = billing.syncUser('user-b');
  finishPurchase();
  await Promise.all([purchase, switchAccount]);

  assert.ok(calls.indexOf('purchase:$rc_monthly:end') < calls.indexOf('logIn:user-b'));
});

test('manage subscriptions opens the native sheet and reports a failure instead of throwing', async () => {
  const { sdk } = fakeSdk();
  let opened = 0;
  const openable = { ...sdk, showManageSubscriptions: async () => { opened += 1; } } as RevenueCatSdk;
  assert.strictEqual(await createRevenueCatBilling(async () => openable).manageSubscriptions(), undefined);
  assert.strictEqual(opened, 1);

  const throwing = { ...sdk, showManageSubscriptions: async () => { throw new Error('sheet failed'); } } as RevenueCatSdk;
  const failed = await createRevenueCatBilling(async () => throwing).manageSubscriptions();
  assert.match(failed?.message ?? '', /open subscription settings/i);

  const unsupported = await createRevenueCatBilling(async () => sdk).manageSubscriptions();
  assert.match(unsupported?.message ?? '', /open subscription settings/i);
});

test('premium period reads a running trial, a paid period, and no entitlement from customer info', () => {
  assert.strictEqual(premiumPeriod(trialCustomerInfo(true)), 'trial');
  assert.strictEqual(premiumPeriod(customerInfo(true)), 'paid');
  assert.strictEqual(premiumPeriod(customerInfo(false)), 'none');
});

test('customer info is read for the synced account, and is unavailable when that identity cannot be synced', async () => {
  const { sdk } = fakeSdk({ active: true });
  const info = await createRevenueCatBilling(async () => sdk).getCustomerInfo('user-a');
  assert.strictEqual(info?.entitlements.active.tempo_premium?.isActive, true);

  const unsynced = fakeSdk({ active: true, loginError: true, appUserId: 'user-b' });
  assert.strictEqual(await createRevenueCatBilling(async () => unsynced.sdk).getCustomerInfo('user-a'), null);
});

test('a cancelled trial exposes its end date only when the store reports one', () => {
  assert.deepStrictEqual(cancelledTrialEndsAt(trialCustomerInfo(false)), new Date('2026-06-22T10:00:00.000Z'));
  assert.strictEqual(cancelledTrialEndsAt(trialCustomerInfo(true)), null, 'a trial still set to renew');
  assert.strictEqual(cancelledTrialEndsAt(trialCustomerInfo(false, null)), null, 'no end date to tell the user');
  const cancelledPaidPeriod = {
    entitlements: { active: { tempo_premium: { isActive: true, periodType: 'NORMAL', willRenew: false, expirationDateMillis: Date.parse('2026-07-22T10:00:00.000Z') } } },
  } as unknown as CustomerInfo;
  assert.strictEqual(cancelledTrialEndsAt(cancelledPaidPeriod), null, 'a cancelled paid period is not a trial');
});

test('an entitlement check RevenueCat cannot answer reports unknown, never active or inactive', async () => {
  const { sdk } = fakeSdk({ active: true });
  sdk.getCustomerInfo = async () => { throw { code: '10' }; };
  assert.strictEqual(await createRevenueCatBilling(async () => sdk).getPremium('user-a'), 'unknown');
});

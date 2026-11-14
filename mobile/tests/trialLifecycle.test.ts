import assert from 'assert';
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { renewingTrialTerms, premiumPeriod, cancelledTrialEndsAt, isPremiumTrialCancelled } from '../src/modules/revenueCat';
import { retryPendingTrialReminderCancellation, syncTrialReminderForSubscription } from '../src/shared/lib/trialReminder';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

// Only trusted repository source is compiled; no user input enters this callback harness.
function appCallback(start: string, end: string, dependencies: Record<string, any>) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8').replace(/\r\n/g, '\n');
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from !== -1 && to > from);
  const callback = source.slice(from + start.length, to);
  const compiled = ts.transpileModule(`const callback = ${callback};`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return new Function(...Object.keys(dependencies), `${compiled}\nreturn callback;`)(...Object.values(dependencies));
}

function foregroundHarness(unavailable: 'customer info' | 'plan details' = 'customer info', hasPremiumEntitlement = false) {
  const identity = { current: 'account-b' as string | null };
  const resolved = { current: true };
  const generation = { current: 1 };
  let switching = false;
  let pending = true;
  let available = false;
  let willRenew = true;
  let scheduled = false;
  let refreshes = 0;
  let cancels = 0;
  let reminderReconciliations = 0;
  let reminderRetries = 0;
  const notices: Array<{ isCurrent?: () => boolean }> = [];
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    getRevenueCatPremium: async () => true,
    getRevenueCatPlanDetails: async () => available || unavailable !== 'plan details'
      ? { annual: { localizedPrice: '$2.99', productIdentifier: 'annual' } } : null,
    getRevenueCatCustomerInfo: async () => {
      refreshes += 1;
      return available || unavailable !== 'customer info' ? { entitlements: { active: { tempo_premium: {
        latestPurchaseDateMillis: 1, isActive: true, periodType: 'TRIAL', willRenew, productIdentifier: 'annual',
      } } } } : null;
    },
    revenueCatAccountGenerationRef: generation,
    authenticatedOwnerIdRef: identity,
    setRevenueCatPlanDetails: () => {},
    setRevenueCatEntitlement: () => {},
    renewingTrialTerms,
    ownerIdRef: identity,
    syncTrialReminderForSubscription,
    getTrialReminderOwner: async () => identity.current,
    getPendingTrialReminderCancellation: async () => pending,
    setTrialReminderOwner: async () => {},
    scheduleTrialReminder: async () => { scheduled = true; return true; },
    cancelTrialReminder: async () => { scheduled = false; cancels += 1; return true; },
    setPendingTrialReminderCancellation: async (next: boolean) => { pending = next; },
    announceTrialNotices: async (state: { isCurrent?: () => boolean }) => { notices.push(state); },
    authIdentityResolvedRef: resolved,
    isAccountBoundaryInProgress: () => switching,
    premiumPeriod,
    cancelledTrialEndsAt,
  });
  const foreground = appCallback('const reconcileNotifications = ', ';\n    void reconcileNotifications().catch(', {
    // Fixture stub: recurring cancellation is outside this trial test.
    sweepPendingRecurringReminderCancels: async () => {},
    Platform: { OS: 'ios' },
    reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
    canScheduleRemindersForCurrentOwner: () => true,
    userStateRef: { current: { preferences: { notificationsEnabled: true } } },
    hasPremiumEntitlement,
    checkNotificationPermissionGranted: async () => true,
    isNotificationDeliveryBlocked: () => false,
    setNotificationsPermissionBlocked: () => {},
    loading: false,
    persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    retryPendingReminderCancellation: async () => { reminderRetries += 1; },
    getPendingReminderCancellation: async () => false,
    applyReminderReconciliation: async () => { reminderReconciliations += 1; },
    retryPendingTrialReminderCancellation,
    getPendingTrialReminderCancellation: async () => pending,
    cancelTrialReminder: async () => { scheduled = false; cancels += 1; return true; },
    setPendingTrialReminderCancellation: async (next: boolean) => { pending = next; },
    authIdentityResolvedRef: resolved,
    isAccountBoundaryInProgress: () => switching,
    ownerIdRef: identity,
    authSessionVersionRef: { current: 1 },
    authenticatedOwnerIdRef: identity,
    revenueCatAccountGenerationRef: generation,
    refreshRevenueCatEntitlement: refresh,
  });
  return {
    identity, resolved, generation, notices,
    switchAccount: () => { switching = true; },
    recover: () => { available = true; },
    cancelTrial: () => { willRenew = false; },
    foreground: async () => {
      await foreground();
      await new Promise<void>(resolve => setImmediate(resolve));
    },
    result: () => ({ pending, scheduled, refreshes, cancels }),
    reminderResult: () => ({ reminderReconciliations, reminderRetries }),
  };
}

test('rejected foreground sweep still runs trial cancellation recovery', async () => {
  const warnings: unknown[][] = [];
  let trialRetries = 0;
  const identity = { current: 'account-b' };
  const foreground = appCallback('const reconcileNotifications = ', ';\n    void reconcileNotifications().catch(', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    sweepPendingRecurringReminderCancels: async () => { throw new Error('private sweep detail'); },
    Platform: { OS: 'ios' }, userStateRef: { current: { preferences: {} } },
    reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
    hasPremiumEntitlement: false, setNotificationsPermissionBlocked: () => {}, loading: false,
    persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
    retryPendingReminderCancellation: async () => {}, getPendingReminderCancellation: async () => false,
    applyReminderReconciliation: async () => {},
    retryPendingTrialReminderCancellation: async () => { trialRetries++; },
    getPendingTrialReminderCancellation: async () => false, cancelTrialReminder: async () => true,
    setPendingTrialReminderCancellation: async () => {}, authIdentityResolvedRef: { current: true },
    isAccountBoundaryInProgress: () => false, ownerIdRef: identity, authSessionVersionRef: { current: 1 },
    authenticatedOwnerIdRef: identity, revenueCatAccountGenerationRef: { current: 1 },
    refreshRevenueCatEntitlement: async () => {},
  });
  await assert.doesNotReject(() => foreground());
  assert.strictEqual(trialRetries, 1);
  assert.deepStrictEqual(warnings, [['[tempo] recurring reminder cancellation sweep failed']]);
});

for (const premium of [false, true]) {
  test(`foreground preserves trial recovery alongside ${premium ? 'Premium' : 'free'} reminder refresh`, async () => {
    const app = foregroundHarness('customer info', premium);
    app.recover();
    await app.foreground();
    assert.deepStrictEqual(app.result(), { pending: false, scheduled: true, refreshes: 1, cancels: 1 });
    assert.deepStrictEqual(app.reminderResult(), {
      reminderReconciliations: 1,
      reminderRetries: 0,
    });
  });
}

for (const unavailable of ['customer info', 'plan details'] as const) {
  test(`foreground retries subscription refresh after cancellation cleared but ${unavailable} was unavailable`, async () => {
    const app = foregroundHarness(unavailable);
    await app.foreground();
    assert.deepStrictEqual(app.result(), { pending: false, scheduled: false, refreshes: 1, cancels: 1 });
    app.recover();
    await app.foreground();
    assert.deepStrictEqual(app.result(), { pending: false, scheduled: true, refreshes: 2, cancels: 1 });
  });
}

test('foreground refresh never schedules a cancelled trial after cancellation cleared', async () => {
  const app = foregroundHarness();
  await app.foreground();
  app.recover();
  app.cancelTrial();
  await app.foreground();
  assert.strictEqual(app.result().refreshes, 2);
  assert.strictEqual(app.result().scheduled, false);
});

test('a foreground refresh of a cancelled trial cancels its day-5 reminder', async () => {
  let scheduled = true;
  let pending = false;
  let cancels = 0;
  const identity = { current: 'account-b' as string | null };
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    getRevenueCatPremium: async () => 'active',
    getRevenueCatPlanDetails: async () => ({
      annual: {
        localizedPrice: '$39.99',
        trialEligible: false,
        trialEligibility: 'ineligible',
        productIdentifier: 'product-annual',
      },
    }),
    getRevenueCatCustomerInfo: async () => ({
      entitlements: { active: { tempo_premium: {
        isActive: true,
        periodType: 'TRIAL',
        willRenew: false,
        expirationDateMillis: Date.parse('2026-06-22T10:00:00.000Z'),
        productIdentifier: 'product-annual',
        latestPurchaseDateMillis: Date.parse('2026-06-15T10:00:00.000Z'),
      } } },
    }),
    revenueCatAccountGenerationRef: { current: 1 },
    authenticatedOwnerIdRef: identity,
    setRevenueCatPlanDetails: () => {},
    setRevenueCatEntitlement: () => {},
    renewingTrialTerms,
    isPremiumTrialCancelled,
    syncTrialReminderForSubscription,
    ownerIdRef: identity,
    getTrialReminderOwner: async () => identity.current,
    getPendingTrialReminderCancellation: async () => pending,
    setTrialReminderOwner: async () => {},
    scheduleTrialReminder: async () => { scheduled = true; return true; },
    cancelTrialReminder: async () => { scheduled = false; cancels += 1; return true; },
    setPendingTrialReminderCancellation: async (next: boolean) => { pending = next; },
    announceTrialNotices: async () => {},
    premiumPeriod: () => 'trial',
    cancelledTrialEndsAt: () => new Date('2026-06-22T10:00:00.000Z'),
    authIdentityResolvedRef: { current: true },
    isAccountBoundaryInProgress: () => false,
  });

  await refresh('account-b', 1);
  await new Promise<void>(resolve => setImmediate(resolve));

  assert.strictEqual(cancels, 1);
  assert.strictEqual(scheduled, false);
  assert.strictEqual(pending, false);
});

test('disposed subscription listeners cannot cancel the trial reminder', () => {
  let cancellations = 0;
  const dependencies = {
    disposed: true,
    isPremiumTrialCancelled: () => true,
    cancelTrialReminderRecorded: () => { cancellations++; return Promise.resolve(); },
    cancelTrialReminder: async () => true,
    setPendingTrialReminderCancellation: async () => {},
    authIdentityResolvedRef: { current: true },
    authenticatedOwnerIdRef: { current: 'account-b' },
    revenueCatAccountGenerationRef: { current: 1 },
    refreshRevenueCatEntitlement: () => {},
  };
  const listener = appCallback('addRevenueCatCustomerInfoUpdateListener(', ').then(removeListener => {', dependencies);
  listener({});
  assert.strictEqual(cancellations, 0);
  dependencies.disposed = false;
  const activeListener = appCallback('addRevenueCatCustomerInfoUpdateListener(', ').then(removeListener => {', dependencies);
  activeListener({});
  assert.strictEqual(cancellations, 1);
});

test('trial notice check warning omits sensitive errors and still updates entitlement', async () => {
  const warnings: unknown[][] = [];
  const entitlements: unknown[] = [];
  const notices: unknown[] = [];
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    getRevenueCatPremium: async () => 'active', getRevenueCatPlanDetails: async () => null,
    getRevenueCatCustomerInfo: async () => ({}), revenueCatAccountGenerationRef: { current: 1 },
    authenticatedOwnerIdRef: { current: 'account-b' }, setRevenueCatPlanDetails: () => {},
    setRevenueCatEntitlement: (update: (previous: unknown) => unknown) => entitlements.push(update({ ownerId: null, active: false })),
    renewingTrialTerms: () => null,
    isPremiumTrialCancelled: () => false,
    premiumPeriod: () => 'trial', cancelledTrialEndsAt: () => null,
    authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
    announceTrialNotices: async (value: unknown) => { notices.push(value); throw new Error('synthetic-private-notice'); },
  });
  await refresh('account-b', 1);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.strictEqual(notices.length, 1);
  assert.deepStrictEqual(entitlements, [{ ownerId: 'account-b', active: true }]);
  assert.deepStrictEqual(warnings, [['[tempo] trial notice check failed']]);
});

test('a refresh that sees a cancelled trial cancels the reminder', async () => {
  let cancellations = 0;
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    console: { warn: () => {} },
    getRevenueCatPremium: async () => 'active', getRevenueCatPlanDetails: async () => null,
    getRevenueCatCustomerInfo: async () => ({}), revenueCatAccountGenerationRef: { current: 1 },
    authenticatedOwnerIdRef: { current: 'account-b' }, ownerIdRef: { current: 'account-b' },
    setRevenueCatPlanDetails: () => {}, setRevenueCatEntitlement: () => {},
    renewingTrialTerms: () => null,
    isPremiumTrialCancelled: () => true,
    premiumPeriod: () => 'trial', cancelledTrialEndsAt: () => new Date(),
    authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
    announceTrialNotices: async () => {},
    syncTrialReminderForSubscription: (args: { willRenew?: boolean }) => {
      if (args.willRenew === false) cancellations += 1;
      return Promise.resolve();
    },
    getTrialReminderOwner: async () => null,
    getPendingTrialReminderCancellation: async () => false,
    setTrialReminderOwner: async () => {},
    scheduleTrialReminder: async () => true,
    cancelTrialReminder: async () => true,
    setPendingTrialReminderCancellation: async () => {},
  });
  await refresh('account-b', 1);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.strictEqual(cancellations, 1);
});

test('an unknown entitlement check keeps the same owner\'s verified Premium and never carries it to another owner', async () => {
  const refreshWith = (previous: { ownerId: string | null; active: boolean }) => {
    const entitlements: unknown[] = [];
    const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
      console: { warn: () => {} },
      getRevenueCatPremium: async () => 'unknown', getRevenueCatPlanDetails: async () => null,
      getRevenueCatCustomerInfo: async () => null, revenueCatAccountGenerationRef: { current: 1 },
      authenticatedOwnerIdRef: { current: 'account-b' }, setRevenueCatPlanDetails: () => {},
      setRevenueCatEntitlement: (update: (value: unknown) => unknown) => entitlements.push(update(previous)),
      renewingTrialTerms: () => null, isPremiumTrialCancelled: () => false,
      premiumPeriod: () => null, cancelledTrialEndsAt: () => null,
      authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
      announceTrialNotices: async () => {},
    });
    return refresh('account-b', 1).then(() => entitlements);
  };
  assert.deepStrictEqual(await refreshWith({ ownerId: 'account-b', active: true }), [{ ownerId: 'account-b', active: true, checkFailed: true }]);
  assert.deepStrictEqual(await refreshWith({ ownerId: 'account-a', active: true }), [{ ownerId: 'account-b', active: false, checkFailed: true }]);
});

test('trial welcome warning omits sensitive errors and preserves purchase result', async () => {
  const warnings: unknown[][] = [];
  const owners: unknown[] = [];
  const plan = { localizedPrice: '$2.99', trialEligible: false };
  const result = { status: 'purchased', hasPremium: true };
  const upgrade = appCallback('const handleUpgrade = useCallback(', ', [isAccountBoundaryInProgress, revenueCatPlanDetails', {
    console: { warn: (...args: unknown[]) => warnings.push(args) },
    authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
    authenticatedOwnerIdRef: { current: 'account-b' }, revenueCatAccountGenerationRef: { current: 1 },
    revenueCatPlanDetails: { annual: plan }, getRevenueCatPlanDetails: async () => ({ annual: plan }),
    setRevenueCatPlanDetails: () => {}, purchaseRevenueCatPlan: async () => result,
    setRevenueCatEntitlement: () => {}, setTrialWelcomeOwner: async (owner: unknown) => {
      owners.push(owner); throw { message: 'synthetic-private-welcome' };
    },
  });
  assert.strictEqual(await upgrade('annual'), result);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepStrictEqual(owners, [null]);
  assert.deepStrictEqual(warnings, [['[tempo] trial welcome record failed']]);
});

test('trial reminder callbacks never log sensitive async errors', async () => {
  const marker = 'synthetic-sensitive-provider-storage-marker';
  const warnings: unknown[][] = [];
  const logged = { warn: (...args: unknown[]) => warnings.push(args) };
  const fail = async () => { throw new Error(marker); };
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  const shared = {
    console: logged,
    getTrialReminderOwner: async () => null,
    getPendingTrialReminderCancellation: async () => false,
    setTrialReminderOwner: async () => {},
    setPendingTrialReminderCancellation: async () => {},
    scheduleTrialReminder: async () => true,
    cancelTrialReminder: async () => true,
  };
  const account = appCallback('const cancelTrialReminderAfterAccountChange = useCallback(', ', []);', {
    ...shared, cancelTrialReminderForAccount: fail,
  });
  account('account-b', false);
  await settle();

  const identity = { current: 'account-b' };
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    ...shared,
    getRevenueCatPremium: async () => true,
    getRevenueCatPlanDetails: async () => ({}),
    getRevenueCatCustomerInfo: async () => ({ entitlements: { active: { tempo_premium: { latestPurchaseDateMillis: 1 } } } }),
    revenueCatAccountGenerationRef: { current: 1 }, authenticatedOwnerIdRef: identity, ownerIdRef: identity,
    setRevenueCatPlanDetails: () => {}, setRevenueCatEntitlement: () => {},
    renewingTrialTerms: () => ({}), syncTrialReminderForSubscription: fail,
    announceTrialNotices: async () => {}, premiumPeriod: () => null, cancelledTrialEndsAt: () => null,
    authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
  });
  await refresh('account-b', 1);
  await settle();

  const plan = { localizedPrice: '$2.99', trialEligible: true };
  const upgrade = appCallback('const handleUpgrade = useCallback(', ', [isAccountBoundaryInProgress, revenueCatPlanDetails', {
    ...shared, authIdentityResolvedRef: { current: true },
    isAccountBoundaryInProgress: () => false, authenticatedOwnerIdRef: identity,
    revenueCatAccountGenerationRef: { current: 1 }, revenueCatPlanDetails: { annual: plan },
    getRevenueCatPlanDetails: async () => ({ annual: plan }), setRevenueCatPlanDetails: () => {},
    requestNotificationPermission: async () => {}, purchaseRevenueCatPlan: async () => ({ status: 'purchased', trial: {} }),
    setRevenueCatEntitlement: () => {}, setTrialWelcomeOwner: async () => {}, ownerIdRef: identity,
    syncTrialReminderForSubscription: fail, setTrialNotice: () => {},
  });
  await upgrade('annual');
  await settle();

  for (const failure of ['retry', 'refresh']) {
    const foreground = appCallback('const reconcileNotifications = ', ';\n    void reconcileNotifications().catch(', {
      // Fixture stub: recurring cancellation is outside this warning test.
      sweepPendingRecurringReminderCancels: async () => {},
      ...shared, Platform: { OS: 'ios' }, userStateRef: { current: { preferences: {} } },
      reminderForegroundGenerationRef: { current: 0 }, notificationPreferenceGenerationRef: { current: 0 },
      hasPremiumEntitlement: false, setNotificationsPermissionBlocked: () => {}, loading: false,
      persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
      retryPendingReminderCancellation: async () => {}, getPendingReminderCancellation: async () => false,
      applyReminderReconciliation: async () => {},
      retryPendingTrialReminderCancellation: failure === 'retry' ? fail : async () => true,
      authIdentityResolvedRef: { current: true }, isAccountBoundaryInProgress: () => false,
      ownerIdRef: identity, authSessionVersionRef: { current: 1 },
      authenticatedOwnerIdRef: identity, revenueCatAccountGenerationRef: { current: 1 },
      refreshRevenueCatEntitlement: failure === 'refresh' ? fail : async () => {},
    });
    await foreground();
    await settle();
  }

  let refreshes = 0;
  const listenerDependencies = {
    ...shared, disposed: false, isPremiumTrialCancelled: () => true,
    cancelTrialReminderRecorded: fail, authIdentityResolvedRef: { current: true },
    authenticatedOwnerIdRef: identity, revenueCatAccountGenerationRef: { current: 1 },
    refreshRevenueCatEntitlement: () => { refreshes++; },
  };
  const listener = appCallback('addRevenueCatCustomerInfoUpdateListener(', ').then(removeListener => {', listenerDependencies);
  listener({});
  await settle();
  assert.strictEqual(refreshes, 1);
  listenerDependencies.disposed = true;
  const disposed = appCallback('addRevenueCatCustomerInfoUpdateListener(', ').then(removeListener => {', listenerDependencies);
  disposed({});
  await settle();
  assert.strictEqual(refreshes, 1);
  assert.deepStrictEqual(warnings, [
    ['[tempo] trial reminder cancellation failed'],
    ['[tempo] trial reminder refresh failed'],
    ['[tempo] trial reminder bookkeeping failed'],
    ['[tempo] trial reminder cancellation retry failed'],
    ['[tempo] trial reminder refresh after cancellation retry failed'],
    ['[tempo] trial reminder cancellation failed'],
  ]);
});

test('AppRoot notice validity follows the current owner, generation and resolved account boundary', async () => {
  for (const mode of ['owner', 'generation', 'unresolved', 'switching']) {
    const app = foregroundHarness();
    app.recover();
    await app.foreground();
    const notice = app.notices[0];
    assert.ok(notice);
    assert.strictEqual(notice.isCurrent?.(), true);
    if (mode === 'owner') app.identity.current = 'account-c';
    if (mode === 'generation') app.generation.current += 1;
    if (mode === 'unresolved') app.resolved.current = false;
    if (mode === 'switching') app.switchAccount();
    assert.strictEqual(notice.isCurrent?.(), false, mode);
  }
});

test('foreground skips subscription refresh for unresolved, switching and signed-out identities', async () => {
  for (const mode of ['unresolved', 'switching', 'signed-out']) {
    const app = foregroundHarness();
    if (mode === 'unresolved') app.resolved.current = false;
    if (mode === 'switching') app.switchAccount();
    if (mode === 'signed-out') app.identity.current = null;
    await app.foreground();
    assert.strictEqual(app.result().refreshes, 0, mode);
  }
});

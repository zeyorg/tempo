import assert from 'assert';
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { renewingTrialTerms, premiumPeriod, cancelledTrialEndsAt } from '../src/modules/revenueCat';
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

function foregroundHarness(
  unavailable: 'customer info' | 'plan details' = 'customer info',
  hasPremiumEntitlement = false,
  pendingReminderCancellation = false,
) {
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
  let reminderCancellationPending = pendingReminderCancellation;
  const notices: Array<{ isCurrent?: () => boolean }> = [];
  const refresh = appCallback('const refreshRevenueCatEntitlement = useCallback(', ', [announceTrialNotices', {
    PAYWALL_LIVE: false,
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
  const reconcileNotifications = appCallback(
    'const reconcileNotificationState = useCallback(',
    ', [applyReminderReconciliation, isAccountBoundaryInProgress]);',
    {
      Platform: { OS: 'ios' },
      persistenceBarrierRef: { current: { hasLoadSucceeded: () => true } },
      isAccountBoundaryInProgress: () => switching,
      ownerIdRef: identity,
      userStateRef: { current: { preferences: { notificationsEnabled: true }, sessions: [], plannedReps: [] } },
      checkNotificationPermissionGranted: async () => true,
      isNotificationDeliveryBlocked: () => false,
      setNotificationsPermissionBlocked: () => {},
      retryPendingReminderCancellation: async ({ stateLoaded, ownerId, getCurrentOwnerId, readPending, reconcile }: {
        stateLoaded: boolean;
        ownerId: string | null;
        getCurrentOwnerId: () => string | null;
        readPending: () => Promise<boolean>;
        reconcile: (expectedOwnerId?: string | null) => Promise<unknown>;
      }) => {
        if (!stateLoaded || getCurrentOwnerId() !== ownerId || !await readPending() || getCurrentOwnerId() !== ownerId) return false;
        reminderRetries += 1;
        await reconcile(ownerId);
        reminderCancellationPending = false;
        return true;
      },
      getPendingReminderCancellation: async () => reminderCancellationPending,
      applyReminderReconciliation: async () => { reminderReconciliations += 1; return true; },
    },
  );
  const retryTrialReminderOnForeground = appCallback(
    'const retryTrialReminderOnForeground = useCallback(',
    ', [isAccountBoundaryInProgress, refreshRevenueCatEntitlement]);',
    {
      Platform: { OS: 'ios' },
      retryPendingTrialReminderCancellation,
      getPendingTrialReminderCancellation: async () => pending,
      cancelTrialReminder: async () => { scheduled = false; cancels += 1; return true; },
      setPendingTrialReminderCancellation: async (next: boolean) => { pending = next; },
      authIdentityResolvedRef: resolved,
      authenticatedOwnerIdRef: identity,
      revenueCatAccountGenerationRef: generation,
      isAccountBoundaryInProgress: () => switching,
      refreshRevenueCatEntitlement: refresh,
    },
  );
  return {
    identity, resolved, generation, notices,
    switchAccount: () => { switching = true; },
    recover: () => { available = true; },
    cancelTrial: () => { willRenew = false; },
    foreground: async () => {
      reconcileNotifications();
      retryTrialReminderOnForeground();
      await new Promise<void>(resolve => setImmediate(resolve));
    },
    result: () => ({ pending, scheduled, refreshes, cancels }),
    reminderResult: () => ({ reminderReconciliations, reminderRetries }),
  };
}

test('enabled notifications retry a pending reminder-cancellation marker on foreground', async () => {
  const app = foregroundHarness('customer info', false, true);
  await app.foreground();

  assert.deepStrictEqual(app.reminderResult(), {
    reminderReconciliations: 1,
    reminderRetries: 1,
  });
});

for (const premium of [false, true]) {
  test(`foreground preserves trial recovery alongside owner-aware reminders for ${premium ? 'Premium' : 'free'} users`, async () => {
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

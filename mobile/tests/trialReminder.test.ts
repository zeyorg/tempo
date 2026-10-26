import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { formatPaywallDate, getBillingDate, getReminderDate, PAYWALL_TRIAL, type TrialTerms } from '../src/shared/constants/paywall';
import {
  cancelTrialReminderRecorded,
  cancelTrialReminderWith,
  cancelTrialReminderForAccount,
  retryPendingTrialReminderCancellation,
  scheduleTrialReminderWith,
  syncTrialReminderForSubscription,
  trialReminderRequest,
  TRIAL_REMINDER_ID,
} from '../src/shared/lib/trialReminder';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const trialStart = new Date('2026-06-15T10:00:00.000Z');
const trial = { localizedPrice: '$2.99', endsAt: new Date('2026-06-22T10:00:00.000Z') };
const testNow = new Date('2026-06-01T00:00:00.000Z');

// Stands in for expo-notifications: pending requests keyed by identifier, as the OS keeps them.
function fakeNotifications(status: 'granted' | 'denied') {
  const pending = new Map<string, any>();
  const cancelled: string[] = [];
  return {
    pending,
    cancelled,
    SchedulableTriggerInputTypes: { DATE: 'date' },
    async getPermissionsAsync() {
      return { status };
    },
    async getAllScheduledNotificationsAsync() {
      return [...pending.values()];
    },
    async scheduleNotificationAsync(request: any) {
      pending.set(request.identifier, request);
      return request.identifier;
    },
    async cancelScheduledNotificationAsync(identifier: string) {
      cancelled.push(identifier);
      pending.delete(identifier);
    },
  };
}

test('the trial reminder falls on day 5, two days before billing on day 7', () => {
  assert.strictEqual(PAYWALL_TRIAL.reminderDay, 5);
  assert.strictEqual(PAYWALL_TRIAL.trialDays, 7);
  assert.strictEqual(getReminderDate(trialStart).toISOString(), '2026-06-20T10:00:00.000Z');
});

test('the trial reminder request has one fixed identifier, a date trigger, and copy that names the price and billing date', () => {
  const request = trialReminderRequest(fakeNotifications('granted'), trialStart, trial);

  assert.strictEqual(request.identifier, TRIAL_REMINDER_ID);
  assert.strictEqual(request.trigger.type, 'date');
  assert.strictEqual(request.trigger.date.toISOString(), '2026-06-20T10:00:00.000Z');
  assert.strictEqual(request.content.title, 'Your free trial ends in 2 days');
  assert.strictEqual(
    request.content.body,
    `If you keep your trial, you'll be charged $2.99 on ${formatPaywallDate(trial.endsAt)}. Cancel anytime in Apple settings.`,
  );
});

test('a three-day trial reminder is two days before the store end date', () => {
  const request = trialReminderRequest(fakeNotifications('granted'), trialStart, {
    localizedPrice: '$2.99/year',
    endsAt: new Date('2026-06-18T10:00:00.000Z'),
  });

  assert.strictEqual(request.trigger.date.toISOString(), '2026-06-16T10:00:00.000Z');
});

test('when the store end date is absent, the trigger falls back to purchase plus five days', () => {
  const request = trialReminderRequest(fakeNotifications('granted'), trialStart, { localizedPrice: '$2.99/year' });

  assert.strictEqual(request.trigger.date.toISOString(), '2026-06-20T10:00:00.000Z');
  assert.strictEqual(request.content.body, `If you keep your trial, you'll be charged $2.99/year on ${formatPaywallDate(getBillingDate(trialStart))}. Cancel anytime in Apple settings.`);
});

test('a reminder whose trigger is already past is not scheduled', async () => {
  const notifications = fakeNotifications('granted');
  const scheduled = await scheduleTrialReminderWith(
    notifications,
    trialStart,
    { localizedPrice: '$2.99/year', endsAt: new Date('2026-06-20T10:00:00.000Z') },
    new Date('2026-06-21T10:00:00.000Z'),
  );

  assert.strictEqual(scheduled, false);
  assert.strictEqual(notifications.pending.size, 0);
});

test('the trial reminder id sits outside the daily and rep families that reconciliation cancels', () => {
  assert.ok(!TRIAL_REMINDER_ID.startsWith('tempo-daily-'));
  assert.ok(!TRIAL_REMINDER_ID.startsWith('tempo-rep-'));
});

test('scheduling the trial reminder needs notification permission', async () => {
  const granted = fakeNotifications('granted');
  assert.strictEqual(await scheduleTrialReminderWith(granted, trialStart, trial, testNow), true);
  assert.deepStrictEqual([...granted.pending.keys()], [TRIAL_REMINDER_ID]);

  const denied = fakeNotifications('denied');
  assert.strictEqual(await scheduleTrialReminderWith(denied, trialStart, trial, testNow), false);
  assert.strictEqual(denied.pending.size, 0);
});

test('scheduling again replaces the pending trial reminder instead of adding a second one', async () => {
  const notifications = fakeNotifications('granted');
  await scheduleTrialReminderWith(notifications, trialStart, trial, testNow);
  await scheduleTrialReminderWith(notifications, new Date('2026-06-16T10:00:00.000Z'), {
    ...trial,
    endsAt: new Date('2026-06-23T10:00:00.000Z'),
  }, testNow);

  assert.strictEqual(notifications.pending.size, 1);
  assert.strictEqual(
    notifications.pending.get(TRIAL_REMINDER_ID).trigger.date.toISOString(),
    '2026-06-21T10:00:00.000Z',
  );
});

test('a refused trial reminder is reported as not scheduled, not thrown', async () => {
  const notifications = fakeNotifications('granted');
  notifications.scheduleNotificationAsync = async () => {
    throw new Error('os refused');
  };

  assert.strictEqual(await scheduleTrialReminderWith(notifications, trialStart, trial, testNow), false);
});

test('cancelling removes only the trial reminder and leaves daily reminders alone', async () => {
  const notifications = fakeNotifications('granted');
  await scheduleTrialReminderWith(notifications, trialStart, trial, testNow);
  notifications.pending.set('tempo-daily-1', { identifier: 'tempo-daily-1' });

  assert.strictEqual(await cancelTrialReminderWith(notifications), true);
  assert.deepStrictEqual([...notifications.pending.keys()], ['tempo-daily-1']);
});

test('cancelling with no trial reminder pending does nothing', async () => {
  const notifications = fakeNotifications('granted');

  assert.strictEqual(await cancelTrialReminderWith(notifications), true);
  assert.deepStrictEqual(notifications.cancelled, []);
});

test('AppRoot schedules the reminder for a trial purchase and cancels it when the trial stops renewing', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');

  assert.ok(source.includes("if (result.status === 'purchased' && result.trial) {"));
  assert.ok(source.includes('setOwner: () => setTrialReminderOwner(ownerId)'));
  assert.ok(source.includes('readOwner: getTrialReminderOwner'));
  assert.ok(source.includes('sameOwner: ownerIdRef.current === ownerId'));
  assert.ok(source.includes('schedule: terms => scheduleTrialReminder(new Date(), terms)'));
  assert.ok(source.includes('if (isPremiumTrialCancelled(info)) {'));
  assert.ok(source.includes('cancelTrialReminderRecorded({ cancel: cancelTrialReminder, record: setPendingTrialReminderCancellation })'));
});

test('a RevenueCat refresh reschedules renewing trials, including a successful restore', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const refreshStart = source.indexOf('const refreshRevenueCatEntitlement = useCallback(');
  const refreshEnd = source.indexOf('const observeAuthenticatedOwner', refreshStart);
  const restoreStart = source.indexOf('const handleRestorePurchases = useCallback(');
  const restoreEnd = source.indexOf('const setActiveRepBoundaryInProgress', restoreStart);

  assert.ok(refreshStart !== -1 && refreshEnd !== -1);
  assert.ok(restoreStart !== -1 && restoreEnd !== -1);
  assert.ok(source.slice(refreshStart, refreshEnd).includes('renewingTrialTerms(customerInfo, planDetails)'));
  assert.ok(source.slice(refreshStart, refreshEnd).includes('syncTrialReminderForSubscription({'));
  assert.ok(source.slice(restoreStart, restoreEnd).includes("result.status === 'restored'"));
  assert.ok(source.slice(restoreStart, restoreEnd).includes('refreshRevenueCatEntitlement(ownerId, generation)'));
});

test('an in-app trial asks for notification permission before the Apple sheet, so its reminder can be scheduled', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleUpgrade = useCallback');
  const purchase = source.indexOf('await purchaseRevenueCatPlan(ownerId, plan);', start);

  assert.ok(start !== -1 && purchase !== -1);
  assert.ok(source.slice(start, purchase).includes('if (latestDetails.trialEligible) await requestNotificationPermission();'));
});

test('a trial reminder cancellation that fails is recorded, and a successful one clears the record', async () => {
  const recorded: boolean[] = [];
  const record = async (pending: boolean) => { recorded.push(pending); };

  await cancelTrialReminderRecorded({ cancel: async () => true, record });
  await cancelTrialReminderRecorded({ cancel: async () => false, record });

  assert.deepStrictEqual(recorded, [false, true]);
});

test('a cancelled trial gets a pending reminder again when renewal is re-enabled', async () => {
  assert.strictEqual(typeof syncTrialReminderForSubscription, 'function');
  const notifications = fakeNotifications('granted');
  const trialStart = new Date('2027-01-01T10:00:00.000Z');
  const renewedTrial: TrialTerms = { localizedPrice: '$2.99/year', endsAt: new Date('2027-01-08T10:00:00.000Z') };
  let cancelPending = false;
  const common = {
    isTrial: true,
    schedule: (terms: TrialTerms) => scheduleTrialReminderWith(notifications, trialStart, terms, testNow),
    cancel: () => cancelTrialReminderWith(notifications),
    readPending: async () => cancelPending,
    record: async (pending: boolean) => { cancelPending = pending; },
  };

  await syncTrialReminderForSubscription({ ...common, willRenew: false });
  assert.strictEqual(notifications.pending.size, 0);

  await syncTrialReminderForSubscription({ ...common, willRenew: true, trial: renewedTrial });
  await syncTrialReminderForSubscription({ ...common, willRenew: true, trial: renewedTrial });
  assert.strictEqual(notifications.pending.size, 1, 'a repeated active update replaces the same reminder');
  assert.strictEqual(notifications.pending.has(TRIAL_REMINDER_ID), true);
  assert.strictEqual(cancelPending, false);
});

test('a thrown trial-cancel failure is recorded and removed by the next foreground retry', async () => {
  let pending = false;
  let cancels = 0;
  const cancel = async () => {
    cancels += 1;
    if (cancels === 1) throw new Error('notification service unavailable');
    return true;
  };
  const record = async (next: boolean) => { pending = next; };

  await cancelTrialReminderRecorded({ cancel, record }).catch(() => {});
  assert.strictEqual(pending, true, 'a thrown cancel must leave the retry marker set');

  await retryPendingTrialReminderCancellation({
    readPending: async () => pending,
    cancel,
    record,
  });
  assert.strictEqual(cancels, 2);
  assert.strictEqual(pending, false);
});

test('the foreground retry cancels only when a failed cancellation is recorded, and clears the record once it succeeds', async () => {
  let pending = false;
  let cancels = 0;
  const retry = () => retryPendingTrialReminderCancellation({
    readPending: async () => pending,
    cancel: async () => { cancels += 1; return true; },
    record: async (next: boolean) => { pending = next; },
  });

  assert.strictEqual(await retry(), false);
  assert.strictEqual(cancels, 0, 'a live trial reminder is left alone when no cancellation failed');

  pending = true;
  assert.strictEqual(await retry(), true);
  assert.strictEqual(cancels, 1);
  assert.strictEqual(pending, false);
});

test('a successful foreground retry lets the current owner rebuild its trial reminder', async () => {
  let pending = true;
  let reminderOwner: string | null = 'account-b';
  let scheduledOwner: string | null = 'account-a';
  const cleared = await retryPendingTrialReminderCancellation({
    readPending: async () => pending,
    cancel: async () => { scheduledOwner = null; return true; },
    record: async next => { pending = next; },
  });

  if (cleared) {
    await syncTrialReminderForSubscription({
      isTrial: true,
      willRenew: true,
      trial,
      ownerId: 'account-b',
      sameOwner: true,
      readOwner: async () => reminderOwner,
      readPending: async () => pending,
      setOwner: async () => { reminderOwner = 'account-b'; },
      schedule: async () => { scheduledOwner = 'account-b'; return true; },
      cancel: async () => { scheduledOwner = null; return true; },
      record: async next => { pending = next; },
    });
  }

  assert.strictEqual(cleared, true);
  assert.strictEqual(scheduledOwner, 'account-b');
});

test('a retry that still fails keeps the record for the next foreground', async () => {
  let pending = true;
  await retryPendingTrialReminderCancellation({
    readPending: async () => pending,
    cancel: async () => false,
    record: async (next: boolean) => { pending = next; },
  });

  assert.strictEqual(pending, true);
});

test('subscription sync does not schedule after old-account cancellation fails', async () => {
  let pendingCancellation = false;
  let reminderOwner = 'account-a';
  let scheduleCalls = 0;
  const options = Object.assign({
    isTrial: true,
    willRenew: true,
    trial,
    ownerId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    setOwner: async () => { reminderOwner = 'account-b'; },
    schedule: async () => { scheduleCalls += 1; return true; },
    cancel: async () => false,
    record: async (next: boolean) => { pendingCancellation = next; },
  }, { readPending: async () => pendingCancellation });

  await syncTrialReminderForSubscription(options).catch(() => {});

  assert.strictEqual(scheduleCalls, 0);
  assert.strictEqual(reminderOwner, 'account-a');
  assert.strictEqual(pendingCancellation, true);
});

test('a replacement trial reminder waits until pending cancellation has cleared', async () => {
  let pendingCancellation = true;
  let reminderOwner = 'account-a';
  let scheduledOwner: string | null = 'account-a';
  let scheduleCalls = 0;
  const options = Object.assign({
    isTrial: true,
    willRenew: true,
    trial,
    ownerId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    setOwner: async () => { reminderOwner = 'account-b'; },
    schedule: async () => {
      scheduleCalls += 1;
      scheduledOwner = 'account-b';
      return true;
    },
    cancel: async () => false,
    record: async (next: boolean) => {
      if (!next) throw new Error('storage unavailable');
      pendingCancellation = true;
    },
  }, { readPending: async () => pendingCancellation });

  await syncTrialReminderForSubscription(options).catch(() => {});

  assert.strictEqual(scheduleCalls, 0, 'a new reminder must not be scheduled while cancellation is still pending');
  assert.strictEqual(scheduledOwner, 'account-a');
  assert.strictEqual(reminderOwner, 'account-a');
  assert.strictEqual(pendingCancellation, true);
});

test('signing out from A and then signing in to B cancels A\'s trial reminder', async () => {
  assert.strictEqual(typeof cancelTrialReminderForAccount, 'function');
  let reminderOwner: string | null = 'account-a';
  let pending = true;
  let cancels = 0;

  await cancelTrialReminderForAccount({
    userId: 'account-b',
    sameOwner: true,
    readOwner: async () => reminderOwner,
    cancel: async () => { cancels += 1; pending = false; return true; },
    record: async () => {},
  });

  assert.strictEqual(cancels, 1);
  assert.strictEqual(pending, false);
});

test('signing out from A and then signing back in to A keeps A\'s trial reminder', async () => {
  assert.strictEqual(typeof cancelTrialReminderForAccount, 'function');
  let reminderOwner: string | null = 'account-a';
  let pending = true;
  let cancels = 0;

  await cancelTrialReminderForAccount({
    userId: 'account-a',
    sameOwner: true,
    readOwner: async () => reminderOwner,
    cancel: async () => { cancels += 1; pending = false; return true; },
    record: async () => {},
  });

  assert.strictEqual(cancels, 0);
  assert.strictEqual(pending, true);
  assert.strictEqual(reminderOwner, 'account-a', 'sign-out does not clear the reminder owner');
});

test('deleting A and then signing in to B cancels A\'s trial reminder', async () => {
  assert.strictEqual(typeof cancelTrialReminderForAccount, 'function');
  let reminderOwner: string | null = 'account-a';
  let pending = true;
  let cancels = 0;

  // Account deletion clears the Day 7 welcome record, but leaves this reminder owner intact.
  await cancelTrialReminderForAccount({
    userId: 'account-b',
    sameOwner: true,
    readOwner: async () => reminderOwner,
    cancel: async () => { cancels += 1; pending = false; return true; },
    record: async () => {},
  });

  assert.strictEqual(cancels, 1);
  assert.strictEqual(pending, false);
});

test('verified account adoption cancels the previous trial reminder on account changes', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const signInStart = source.indexOf('const commitSignInAdoption = () => {');
  const signInEnd = source.indexOf('const handleStandardSignIn', signInStart);
  const cloudStart = source.indexOf('const commitCloudOwnerChange = useCallback(');
  const cloudEnd = source.indexOf('// Background cloud sync', cloudStart);
  const signOutStart = source.indexOf('const handleSignOut = useCallback(');
  const signOutEnd = source.indexOf('const handleDeleteAccount = useCallback(', signOutStart);
  const deleteStart = signOutEnd;
  const deleteEnd = source.indexOf('// Deep-link handler for password recovery', deleteStart);

  assert.ok(signInStart !== -1 && signInEnd !== -1);
  assert.ok(cloudStart !== -1 && cloudEnd !== -1);
  assert.ok(signOutStart !== -1 && signOutEnd !== -1 && deleteEnd !== -1);
  assert.ok(source.slice(signInStart, signInEnd).includes('cancelTrialReminderAfterAccountChange(userId, sameOwner)'));
  assert.ok(source.slice(cloudStart, cloudEnd).includes('cancelTrialReminderAfterAccountChange(userId, false)'));
  assert.ok(!source.slice(signOutStart, signOutEnd).includes('setTrialReminderOwner(null)'));
  assert.ok(!source.slice(deleteStart, deleteEnd).includes('setTrialReminderOwner(null)'));
});

test('a successful foreground trial-reminder retry refreshes the current account subscription', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('retryPendingTrialReminderCancellation({');
  const end = source.indexOf('\n    };', start);

  assert.ok(start !== -1 && end !== -1);
  const retryFlow = source.slice(start, end);
  assert.ok(retryFlow.includes('.then(() => {'));
  assert.ok(retryFlow.includes('if (authIdentityResolvedRef.current && !isAccountBoundaryInProgress()) {'));
  assert.ok(retryFlow.includes('refreshRevenueCatEntitlement(ownerId, revenueCatAccountGenerationRef.current)'));
});

test('an account-owner storage failure still cancels the reminder and records a retry', async () => {
  let pending = false;
  let cancels = 0;
  const cancelled = await cancelTrialReminderForAccount({
    userId: 'account-b',
    sameOwner: true,
    readOwner: async () => { throw new Error('storage unavailable'); },
    cancel: async () => { cancels += 1; return false; },
    record: async next => { pending = next; },
  }).catch(() => false);

  assert.strictEqual(cancelled, true);
  assert.strictEqual(cancels, 1);
  assert.strictEqual(pending, true, 'a failed cancel must be durably retried');
});

test('account-change cancellation finishes before a new account reminder can be scheduled', async () => {
  let finishCancel!: () => void;
  let reportCancelStarted!: () => void;
  const cancelStarted = new Promise<void>(resolve => { reportCancelStarted = resolve; });
  const cancelGate = new Promise<void>(resolve => { finishCancel = resolve; });
  let pending: string | null = 'account-a';
  let reminderOwner: string | null = 'account-a';

  const cancellation = cancelTrialReminderForAccount({
    userId: 'account-b',
    sameOwner: true,
    readOwner: async () => reminderOwner,
    cancel: async () => {
      reportCancelStarted();
      await cancelGate;
      pending = null;
      return true;
    },
    record: async () => {},
  });
  await cancelStarted;

  const scheduling = syncTrialReminderForSubscription({
    isTrial: true,
    willRenew: true,
    trial,
    ownerId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    readPending: async () => false,
    setOwner: async () => { reminderOwner = 'account-b'; },
    schedule: async () => {
      pending = 'account-b';
      return true;
    },
    cancel: async () => { pending = null; return true; },
    record: async () => {},
  });

  finishCancel();
  await Promise.all([cancellation, scheduling]);
  assert.strictEqual(reminderOwner, 'account-b');
  assert.strictEqual(pending, 'account-b', 'the new account keeps its own reminder after the stale one is cancelled');
});

test('a new account drops the stale reminder even if its own reminder cannot be scheduled', async () => {
  let reminderOwner: string | null = 'account-a';
  let pending: string | null = 'account-a';
  let cancels = 0;

  await syncTrialReminderForSubscription({
    isTrial: true,
    willRenew: true,
    trial,
    ownerId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    readPending: async () => false,
    setOwner: async () => { reminderOwner = 'account-b'; },
    schedule: async () => false,
    cancel: async () => { cancels += 1; pending = null; return true; },
    record: async () => {},
  });

  assert.strictEqual(cancels, 1);
  assert.strictEqual(pending, null, 'a failed new schedule must not leave account A\'s notification pending');
  assert.strictEqual(reminderOwner, 'account-b');
});

test('an account-change cleanup queued after scheduling cannot cancel the new owner\'s reminder', async () => {
  let finishSchedule!: () => void;
  let reportScheduleStarted!: () => void;
  const scheduleStarted = new Promise<void>(resolve => { reportScheduleStarted = resolve; });
  const scheduleGate = new Promise<void>(resolve => { finishSchedule = resolve; });
  let reminderOwner: string | null = 'account-a';
  let pending: string | null = 'account-a';
  let cancels = 0;

  const scheduling = syncTrialReminderForSubscription({
    isTrial: true,
    willRenew: true,
    trial,
    ownerId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    readPending: async () => false,
    setOwner: async () => { reminderOwner = 'account-b'; },
    schedule: async () => {
      reportScheduleStarted();
      await scheduleGate;
      pending = 'account-b';
      return true;
    },
    cancel: async () => { cancels += 1; pending = null; return true; },
    record: async () => {},
  });
  await scheduleStarted;

  const cancellation = cancelTrialReminderForAccount({
    userId: 'account-b',
    sameOwner: false,
    readOwner: async () => reminderOwner,
    cancel: async () => { cancels += 1; pending = null; return true; },
    record: async () => {},
  });

  finishSchedule();
  await Promise.all([scheduling, cancellation]);
  assert.strictEqual(cancels, 1, 'only the stale account reminder is cancelled');
  assert.strictEqual(reminderOwner, 'account-b');
  assert.strictEqual(pending, 'account-b');
});

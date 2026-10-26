import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { formatPaywallDate, getReminderDate, PAYWALL_TRIAL } from '../src/shared/constants/paywall';
import {
  cancelTrialReminderWith,
  scheduleTrialReminderWith,
  trialReminderRequest,
  TRIAL_REMINDER_ID,
} from '../src/shared/lib/trialReminder';

declare const test: (name: string, fn: () => void | Promise<void>) => void;

const trialStart = new Date('2026-06-15T10:00:00.000Z');
const trial = { localizedPrice: '$2.99', endsAt: new Date('2026-06-23T10:00:00.000Z') };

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
    `You'll be charged $2.99 on ${formatPaywallDate(trial.endsAt)}. Cancel anytime in Apple settings.`,
  );
});

test('the trial reminder id sits outside the daily and rep families that reconciliation cancels', () => {
  assert.ok(!TRIAL_REMINDER_ID.startsWith('tempo-daily-'));
  assert.ok(!TRIAL_REMINDER_ID.startsWith('tempo-rep-'));
});

test('scheduling the trial reminder needs notification permission', async () => {
  const granted = fakeNotifications('granted');
  assert.strictEqual(await scheduleTrialReminderWith(granted, trialStart, trial), true);
  assert.deepStrictEqual([...granted.pending.keys()], [TRIAL_REMINDER_ID]);

  const denied = fakeNotifications('denied');
  assert.strictEqual(await scheduleTrialReminderWith(denied, trialStart, trial), false);
  assert.strictEqual(denied.pending.size, 0);
});

test('scheduling again replaces the pending trial reminder instead of adding a second one', async () => {
  const notifications = fakeNotifications('granted');
  await scheduleTrialReminderWith(notifications, trialStart, trial);
  await scheduleTrialReminderWith(notifications, new Date('2026-06-16T10:00:00.000Z'), trial);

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

  assert.strictEqual(await scheduleTrialReminderWith(notifications, trialStart, trial), false);
});

test('cancelling removes only the trial reminder and leaves daily reminders alone', async () => {
  const notifications = fakeNotifications('granted');
  await scheduleTrialReminderWith(notifications, trialStart, trial);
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

  assert.ok(source.includes("if (result.status === 'purchased' && result.trial) void scheduleTrialReminder(new Date(), result.trial);"));
  assert.ok(source.includes('if (isPremiumTrialCancelled(info)) void cancelTrialReminder();'));
});

test('an in-app trial asks for notification permission before the Apple sheet, so its reminder can be scheduled', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/AppRoot.tsx'), 'utf8');
  const start = source.indexOf('const handleUpgrade = useCallback');
  const purchase = source.indexOf('await purchaseRevenueCatPlan(ownerId, plan);', start);

  assert.ok(start !== -1 && purchase !== -1);
  assert.ok(source.slice(start, purchase).includes('if (latestDetails.trialEligible) await requestNotificationPermission();'));
});

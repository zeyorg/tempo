import { formatPaywallDate, getBillingDate, getReminderDate, type TrialTerms } from '../constants/paywall';

// A fixed id: scheduling again replaces the pending reminder. The prefix sits outside
// the daily and rep families, so reconcileReminders never cancels it.
export const TRIAL_REMINDER_ID = 'tempo-trial-reminder';

export function trialReminderRequest(N: any, trialStart: Date, trial: TrialTerms) {
  const endsAt = trial.endsAt && Number.isFinite(trial.endsAt.getTime()) ? trial.endsAt : undefined;
  const reminderDate = endsAt ? new Date(endsAt) : getReminderDate(trialStart);
  if (endsAt) reminderDate.setDate(reminderDate.getDate() - 2);
  return {
    identifier: TRIAL_REMINDER_ID,
    content: {
      title: 'Your free trial ends in 2 days',
      body: `You'll be charged ${trial.localizedPrice} on ${formatPaywallDate(endsAt ?? getBillingDate(trialStart))}. Cancel anytime in Apple settings.`,
    },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: reminderDate },
  };
}

// Schedules only when iOS already allows notifications, so a refused permission never leaves a reminder behind.
export async function scheduleTrialReminderWith(N: any, trialStart: Date, trial: TrialTerms, now = new Date()): Promise<boolean> {
  try {
    const request = trialReminderRequest(N, trialStart, trial);
    const triggerTime = request.trigger.date.getTime();
    if (!Number.isFinite(triggerTime) || !Number.isFinite(now.getTime()) || triggerTime <= now.getTime()) return false;
    const settings = await N.getPermissionsAsync();
    if (settings.status !== 'granted') return false;
    await N.scheduleNotificationAsync(request);
    return true;
  } catch (error) {
    console.warn('[notifications] Failed to schedule the trial reminder', error);
    return false;
  }
}

export async function cancelTrialReminderWith(N: any): Promise<boolean> {
  try {
    const pending: { identifier: string }[] = await N.getAllScheduledNotificationsAsync();
    if (pending.some(request => request.identifier === TRIAL_REMINDER_ID)) {
      await N.cancelScheduledNotificationAsync(TRIAL_REMINDER_ID);
    }
    return true;
  } catch (error) {
    console.warn('[notifications] Failed to cancel the trial reminder', error);
    return false;
  }
}

// A failed cancellation stays recorded on this device; a later successful one clears the record.
export async function cancelTrialReminderRecorded({ cancel, record }: {
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<void> {
  let cancelled = false;
  try {
    cancelled = await cancel();
  } catch {
    // A thrown native failure is the same as a reported cancellation failure and must be retried later.
  }
  await record(!cancelled);
}

export async function cancelTrialReminderForAccount({ userId, sameOwner, readOwner, cancel, record }: {
  userId: string;
  sameOwner: boolean;
  readOwner: () => Promise<string | null>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<boolean> {
  const reminderOwner = await readOwner();
  if (reminderOwner === userId || (reminderOwner === null && sameOwner)) return false;
  await cancelTrialReminderRecorded({ cancel, record });
  return true;
}

export async function syncTrialReminderForSubscription({ isTrial, willRenew, trial, schedule, cancel, record }: {
  isTrial: boolean;
  willRenew?: boolean;
  trial?: TrialTerms;
  schedule: (trial: TrialTerms) => Promise<boolean>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<void> {
  if (!isTrial) return;
  if (willRenew === false) {
    await cancelTrialReminderRecorded({ cancel, record });
  } else if (willRenew === true && trial && await schedule(trial)) {
    await record(false);
  }
}

// Runs at each foreground. It cancels only after a recorded failure, so a live trial reminder is left alone otherwise.
export async function retryPendingTrialReminderCancellation({ readPending, cancel, record }: {
  readPending: () => Promise<boolean>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<void> {
  if (!(await readPending())) return;
  await cancelTrialReminderRecorded({ cancel, record });
}

import { formatPaywallDate, getBillingDate, getReminderDate, type TrialTerms } from '../constants/paywall';

// A fixed id: scheduling again replaces the pending reminder. The prefix sits outside
// the daily and rep families, so reconcileReminders never cancels it.
export const TRIAL_REMINDER_ID = 'tempo-trial-reminder';

let trialReminderOperationQueue: Promise<void> = Promise.resolve();

function enqueueTrialReminderOperation<T>(operation: () => Promise<T>): Promise<T> {
  const next = trialReminderOperationQueue.then(operation, operation);
  trialReminderOperationQueue = next.then(() => undefined, () => undefined);
  return next;
}

export function trialReminderRequest(N: any, trialStart: Date, trial: TrialTerms) {
  const endsAt = trial.endsAt && Number.isFinite(trial.endsAt.getTime()) ? trial.endsAt : undefined;
  const reminderDate = endsAt ? new Date(endsAt) : getReminderDate(trialStart);
  if (endsAt) reminderDate.setDate(reminderDate.getDate() - 2);
  return {
    identifier: TRIAL_REMINDER_ID,
    content: {
      title: 'Your free trial ends in 2 days',
      body: `If you keep your trial, you'll be charged ${trial.localizedPrice} on ${formatPaywallDate(endsAt ?? getBillingDate(trialStart))}. Cancel anytime in Apple settings.`,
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
  } catch {
    console.warn('[notifications] Failed to schedule the trial reminder');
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
  } catch {
    console.warn('[notifications] Failed to cancel the trial reminder');
    return false;
  }
}

// A failed cancellation stays recorded on this device; a later successful one clears the record.
async function cancelTrialReminderRecordedNow({ cancel, record }: {
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<boolean> {
  try {
    await record(true);
  } catch (error) {
    // Best effort cannot survive a crash without a durable marker.
    try { await cancel(); } catch { /* Preserve the storage failure. */ }
    throw error;
  }
  let cancelled = false;
  try {
    cancelled = await cancel();
  } catch {
    // A thrown native failure is the same as a reported cancellation failure and must be retried later.
  }
  if (cancelled) await record(false);
  return cancelled;
}

export function cancelTrialReminderRecorded({ cancel, record }: {
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<void> {
  return enqueueTrialReminderOperation(async () => {
    await cancelTrialReminderRecordedNow({ cancel, record });
  });
}

type ReminderOwnerCancellation = { cancellationNeeded: boolean; safeToSchedule: boolean };

async function cancelIfReminderBelongsToAnotherAccount({ userId, sameOwner, readOwner, cancel, record }: {
  userId: string;
  sameOwner: boolean;
  readOwner: () => Promise<string | null>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<ReminderOwnerCancellation> {
  let reminderOwner: string | null;
  try {
    reminderOwner = await readOwner();
  } catch {
    // If ownership is unreadable, cancel conservatively so another account cannot inherit this device's reminder.
    return {
      cancellationNeeded: true,
      safeToSchedule: await cancelTrialReminderRecordedNow({ cancel, record }),
    };
  }
  if (reminderOwner === userId || (reminderOwner === null && sameOwner)) {
    return { cancellationNeeded: false, safeToSchedule: true };
  }
  return {
    cancellationNeeded: true,
    safeToSchedule: await cancelTrialReminderRecordedNow({ cancel, record }),
  };
}

export function cancelTrialReminderForAccount({ userId, sameOwner, readOwner, cancel, record }: {
  userId: string;
  sameOwner: boolean;
  readOwner: () => Promise<string | null>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<boolean> {
  return enqueueTrialReminderOperation(async () => (
    await cancelIfReminderBelongsToAnotherAccount({ userId, sameOwner, readOwner, cancel, record })
  ).cancellationNeeded);
}

export function syncTrialReminderForSubscription({ isTrial, willRenew, trial, ownerId, sameOwner, readOwner, readPending, setOwner, schedule, cancel, record }: {
  isTrial: boolean;
  willRenew?: boolean;
  trial?: TrialTerms;
  ownerId?: string;
  sameOwner?: boolean;
  readOwner?: () => Promise<string | null>;
  readPending: () => Promise<boolean>;
  setOwner?: () => Promise<void>;
  schedule: (trial: TrialTerms) => Promise<boolean>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<void> {
  return enqueueTrialReminderOperation(async () => {
    if (!isTrial) return;
    if (willRenew === false) {
      await cancelTrialReminderRecordedNow({ cancel, record });
    } else if (willRenew === true && trial) {
      if (await readPending() && !await cancelTrialReminderRecordedNow({ cancel, record })) return;
      if (ownerId && readOwner) {
        const ownerCancellation = await cancelIfReminderBelongsToAnotherAccount({
          userId: ownerId,
          sameOwner: sameOwner === true,
          readOwner,
          cancel,
          record,
        });
        if (!ownerCancellation.safeToSchedule) return;
      }
      await setOwner?.();
      if (await schedule(trial)) await record(false);
    }
  });
}

// Runs at each foreground. It cancels only after a recorded failure, so a live trial reminder is left alone otherwise.
export function retryPendingTrialReminderCancellation({ readPending, cancel, record }: {
  readPending: () => Promise<boolean>;
  cancel: () => Promise<boolean>;
  record: (pending: boolean) => Promise<void>;
}): Promise<boolean> {
  return enqueueTrialReminderOperation(async () => {
    if (!(await readPending())) return false;
    return cancelTrialReminderRecordedNow({ cancel, record });
  });
}

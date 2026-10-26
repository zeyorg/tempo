import { formatPaywallDate, getReminderDate, type TrialTerms } from '../constants/paywall';

// A fixed id: scheduling again replaces the pending reminder. The prefix sits outside
// the daily and rep families, so reconcileReminders never cancels it.
export const TRIAL_REMINDER_ID = 'tempo-trial-reminder';

export function trialReminderRequest(N: any, trialStart: Date, trial: TrialTerms) {
  return {
    identifier: TRIAL_REMINDER_ID,
    content: {
      title: 'Your free trial ends in 2 days',
      body: `You'll be charged ${trial.localizedPrice} on ${formatPaywallDate(trial.endsAt)}. Cancel anytime in Apple settings.`,
    },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: getReminderDate(trialStart) },
  };
}

// Schedules only when iOS already allows notifications, so a refused permission never leaves a reminder behind.
export async function scheduleTrialReminderWith(N: any, trialStart: Date, trial: TrialTerms): Promise<boolean> {
  try {
    const settings = await N.getPermissionsAsync();
    if (settings.status !== 'granted') return false;
    await N.scheduleNotificationAsync(trialReminderRequest(N, trialStart, trial));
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

import { Platform } from 'react-native';
import { ScheduledRep, UserState } from '../types';
import { getScheduledRepModeLabel } from './scheduledRep';

let cached: any = null;
const DAILY_REMINDER_PREFIX = 'tempo-daily-';
const REP_REMINDER_PREFIX = 'tempo-rep-';

async function getNotifs() {
  if (cached !== null) return cached || null;
  try {
    cached = await import('expo-notifications');
    cached.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch (error) {
    console.warn('[notifications] Failed to load expo-notifications', error);
    cached = false;
  }
  return cached || null;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await getNotifs();
  if (!N) return false;
  try {
    const settings = await N.getPermissionsAsync();
    if (settings.status === 'granted') return true;
    const result = await N.requestPermissionsAsync();
    return result.status === 'granted';
  } catch {
    return false;
  }
}

function dailyReminderRequests(N: any, trainedRange: number) {
  return [
    {
      identifier: `${DAILY_REMINDER_PREFIX}morning`,
      content: {
        title: 'Start your first rep',
        body: `Your trained range is ${trainedRange}m. One rep keeps the week moving.`,
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: 9, minute: 0 },
    },
    {
      identifier: `${DAILY_REMINDER_PREFIX}afternoon`,
      content: {
        title: 'No rep yet?',
        body: 'A short rep now is better than a long one tomorrow.',
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: 15, minute: 0 },
    },
    {
      identifier: `${DAILY_REMINDER_PREFIX}evening`,
      content: {
        title: 'Close today before sleep',
        body: "What's tomorrow's first task?",
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
    },
    {
      identifier: `${DAILY_REMINDER_PREFIX}weekly`,
      content: {
        title: 'Weekly recap',
        body: 'See your strongest skill of the week.',
      },
      trigger: { type: N.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 19, minute: 0 },
    },
  ];
}

async function cancelReminderFamilies(N: any, prefixes: string[]): Promise<void> {
  const scheduled = await N.getAllScheduledNotificationsAsync();
  for (const request of scheduled) {
    if (prefixes.some(prefix => request.identifier.startsWith(prefix))) {
      await N.cancelScheduledNotificationAsync(request.identifier);
    }
  }
}

export async function scheduleDailyReminders(trainedRange: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await cancelReminderFamilies(N, [DAILY_REMINDER_PREFIX]);
    for (const request of dailyReminderRequests(N, trainedRange)) {
      await N.scheduleNotificationAsync(request);
    }
  } catch (error) {
    console.warn('[notifications] Failed to schedule daily reminders', error);
  }
}

export function getScheduledRepNotificationContent(rep: ScheduledRep): { title: string; body: string } {
  const mode = getScheduledRepModeLabel(rep);
  const base = `${rep.durationMinutes}-min ${mode} rep`;
  const name = rep.label?.trim() || rep.category;
  return {
    title: name ? `${name}: ${base}` : base,
    body: `Your ${base} starts now. Return before the escape route wins.`,
  };
}

export async function scheduleRepReminders(reps: ScheduledRep[], trainedRange?: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await cancelReminderFamilies(N, trainedRange
      ? [DAILY_REMINDER_PREFIX, REP_REMINDER_PREFIX]
      : [REP_REMINDER_PREFIX]);
    if (trainedRange) {
      for (const request of dailyReminderRequests(N, trainedRange)) {
        await N.scheduleNotificationAsync(request);
      }
    }
    for (const rep of reps) {
      if (!rep.enabled) continue;
      for (const day of rep.daysOfWeek) {
        await N.scheduleNotificationAsync({
          identifier: `${REP_REMINDER_PREFIX}${rep.id}-${day}`,
          content: getScheduledRepNotificationContent(rep),
          trigger: {
            type: N.SchedulableTriggerInputTypes.WEEKLY,
            weekday: day + 1,
            hour: rep.hour,
            minute: rep.minute,
          },
        });
      }
    }
  } catch (error) {
    console.warn('[notifications] Failed to schedule rep reminders', error);
  }
}

// Neutral, non-judgmental idle nudge fired after a rep has run well past its
// target unattended. Informational only — never implies the user escaped.
export async function scheduleIdleWrapUpNudge(delaySeconds: number): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const N = await getNotifs();
  if (!N) return null;
  try {
    return await N.scheduleNotificationAsync({
      content: {
        title: 'Your rep is still running',
        body: 'Open Tempo when you want to wrap it up.',
      },
      trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaySeconds, repeats: false },
    });
  } catch (error) {
    console.warn('[notifications] Failed to schedule idle wrap-up nudge', error);
    return null;
  }
}

export async function cancelIdleWrapUpNudge(notificationId: string | null): Promise<void> {
  if (!notificationId) return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    console.warn('[notifications] Failed to cancel idle wrap-up nudge', error);
  }
}

export async function cancelAllReminders(): Promise<void> {
  const N = await getNotifs();
  if (!N) return;
  try {
    await cancelReminderFamilies(N, [DAILY_REMINDER_PREFIX, REP_REMINDER_PREFIX]);
  } catch (error) {
    console.warn('[notifications] Failed to cancel reminders', error);
  }
}

export async function checkNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = await getNotifs();
  if (!N) return false;
  try {
    const settings = await N.getPermissionsAsync();
    return settings.status === 'granted';
  } catch {
    return false;
  }
}

export function shouldPromptForNotifications(userState: UserState): boolean {
  if (userState.preferences?.notificationsAsked) return false;
  const focusReps = userState.sessions.filter(s => !s.isEmergencyUrge && s.mode !== 'Recovery' && s.durationSeconds >= 60).length;
  return focusReps >= 1;
}

import { Platform } from 'react-native';
import { ScheduledRep, UserState } from '../types';
import { getScheduledRepModeLabel } from './scheduledRep';

let cached: any = null;

async function getNotifs() {
  if (cached !== null) return cached || null;
  try {
    cached = await (Function('return import("expo-notifications")') as () => Promise<any>)();
    cached.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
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

function dailyReminderRequests(trainedRange: number) {
  return [
    {
      content: {
        title: 'Start your first rep',
        body: `Your trained range is ${trainedRange}m. One rep keeps the week moving.`,
      },
      trigger: { hour: 9, minute: 0, repeats: true },
    },
    {
      content: {
        title: 'No rep yet?',
        body: 'A short rep now is better than a long one tomorrow.',
      },
      trigger: { hour: 15, minute: 0, repeats: true },
    },
    {
      content: {
        title: 'Close today before sleep',
        body: "What's tomorrow's first task?",
      },
      trigger: { hour: 21, minute: 0, repeats: true },
    },
    {
      content: {
        title: 'Weekly recap',
        body: 'See your strongest skill of the week.',
      },
      trigger: { weekday: 1, hour: 19, minute: 0, repeats: true },
    },
  ];
}

export async function scheduleDailyReminders(trainedRange: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await N.cancelAllScheduledNotificationsAsync();
    for (const request of dailyReminderRequests(trainedRange)) {
      await N.scheduleNotificationAsync(request);
    }
  } catch {
    // ignored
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
    await N.cancelAllScheduledNotificationsAsync();
    if (trainedRange) {
      for (const request of dailyReminderRequests(trainedRange)) {
        await N.scheduleNotificationAsync(request);
      }
    }
    for (const rep of reps) {
      if (!rep.enabled) continue;
      for (const day of rep.daysOfWeek) {
        await N.scheduleNotificationAsync({
          content: getScheduledRepNotificationContent(rep),
          trigger: { weekday: day + 1, hour: rep.hour, minute: rep.minute, repeats: true },
        });
      }
    }
  } catch {
    // ignored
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
  } catch {
    return null;
  }
}

export async function cancelIdleWrapUpNudge(notificationId: string | null): Promise<void> {
  if (!notificationId) return;
  const N = await getNotifs();
  if (!N) return;
  try { await N.cancelScheduledNotificationAsync(notificationId); } catch { /* noop */ }
}

export async function cancelAllReminders(): Promise<void> {
  const N = await getNotifs();
  if (!N) return;
  try { await N.cancelAllScheduledNotificationsAsync(); } catch { /* noop */ }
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

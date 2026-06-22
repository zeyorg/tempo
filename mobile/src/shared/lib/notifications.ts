import { Platform } from 'react-native';
import { ScheduledRep, UserState } from '../types';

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

function nextOccurrence(hour: number, minute = 0): Date {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  if (date.getTime() < Date.now()) date.setDate(date.getDate() + 1);
  return date;
}

export async function scheduleDailyReminders(trainedRange: number): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await N.cancelAllScheduledNotificationsAsync();

    // Morning nudge 9am
    await N.scheduleNotificationAsync({
      content: {
        title: 'Start your first rep',
        body: `Your trained range is ${trainedRange}m. One rep keeps the streak.`,
      },
      trigger: { hour: 9, minute: 0, repeats: true },
    });

    // Afternoon check 3pm
    await N.scheduleNotificationAsync({
      content: {
        title: 'No rep yet?',
        body: 'A short rep now is better than a long one tomorrow.',
      },
      trigger: { hour: 15, minute: 0, repeats: true },
    });

    // Pre-bed 9pm
    await N.scheduleNotificationAsync({
      content: {
        title: 'Close today before sleep',
        body: "What's tomorrow's first task?",
      },
      trigger: { hour: 21, minute: 0, repeats: true },
    });

    // Weekly Sunday 7pm recap (placeholder body — UI fills in)
    await N.scheduleNotificationAsync({
      content: {
        title: 'Weekly recap',
        body: 'See your strongest skill of the week.',
      },
      trigger: { weekday: 1, hour: 19, minute: 0, repeats: true }, // Sunday in expo-notifications
    });
  } catch {
    // ignored
  }
}

export async function scheduleRepReminders(reps: ScheduledRep[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await N.cancelAllScheduledNotificationsAsync();
    for (const rep of reps) {
      if (!rep.enabled) continue;
      for (const day of rep.daysOfWeek) {
        // expo-notifications weekday is 1=Sun..7=Sat
        await N.scheduleNotificationAsync({
          content: {
            title: rep.label ? `Time: ${rep.label}` : 'Time to train focus',
            body: `${rep.durationMinutes}m rep — start now while it's small.`,
          },
          trigger: { weekday: day + 1, hour: rep.hour, minute: rep.minute, repeats: true },
        });
      }
    }
  } catch {
    // ignored
  }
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

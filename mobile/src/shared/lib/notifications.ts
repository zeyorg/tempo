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

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// Settings promises that Training Days are "the days Tempo nudges you", so the
// daily family is built per selected weekday instead of as a blanket DAILY
// trigger that fired on rest days too.
//
// DEFAULT: unset or empty trainingDays means every day — matching how
// SettingsScreen and progression.ts already read the same preference.
function normalizeTrainingDays(trainingDays?: number[]): number[] {
  const valid = (trainingDays ?? []).filter(day => Number.isInteger(day) && day >= 0 && day <= 6);
  return valid.length > 0 ? [...new Set(valid)].sort((a, b) => a - b) : ALL_WEEKDAYS;
}

// Converts onboarding's Rhythm-step frequency count into concrete weekdays,
// evenly spread across the week (0=Sunday..6=Saturday), so a lighter chosen
// cadence (e.g. "3x a week") doesn't fall back to reminders on all 7 days.
export function spreadTrainingDays(frequency: number): number[] {
  const count = Math.max(1, Math.min(7, Math.round(frequency)));
  if (count >= 7) return ALL_WEEKDAYS;
  const days = new Set<number>();
  for (let i = 0; i < count; i++) {
    days.add(Math.floor((i + 0.5) * 7 / count) % 7);
  }
  return [...days].sort((a, b) => a - b);
}

const DAILY_NUDGES = [
  {
    slot: 'morning',
    hour: 9,
    title: 'Start your first rep',
    body: (trainedRange: number) => `Your trained range is ${trainedRange}m. One rep keeps the week moving.`,
  },
  {
    slot: 'afternoon',
    hour: 15,
    title: 'No rep yet?',
    body: () => 'A short rep now is better than a long one tomorrow.',
  },
  {
    slot: 'evening',
    hour: 21,
    title: 'Close today before sleep',
    body: () => "What's tomorrow's first task?",
  },
];

// trainingTime is the "HH:MM" 24h string from onboarding's TrainingTimeSlider
// (see OnboardingScreen.tsx). Only the morning nudge honors it -- afternoon/
// evening are fixed check-in slots, not tied to when the user starts.
function parseTrainingTime(trainingTime?: string): { hour: number; minute: number } | null {
  if (!trainingTime) return null;
  const [hour, minute] = trainingTime.split(':').map(Number);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

function dailyReminderRequests(N: any, trainedRange: number, trainingDays?: number[], trainingTime?: string) {
  const days = normalizeTrainingDays(trainingDays);
  const morningTime = parseTrainingTime(trainingTime);
  const requests = days.flatMap(day =>
    DAILY_NUDGES.map(nudge => ({
      identifier: `${DAILY_REMINDER_PREFIX}${nudge.slot}-${day}`,
      content: { title: nudge.title, body: nudge.body(trainedRange) },
      trigger: {
        type: N.SchedulableTriggerInputTypes.WEEKLY,
        // expo weekdays are 1=Sunday..7=Saturday; trainingDays is 0=Sunday..6.
        weekday: day + 1,
        hour: nudge.slot === 'morning' && morningTime ? morningTime.hour : nudge.hour,
        minute: nudge.slot === 'morning' && morningTime ? morningTime.minute : 0,
      },
    })),
  );
  // The weekly recap summarizes the week rather than nudging a training day, so
  // it stays on its fixed Monday slot regardless of which days are selected.
  requests.push({
    identifier: `${DAILY_REMINDER_PREFIX}weekly`,
    // Truthful, generic copy (F-111) -- no per-week stat is actually computed
    // here, so the body must not promise a personalized summary it can't keep.
    content: { title: 'Weekly check-in', body: 'Open Tempo to see how this week went.' },
    // expo weekdays are 1=Sunday..7=Saturday; Monday is 2, not 1 (F-005) --
    // weekday:1 fired this a full day earlier than the fixed Monday slot above.
    trigger: { type: N.SchedulableTriggerInputTypes.WEEKLY, weekday: 2, hour: 19, minute: 0 },
  });
  return requests;
}

async function cancelReminderFamilies(N: any, prefixes: string[]): Promise<void> {
  const scheduled = await N.getAllScheduledNotificationsAsync();
  for (const request of scheduled) {
    if (prefixes.some(prefix => request.identifier.startsWith(prefix))) {
      await N.cancelScheduledNotificationAsync(request.identifier);
    }
  }
}

export async function scheduleDailyReminders(
  trainedRange: number,
  trainingDays?: number[],
  trainingTime?: string,
): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await cancelReminderFamilies(N, [DAILY_REMINDER_PREFIX]);
    for (const request of dailyReminderRequests(N, trainedRange, trainingDays, trainingTime)) {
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

export async function scheduleRepReminders(
  reps: ScheduledRep[],
  trainedRange?: number,
  trainingDays?: number[],
  trainingTime?: string,
): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await getNotifs();
  if (!N) return;
  try {
    await cancelReminderFamilies(N, trainedRange
      ? [DAILY_REMINDER_PREFIX, REP_REMINDER_PREFIX]
      : [REP_REMINDER_PREFIX]);
    if (trainedRange) {
      for (const request of dailyReminderRequests(N, trainedRange, trainingDays, trainingTime)) {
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

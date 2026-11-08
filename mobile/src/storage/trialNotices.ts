import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Device-local, like the daily/rep marker in reminderReconciliation.ts: each device
// schedules its own trial reminder, so each device records its own failed cancellation.
const PENDING_CANCEL_KEY = 'tempo_pending_trial_reminder_cancellation';

async function readValue(key: string): Promise<string | null> {
  return Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) ?? null : AsyncStorage.getItem(key);
}

async function writeValue(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
    return;
  }
  if (value === null) await AsyncStorage.removeItem(key);
  else await AsyncStorage.setItem(key, value);
}

export async function getPendingTrialReminderCancellation(): Promise<boolean> {
  return (await readValue(PENDING_CANCEL_KEY)) === 'true';
}

export async function setPendingTrialReminderCancellation(pending: boolean): Promise<void> {
  await writeValue(PENDING_CANCEL_KEY, pending ? 'true' : null);
}

// Which account's trial this device started; the Day 7 welcome checks it before showing.
const WELCOME_OWNER_KEY = 'tempo_trial_welcome_owner';

export async function getTrialWelcomeOwner(): Promise<string | null> {
  return readValue(WELCOME_OWNER_KEY);
}

export async function setTrialWelcomeOwner(ownerId: string | null): Promise<void> {
  await writeValue(WELCOME_OWNER_KEY, ownerId);
}

/**
 * Confirmed account deletion clears the Day 7 welcome record only when it
 * belongs to the deleted account. A later owner's record is left alone; an
 * unreadable or missing value is preserved rather than guessed.
 */
export async function clearTrialWelcomeOwnerFor(ownerId: string): Promise<void> {
  const current = await readValue(WELCOME_OWNER_KEY);
  if (current === null || current !== ownerId) return;
  await writeValue(WELCOME_OWNER_KEY, null);
  if (await readValue(WELCOME_OWNER_KEY) !== null) throw new Error('trial welcome owner removal verification failed');
}

// Which account owns the reminder; unlike the Day 7 welcome, this survives sign-out and account deletion.
const REMINDER_OWNER_KEY = 'tempo_trial_reminder_owner';

export async function getTrialReminderOwner(): Promise<string | null> {
  return readValue(REMINDER_OWNER_KEY);
}

export async function setTrialReminderOwner(ownerId: string): Promise<void> {
  await writeValue(REMINDER_OWNER_KEY, ownerId);
}

// The end date of the last cancelled trial announced on this device, so its notice shows once.
const CANCEL_NOTICE_KEY = 'tempo_trial_cancel_notice';

export async function getTrialCancelNotice(): Promise<string | null> {
  return readValue(CANCEL_NOTICE_KEY);
}

export async function setTrialCancelNotice(key: string): Promise<void> {
  await writeValue(CANCEL_NOTICE_KEY, key);
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Deliberately NOT part of UserState/UserPreferences (F-011/F-145): this marks
// whether THIS device's OS notification cancellation attempt is known to have
// failed. Notification scheduling is per-device -- the OS scheduler on device
// A has nothing to do with device B's. If this lived in synced preferences,
// device B clearing its own (unrelated) pending marker via an ordinary
// preference edit could sync down and erase device A's real retry signal,
// even though device A's stale OS reminders are still live.
const STORAGE_KEY = 'tempo_pending_reminder_cancellation';

export async function getPendingReminderCancellation(): Promise<boolean> {
  const saved = Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
    : await AsyncStorage.getItem(STORAGE_KEY);
  return saved === 'true';
}

export async function setPendingReminderCancellation(pending: boolean): Promise<void> {
  if (!pending) {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    return;
  }
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(STORAGE_KEY, 'true');
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY, 'true');
}

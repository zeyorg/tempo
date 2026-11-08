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
let markerWrites: Promise<void> = Promise.resolve();
// If the durable marker itself cannot be written, retry intent must still
// survive in this process: otherwise a failed cancellation would be reported
// as cleaned up and never retried until a restart. It is intentionally
// process-local -- a restart cannot recover a marker the device refused to
// store, and pretending otherwise would be a false durability claim.
let pendingInMemory = false;

export async function getPendingReminderCancellation(): Promise<boolean> {
  await markerWrites;
  const saved = Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
    : await AsyncStorage.getItem(STORAGE_KEY);
  return saved === 'true';
}

/** True when this process still needs a cancellation retry but the durable
 * marker could not be stored. Durable reads stay device-scoped on purpose. */
export function hasPendingReminderCancellationInMemory(): boolean {
  return pendingInMemory;
}

export function setPendingReminderCancellation(pending: boolean): Promise<void> {
  const write = markerWrites.then(async () => {
    if (!pending) {
      if (Platform.OS === 'web') {
        globalThis.localStorage?.removeItem(STORAGE_KEY);
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
    } else if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(STORAGE_KEY, 'true');
    } else {
      await AsyncStorage.setItem(STORAGE_KEY, 'true');
    }
    pendingInMemory = pending;
  }).catch(error => {
    // A failed clear leaves the durable marker in place; a failed write keeps
    // the in-process retry signal so the next foreground still retries.
    pendingInMemory = true;
    throw error;
  });
  markerWrites = write.catch(() => {});
  return write;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { recordPendingNudgeCancel, sweepPendingNudgeCancels } from '../shared/lib/pendingNativeCancels';

// Device-local, deliberately owner-free (like reminderReconciliation.ts). The OS
// scheduler belongs to this install, not to a signed-in account: a nudge left
// behind by account A must still be removable after a sign-out, and device B
// must never be able to erase device A's only recovery record by syncing a
// preference. Ownership is fenced by the unique per-rep notification ID, not
// by an account field.
type Backend = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
  getAllKeys: () => Promise<readonly string[]>;
};

const webBackend: Backend = {
  getItem: async key => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key, value) => { globalThis.localStorage?.setItem(key, value); },
  removeItem: async key => { globalThis.localStorage?.removeItem(key); },
  getAllKeys: async () => {
    const storage = globalThis.localStorage;
    if (!storage) return [];
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key) keys.push(key);
    }
    return keys;
  },
};

function getBackend(): Backend {
  return Platform.OS === 'web' ? webBackend : AsyncStorage;
}

/**
 * Persists a nudge's cancellation intent BEFORE the native request exists.
 * Once this resolves, a kill, a rep-ending writer, or an account boundary can
 * always find the identifier again, even if the schedule promise never resolves
 * in this process.
 */
export function recordPendingIdleNudgeCancel(notificationId: string, dueAtMs: number): Promise<void> {
  return recordPendingNudgeCancel(getBackend(), notificationId, dueAtMs);
}

/**
 * Retries every unexpired cancellation record. Records are retained until the
 * 24-hour idle-only expiry (NUDGE_CANCEL_EXPIRY_MS) even after a cancellation
 * reports success, because a delayed request that already left the scheduler
 * may still be delivered.
 */
export function sweepPendingIdleNudgeCancels(
  nowMs: number,
  cancel: (notificationId: string) => Promise<boolean>,
): Promise<void> {
  return sweepPendingNudgeCancels(getBackend(), cancel, nowMs);
}

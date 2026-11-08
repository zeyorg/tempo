import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UserState } from '../shared/types';
import { createLegacyBackupStore, LEGACY_BACKUP_KEY, listLegacyCopies as listCopies, keepLegacyCopy as keepCopy, deleteLegacyCopy as deleteCopy, hasPendingLegacyCopy as hasPendingCopy } from './legacyBackupStore';
import type { LegacyBackup } from './legacyBackupStore';
import {
  CacheOwner,
  createUserStateStore,
  diagnoseUserState,
  LoadedUserState,
  UserStateStorageBackend,
} from './userStateStore';

export type { CacheOwner, LoadedUserState } from './userStateStore';
export { UnreadableUserStateError, UnconfirmedAccountDeletionError, UserStateCacheConflictError } from './userStateStore';

function webStorage() {
  const storage = globalThis.localStorage;
  if (!storage) throw new Error('Local storage is unavailable');
  return storage;
}

const backend: UserStateStorageBackend = {
  async getItem(key) {
    return Platform.OS === 'web' ? webStorage().getItem(key) : AsyncStorage.getItem(key);
  },
  async setItem(key, value) {
    if (Platform.OS === 'web') webStorage().setItem(key, value);
    else await AsyncStorage.setItem(key, value);
  },
  async removeItem(key) {
    if (Platform.OS === 'web') webStorage().removeItem(key);
    else await AsyncStorage.removeItem(key);
  },
  async getAllKeys() {
    return Platform.OS === 'web' ? Object.keys(webStorage()) : AsyncStorage.getAllKeys();
  },
};

type LegacyBackupListener = () => void;
const legacyBackupListeners = new Set<LegacyBackupListener>();

const store = createUserStateStore(backend, {
  onLegacyBackupCreated: () => {
    legacyBackupListeners.forEach(listener => listener());
  },
});
const legacyBackups = createLegacyBackupStore(backend);

// shortcut: only these exports share a single-runtime queue; active rep and multi-call resets need a shared transaction.
let storageTail: Promise<void> = Promise.resolve();
function serializeStorage<T>(operation: () => Promise<T>): Promise<T> {
  const result = storageTail.then(operation);
  storageTail = result.then(() => undefined, () => undefined);
  return result;
}

/** Fires after an old unowned cache was copied aside (F-058). Returns an unsubscribe function. */
export function subscribeLegacyBackupCreated(listener: LegacyBackupListener): () => void {
  legacyBackupListeners.add(listener);
  return () => {
    legacyBackupListeners.delete(listener);
  };
}

export async function loadUserState(): Promise<LoadedUserState | null> {
  try {
    return await serializeStorage(() => store.load());
  } catch (error) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      void diagnoseUserState(backend).then(
        result => console.log('[Tempo storage diagnostic]', JSON.stringify(result)),
        () => console.log('[Tempo storage diagnostic] read-failed'),
      );
    }
    throw error;
  }
}

export async function saveUserState(state: UserState, ownerId: CacheOwner = null): Promise<void> {
  return serializeStorage(() => store.save(state, ownerId));
}

export async function archiveUserStateSnapshot(state: UserState, ownerId: CacheOwner): Promise<void> {
  return serializeStorage(() => store.archiveSnapshot(state, ownerId));
}

/** Read-only review of archived copies owned by `ownerId`. Throws when account authority changes mid-read. */
export async function listOwnedUserStateArchives(ownerId: string, isCurrent: () => boolean) {
  return serializeStorage(() => store.listOwnedArchives(ownerId, isCurrent));
}

export async function prepareLocalAccountReset(
  freshState: UserState,
  options: { deletesAccount?: boolean; deletedOwnerId?: string } = {},
): Promise<void> {
  return serializeStorage(() => store.prepareAccountReset(freshState, options));
}

export async function cancelLocalAccountReset(): Promise<void> {
  return serializeStorage(() => store.cancelAccountReset());
}

export async function completeLocalAccountReset(freshState: UserState): Promise<void> {
  return serializeStorage(() => store.completeAccountReset(freshState));
}

/** Complete local cleanup while preserving legacy copies whose ownership is unknown. */
export async function completeLocalAccountDeletion(freshState: UserState): Promise<void> {
  return serializeStorage(() => store.completeAccountDeletion(freshState));
}

export async function clearLocalUserStateForRecovery(clearRep?: () => Promise<void>): Promise<void> {
  return serializeStorage(() => store.clearForRecovery(clearRep));
}

export async function loadLegacyBackup(): Promise<LegacyBackup | null> {
  return serializeStorage(() => legacyBackups.load());
}

export async function keepLegacyBackup(expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
  return serializeStorage(async () => {
    await store.refusePendingDeletion();
    await legacyBackups.markKept(expected, isCurrent);
  });
}

export async function listLegacyCopies() {
  return serializeStorage(() => listCopies(backend, LEGACY_BACKUP_KEY));
}

export async function hasPendingLegacyCopy(): Promise<boolean> {
  return serializeStorage(() => hasPendingCopy(backend));
}

export async function keepLegacyCopy(key: string, expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
  return serializeStorage(async () => {
    await store.refusePendingDeletion();
    await keepCopy(backend, key, expected, isCurrent);
  });
}

export async function deleteLegacyCopy(key: string, expected?: LegacyBackup, isCurrent?: () => boolean): Promise<void> {
  return serializeStorage(async () => {
    await store.refusePendingDeletion();
    await deleteCopy(backend, key, expected, isCurrent);
  });
}

export async function deleteLegacyBackup(expected?: readonly { key: string; raw: string | null }[], isCurrent?: () => boolean): Promise<void> {
  return serializeStorage(async () => {
    await store.refusePendingDeletion();
    await legacyBackups.clear(expected, isCurrent);
  });
}

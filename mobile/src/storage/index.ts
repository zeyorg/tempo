import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UserState } from '../shared/types';
import { createLegacyBackupStore } from './legacyBackupStore';
import type { LegacyBackup } from './legacyBackupStore';
import {
  CacheOwner,
  createUserStateStore,
  diagnoseUserState,
  LoadedUserState,
  UserStateStorageBackend,
} from './userStateStore';

export type { CacheOwner, LoadedUserState } from './userStateStore';
export { UnreadableUserStateError } from './userStateStore';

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
};

type LegacyBackupListener = () => void;
const legacyBackupListeners = new Set<LegacyBackupListener>();

const store = createUserStateStore(backend, {
  onLegacyBackupCreated: () => {
    legacyBackupListeners.forEach(listener => listener());
  },
});
const legacyBackups = createLegacyBackupStore(backend);

/** Fires after an old unowned cache was copied aside (F-058). Returns an unsubscribe function. */
export function subscribeLegacyBackupCreated(listener: LegacyBackupListener): () => void {
  legacyBackupListeners.add(listener);
  return () => {
    legacyBackupListeners.delete(listener);
  };
}

export async function loadUserState(): Promise<LoadedUserState | null> {
  try {
    return await store.load();
  } catch (error) {
    if (__DEV__) {
      void diagnoseUserState(backend).then(
        result => console.log('[Tempo storage diagnostic]', JSON.stringify(result)),
        () => console.log('[Tempo storage diagnostic] read-failed'),
      );
    }
    throw error;
  }
}

export async function saveUserState(state: UserState, ownerId: CacheOwner = null): Promise<void> {
  return store.save(state, ownerId);
}

export async function prepareLocalAccountReset(
  freshState: UserState,
  options: { deletesAccount?: boolean } = {},
): Promise<void> {
  return store.prepareAccountReset(freshState, options);
}

export async function cancelLocalAccountReset(): Promise<void> {
  return store.cancelAccountReset();
}

export async function completeLocalAccountReset(freshState: UserState): Promise<void> {
  return store.completeAccountReset(freshState);
}

/** Account deletion: also removes the old-cache copy, so nothing from the deleted account stays on the phone (F-058). */
export async function completeLocalAccountDeletion(freshState: UserState): Promise<void> {
  return store.completeAccountDeletion(freshState);
}

export async function clearLocalUserStateForRecovery(): Promise<void> {
  return store.clearForRecovery();
}

export async function loadLegacyBackup(): Promise<LegacyBackup | null> {
  return legacyBackups.load();
}

export async function keepLegacyBackup(): Promise<void> {
  return legacyBackups.markKept();
}

export async function deleteLegacyBackup(): Promise<void> {
  return legacyBackups.clear();
}

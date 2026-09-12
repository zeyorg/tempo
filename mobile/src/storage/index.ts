import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UserState } from '../shared/types';
import {
  CacheOwner,
  createUserStateStore,
  LoadedUserState,
  UserStateStorageBackend,
} from './userStateStore';

export type { CacheOwner, LoadedUserState } from './userStateStore';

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

const store = createUserStateStore(backend);

export async function loadUserState(): Promise<LoadedUserState | null> {
  return store.load();
}

export async function saveUserState(state: UserState, ownerId: CacheOwner = null): Promise<void> {
  return store.save(state, ownerId);
}

export async function prepareLocalAccountReset(freshState: UserState): Promise<void> {
  return store.prepareAccountReset(freshState);
}

export async function cancelLocalAccountReset(): Promise<void> {
  return store.cancelAccountReset();
}

export async function completeLocalAccountReset(freshState: UserState): Promise<void> {
  return store.completeAccountReset(freshState);
}

export async function clearLocalUserStateForRecovery(): Promise<void> {
  return store.clearForRecovery();
}

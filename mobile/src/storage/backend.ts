import type AsyncStorageType from '@react-native-async-storage/async-storage';
import type { Platform as PlatformType } from 'react-native';
import type { UserStateStorageBackend } from './userStateStore';

function webStorage() {
  const storage = globalThis.localStorage;
  if (!storage) throw new Error('Local storage unavailable');
  return storage;
}

/**
 * The one web/AsyncStorage backend. Callers pass their own imports so each
 * module keeps its own (test-replaceable) AsyncStorage and Platform bindings.
 */
export function createStorageBackend(
  asyncStorage: typeof AsyncStorageType,
  platform: Pick<typeof PlatformType, 'OS'>,
): UserStateStorageBackend {
  return {
    async getItem(key) {
      return platform.OS === 'web' ? webStorage().getItem(key) : asyncStorage.getItem(key);
    },
    async setItem(key, value) {
      if (platform.OS === 'web') webStorage().setItem(key, value);
      else await asyncStorage.setItem(key, value);
    },
    async removeItem(key) {
      if (platform.OS === 'web') webStorage().removeItem(key);
      else await asyncStorage.removeItem(key);
    },
    async getAllKeys() {
      return platform.OS === 'web' ? Object.keys(webStorage()) : asyncStorage.getAllKeys();
    },
  };
}

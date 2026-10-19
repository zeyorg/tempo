import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const DEVICE_ID_KEY = 'tempo_live_activity_device_id';
const DEVICE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let deviceIdPromise: Promise<string> | null = null;

/** Stable, random install capability used to scope Live Activity cleanup to this device. */
export function getDeviceId(): Promise<string> {
  if (!deviceIdPromise) {
    deviceIdPromise = (async () => {
      if (Platform.OS === 'web') {
        const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
        if (stored && DEVICE_ID_PATTERN.test(stored)) return stored;
        const deviceId = Crypto.randomUUID();
        await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
        return deviceId;
      }

      const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
      if (stored && DEVICE_ID_PATTERN.test(stored)) return stored;

      // Migrate the id saved by earlier app versions before issuing a new one,
      // so existing Live Activity rows remain addressable across an upgrade.
      const legacyStored = await AsyncStorage.getItem(DEVICE_ID_KEY);
      if (legacyStored && DEVICE_ID_PATTERN.test(legacyStored)) {
        await SecureStore.setItemAsync(DEVICE_ID_KEY, legacyStored);
        await AsyncStorage.removeItem(DEVICE_ID_KEY);
        return legacyStored;
      }

      const deviceId = Crypto.randomUUID();
      await SecureStore.setItemAsync(DEVICE_ID_KEY, deviceId);
      await AsyncStorage.removeItem(DEVICE_ID_KEY).catch(() => undefined);
      return deviceId;
    })().catch(error => {
      deviceIdPromise = null;
      throw error;
    });
  }
  return deviceIdPromise;
}

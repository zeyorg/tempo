import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const DEVICE_ID_KEY = 'tempo.deviceId';

// Web fallback only -- SecureStore is native-only, and web has no Live
// Activity/push surface anyway. Regenerating per session there is fine.
let memoryDeviceId: string | null = null;

/** Stable per-install id, independent of any account. Lets account-free
 *  users register a Live Activity push token (see
 *  supabase/pushTokens.ts::registerLiveActivityPushToken) without ever
 *  creating a Supabase user -- unlike id.ts's createId(), this one must stay
 *  unique across devices since it's used as a server-side key, so it uses a
 *  real UUID rather than the time+random scheme meant for local-only ids. */
export async function getOrCreateDeviceId(): Promise<string> {
  if (Platform.OS === 'web') {
    if (!memoryDeviceId) memoryDeviceId = Crypto.randomUUID();
    return memoryDeviceId;
  }
  const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = Crypto.randomUUID();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, created);
  return created;
}

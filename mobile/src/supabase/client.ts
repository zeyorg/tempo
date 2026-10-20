import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Database } from './types.gen';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const isDevRuntime = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

/** True only when both env vars are present. Sync is a no-op otherwise so the
 *  app still runs (and tests/CI without secrets don't crash on import). */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

if (!isSupabaseConfigured && !isDevRuntime) {
  // Non-fatal: a missing env var must never crash the app before React even
  // mounts (no ErrorBoundary can catch a throw at module-import time). Sync
  // simply stays a no-op, same as the isSupabaseConfigured checks elsewhere.
  console.error('[supabase/client] Missing required Supabase environment variables -- sync disabled.');
}

const memoryStorage = new Map<string, string>();
const webAuthStorage = {
  getItem: async (key: string) => memoryStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => { memoryStorage.set(key, value); },
  removeItem: async (key: string) => { memoryStorage.delete(key); },
};

const nativeAuthStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

export const authStorage = Platform.OS === 'web' ? webAuthStorage : nativeAuthStorage;
// supabase-js's default key, pinned so sessions saved by earlier builds still load.
export const authStorageKey = `sb-${new URL(supabaseUrl ?? 'http://localhost').hostname.split('.')[0]}-auth-token`;

export const supabase = createClient<Database>(
  supabaseUrl ?? 'http://localhost',
  supabaseKey ?? 'public-anon-key',
  {
    auth: {
      storage: authStorage,
      storageKey: authStorageKey,
      autoRefreshToken: true,
      persistSession: Platform.OS !== 'web',
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  }
);

// Pause/resume token auto-refresh with app foreground state (native only).
// ponytail: web has no AppState focus semantics worth wiring; skip it.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

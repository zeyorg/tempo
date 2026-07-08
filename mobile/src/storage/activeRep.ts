import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { PersistedActiveRep } from '../shared/lib/activeRepPersistence';

// Separate key from tempo_user_state (storage/index.ts) -- this is transient,
// overwritten on nearly every tick of a running rep, and deliberately never
// merges with the completed-sessions blob (TEM-251).
const STORAGE_KEY = 'tempo_active_rep';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPersistedActiveRep(value: unknown): value is PersistedActiveRep {
  return (
    isRecord(value) &&
    value.version === 1 &&
    (value.screen === 'timer' || value.screen === 'rate') &&
    isRecord(value.sessionConfig) &&
    typeof value.savedAt === 'number'
  );
}

export async function loadActiveRep(): Promise<PersistedActiveRep | null> {
  const saved = Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
    : await AsyncStorage.getItem(STORAGE_KEY);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    return isPersistedActiveRep(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveActiveRep(data: PersistedActiveRep | null): Promise<void> {
  if (data === null) {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    return;
  }
  const serialized = JSON.stringify(data);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(STORAGE_KEY, serialized);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY, serialized);
}

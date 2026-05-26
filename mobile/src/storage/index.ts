import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UserState } from '../shared/types';

const STORAGE_KEY = 'tempo_user_state';
const STORAGE_VERSION = 1;

interface StoredUserStateV1 {
  version: 1;
  state: UserState;
}

type StoredUserState = StoredUserStateV1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUserState(value: unknown): value is UserState {
  return (
    isRecord(value) &&
    typeof value.trainingGoal === 'string' &&
    Array.isArray(value.sessions) &&
    typeof value.onboardingComplete === 'boolean'
  );
}

function isStoredUserState(value: unknown): value is StoredUserState {
  return (
    isRecord(value) &&
    value.version === STORAGE_VERSION &&
    isUserState(value.state)
  );
}

function parseUserState(saved: string): UserState | null {
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (isStoredUserState(parsed)) return parsed.state;
    if (isUserState(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function serializeUserState(state: UserState): string {
  return JSON.stringify({ version: STORAGE_VERSION, state } satisfies StoredUserState);
}

export async function loadUserState(): Promise<UserState | null> {
  if (Platform.OS === 'web') {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!saved) return null;
    return parseUserState(saved);
  }

  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  if (!saved) return null;
  return parseUserState(saved);
}

export async function saveUserState(state: UserState): Promise<void> {
  const serialized = serializeUserState(state);

  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(STORAGE_KEY, serialized);
    return;
  }

  await AsyncStorage.setItem(STORAGE_KEY, serialized);
}

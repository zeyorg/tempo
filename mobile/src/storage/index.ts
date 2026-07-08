import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UserState } from '../shared/types';

const STORAGE_KEY = 'tempo_user_state';
const STORAGE_VERSION = 1;

interface StoredUserStateV1 {
  version: 1;
  state: UserState;
  // The Supabase user id this state was last synced against, or null for
  // local-only data that has never been linked to an account. Lets sync code
  // tell "this device's leftovers belong to the account signing in" apart
  // from "this device has another account's leftovers" (TEM-243).
  ownerId?: string | null;
}

export interface LoadedUserState {
  state: UserState;
  ownerId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUserState(value: unknown): value is UserState {
  return (
    isRecord(value) &&
    Array.isArray(value.sessions) &&
    typeof value.onboardingComplete === 'boolean'
  );
}

function isStoredUserState(value: unknown): value is StoredUserStateV1 {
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

function toLoaded(saved: string | null | undefined): LoadedUserState | null {
  if (!saved) return null;
  const state = parseUserState(saved);
  if (!state) return null;
  let ownerId: string | null = null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (isRecord(parsed) && typeof parsed.ownerId === 'string') ownerId = parsed.ownerId;
  } catch {
    // parseUserState already succeeded above, so this is unreachable in practice.
  }
  return { state, ownerId };
}

export async function loadUserState(): Promise<LoadedUserState | null> {
  if (Platform.OS === 'web') {
    return toLoaded(globalThis.localStorage?.getItem(STORAGE_KEY));
  }

  return toLoaded(await AsyncStorage.getItem(STORAGE_KEY));
}

export async function saveUserState(state: UserState, ownerId: string | null = null): Promise<void> {
  const serialized = JSON.stringify({ version: STORAGE_VERSION, state, ownerId } satisfies StoredUserStateV1);

  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(STORAGE_KEY, serialized);
    return;
  }

  await AsyncStorage.setItem(STORAGE_KEY, serialized);
}

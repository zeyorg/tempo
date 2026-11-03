import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { PersistedActiveRep } from '../shared/lib/activeRepPersistence';
import { assertNoPendingDeletion, ACCOUNT_RESET_PENDING_KEY, UnconfirmedAccountDeletionError } from './userStateStore';

// Separate key from tempo_user_state (storage/index.ts) -- this is transient,
// overwritten on nearly every tick of a running rep, and deliberately never
// merges with the completed-sessions blob (TEM-251).
const STORAGE_KEY = 'tempo_active_rep';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function getWebStorage(): Storage {
  const storage = globalThis.localStorage;
  if (!storage) throw new Error('Local storage unavailable');
  return storage;
}

// Validates every field AppRoot actually trusts on resume, not just the
// envelope -- a partially-corrupt or future-schema record would otherwise
// pass this guard and let AppRoot resume with NaN elapsed or an invalid
// repState (CodeRabbit, TEM-251 review).
function isPersistedActiveRep(value: unknown): value is PersistedActiveRep {
  return (
    isRecord(value) &&
    value.version === 1 &&
    (value.ownerId === undefined || value.ownerId === null || typeof value.ownerId === 'string') &&
    (value.screen === 'timer' || value.screen === 'rate') &&
    isRecord(value.sessionConfig) &&
    (value.repState === 'running' || value.repState === 'paused' || value.repState === 'urge') &&
    isFiniteNumber(value.accumulatedMs) &&
    value.accumulatedMs >= 0 &&
    isNullableFiniteNumber(value.runStartMs) &&
    Array.isArray(value.pauses) &&
    isNullableFiniteNumber(value.pauseStart) &&
    Array.isArray(value.parkedThoughts) &&
    isFiniteNumber(value.targetMinutes) &&
    value.targetMinutes >= 0 &&
    (value.liveActivityId === null || typeof value.liveActivityId === 'string') &&
    // Optional on disk (F-038/F-039/F-042/F-043/F-136): a record saved before
    // these fields existed must still resume rather than being dropped
    // wholesale -- loadActiveRep below normalizes an absent field to a safe
    // default instead of treating it as invalid.
    (value.idleNudgeId === undefined || isNullableString(value.idleNudgeId)) &&
    (value.leaveMirrorShown === undefined || typeof value.leaveMirrorShown === 'boolean') &&
    (value.leaveStart === undefined || isNullableFiniteNumber(value.leaveStart)) &&
    (value.selectedCategory === undefined || isNullableString(value.selectedCategory)) &&
    isFiniteNumber(value.savedAt)
  );
}

async function readActiveRepFromStorage(): Promise<PersistedActiveRep | null> {
  const saved = Platform.OS === 'web'
    ? getWebStorage().getItem(STORAGE_KEY)
    : await AsyncStorage.getItem(STORAGE_KEY);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!isPersistedActiveRep(parsed)) return null;
    return {
      ...parsed,
      // Legacy snapshots have no provable owner and must never be resumed.
      ownerId: parsed.ownerId === undefined ? 'legacy-unknown' : parsed.ownerId,
      idleNudgeId: parsed.idleNudgeId ?? null,
      leaveMirrorShown: parsed.leaveMirrorShown ?? false,
      leaveStart: parsed.leaveStart ?? null,
      selectedCategory: parsed.selectedCategory ?? null,
    };
  } catch {
    return null;
  }
}

export function loadActiveRep(): Promise<PersistedActiveRep | null> {
  const result = writeChain.then(readActiveRepFromStorage);
  writeChain = result.then(() => undefined, () => undefined);
  return result;
}

async function writeActiveRep(data: PersistedActiveRep | null): Promise<void> {
  // shortcut: this check cannot fence a marker written after the read; use a shared recovery transaction when available.
  const marker = Platform.OS === 'web'
    ? getWebStorage().getItem(ACCOUNT_RESET_PENDING_KEY)
    : await AsyncStorage.getItem(ACCOUNT_RESET_PENDING_KEY);
  assertNoPendingDeletion(marker);
  if (data === null) {
    if (Platform.OS === 'web') {
      getWebStorage().removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    return;
  }
  const serialized = JSON.stringify(data);
  if (Platform.OS === 'web') {
    getWebStorage().setItem(STORAGE_KEY, serialized);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY, serialized);
}

const WRITE_RETRY_DELAYS_MS = [100, 250] as const;

async function writeActiveRepWithRetry(data: PersistedActiveRep | null): Promise<void> {
  let retries = 0;
  for (;;) {
    try {
      await writeActiveRep(data);
      return;
    } catch (error) {
      if (error instanceof UnconfirmedAccountDeletionError || retries === WRITE_RETRY_DELAYS_MS.length) throw error;
      await new Promise<void>(resolve => setTimeout(resolve, WRITE_RETRY_DELAYS_MS[retries++]));
    }
  }
}

async function writeActiveRepForCurrentOwner(
  data: PersistedActiveRep,
  isCurrentOwner: () => boolean | Promise<boolean>,
): Promise<boolean> {
  let retries = 0;
  for (;;) {
    let isCurrent = false;
    try {
      isCurrent = await isCurrentOwner();
    } catch {
      return false;
    }
    if (!isCurrent) return false;
    try {
      await writeActiveRep(data);
      return true;
    } catch (error) {
      if (error instanceof UnconfirmedAccountDeletionError || retries === WRITE_RETRY_DELAYS_MS.length) throw error;
      await new Promise<void>(resolve => setTimeout(resolve, WRITE_RETRY_DELAYS_MS[retries++]));
    }
  }
}

// Every call is chained so a terminal save/clear waits behind progress writes
// and an older snapshot cannot resurrect a completed rep on the next launch.
let writeChain: Promise<void> = Promise.resolve();

export function saveActiveRep(data: PersistedActiveRep | null): Promise<void> {
  const result = writeChain.then(() => writeActiveRepWithRetry(data));
  // The chain itself must never reject, or every write queued after a single
  // failure would silently stop applying -- callers that care about this
  // specific write's outcome still get the real result via the returned promise.
  writeChain = result.catch(() => undefined);
  return result;
}

/** Queue a rollback snapshot and re-check ownership after any earlier writes settle. */
export function saveActiveRepIfCurrent(
  data: PersistedActiveRep,
  isCurrentOwner: () => boolean | Promise<boolean>,
): Promise<boolean> {
  const result = writeChain.then(() => writeActiveRepForCurrentOwner(data, isCurrentOwner));
  writeChain = result.then(() => undefined, () => undefined);
  return result;
}

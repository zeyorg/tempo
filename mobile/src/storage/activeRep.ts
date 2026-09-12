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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

// Validates every field AppRoot actually trusts on resume, not just the
// envelope -- a partially-corrupt or future-schema record would otherwise
// pass this guard and let AppRoot resume with NaN elapsed or an invalid
// repState (CodeRabbit, TEM-251 review).
function isPersistedActiveRep(value: unknown): value is PersistedActiveRep {
  return (
    isRecord(value) &&
    value.version === 1 &&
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

export async function loadActiveRep(): Promise<PersistedActiveRep | null> {
  const saved = Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
    : await AsyncStorage.getItem(STORAGE_KEY);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!isPersistedActiveRep(parsed)) return null;
    return {
      ...parsed,
      idleNudgeId: parsed.idleNudgeId ?? null,
      leaveMirrorShown: parsed.leaveMirrorShown ?? false,
      leaveStart: parsed.leaveStart ?? null,
      selectedCategory: parsed.selectedCategory ?? null,
    };
  } catch {
    return null;
  }
}

async function writeActiveRep(data: PersistedActiveRep | null): Promise<void> {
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

// Every call is chained onto the previous one so writes always apply in CALL
// order rather than completion order (CodeRabbit, TEM-251 review): callers
// (AppRoot) never await saveActiveRep, so an in-flight progress-snapshot
// write and a finish/cancel's saveActiveRep(null) could otherwise resolve out
// of order and let a stale snapshot resurrect an already-finished rep on the
// next launch.
let writeChain: Promise<void> = Promise.resolve();

export function saveActiveRep(data: PersistedActiveRep | null): Promise<void> {
  const result = writeChain.then(() => writeActiveRep(data));
  // The chain itself must never reject, or every write queued after a single
  // failure would silently stop applying -- callers that care about this
  // specific write's outcome still get the real result via the returned promise.
  writeChain = result.catch(() => undefined);
  return result;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { PersistedActiveRep } from '../shared/lib/activeRepPersistence';
import { isValidSessionPlanReference } from '../shared/lib/plannedReps';
import { assertNoPendingDeletion, ACCOUNT_RESET_PENDING_KEY, UnconfirmedAccountDeletionError } from './userStateStore';
import { savePreservedCopy } from './preservedCopies';

// Separate key from tempo_user_state (storage/index.ts) -- this is transient,
// overwritten on nearly every tick of a running rep, and deliberately never
// merges with the completed-sessions blob (TEM-251).
const STORAGE_KEY = 'tempo_active_rep';
// Verified copies of unreadable snapshots; kept apart from the live key so a replacement never destroys them.
const ARCHIVE_KEY = 'tempo_active_rep_archive';
const archiveListeners = new Set<() => void>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

function isParkedThoughts(value: unknown): boolean {
  return Array.isArray(value) && value.every(thought => isRecord(thought)
    && typeof thought.text === 'string' && isFiniteNumber(thought.capturedAtSeconds));
}

function isPause(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (value.type === 'urge' || value.type === 'valid' || value.type === 'background')
    && isFiniteNumber(value.startTime) && isFiniteNumber(value.durationSeconds)
    && (value.pausedAtElapsedSeconds === undefined || isFiniteNumber(value.pausedAtElapsedSeconds))
    && (value.returnedToFocusAtElapsedSeconds === undefined || value.returnedToFocusAtElapsedSeconds === null || isFiniteNumber(value.returnedToFocusAtElapsedSeconds))
    && (value.category === undefined || typeof value.category === 'string')
    && (value.note === undefined || typeof value.note === 'string')
    && (value.recalled === undefined || typeof value.recalled === 'boolean');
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
    (value.sessionConfig.planReference === undefined || isValidSessionPlanReference(value.sessionConfig.planReference)) &&
    // null is how NaN or Infinity serializes; HEAD resumed it via the startTime ?? savedAt fallback.
    (value.sessionConfig.startTime === undefined || isNullableFiniteNumber(value.sessionConfig.startTime)) &&
    (value.sessionConfig.parkedThoughts === undefined || isParkedThoughts(value.sessionConfig.parkedThoughts)) &&
    (value.sessionConfig.pauses === undefined || (Array.isArray(value.sessionConfig.pauses) && value.sessionConfig.pauses.every(isPause))) &&
    (value.repState === 'running' || value.repState === 'paused' || value.repState === 'urge') &&
    isFiniteNumber(value.accumulatedMs) &&
    value.accumulatedMs >= 0 &&
    isNullableFiniteNumber(value.runStartMs) &&
    Array.isArray(value.pauses) && value.pauses.every(isPause) &&
    isNullableFiniteNumber(value.pauseStart) &&
    isParkedThoughts(value.parkedThoughts) &&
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

export type ActiveRepReadStatus =
  | { kind: 'missing' }
  | { kind: 'unreadable' }
  | { kind: 'readable'; rep: PersistedActiveRep };

async function readActiveRepFromStorage(): Promise<ActiveRepReadStatus> {
  const saved = Platform.OS === 'web'
    ? getWebStorage().getItem(STORAGE_KEY)
    : await AsyncStorage.getItem(STORAGE_KEY);
  if (saved === null) return { kind: 'missing' };
  try {
    const parsed = JSON.parse(saved) as unknown;
    if (!isPersistedActiveRep(parsed)) return { kind: 'unreadable' };
    return { kind: 'readable', rep: {
      ...parsed,
      // Legacy snapshots have no provable owner and must never be resumed.
      ownerId: parsed.ownerId === undefined ? 'legacy-unknown' : parsed.ownerId,
      idleNudgeId: parsed.idleNudgeId ?? null,
      leaveMirrorShown: parsed.leaveMirrorShown ?? false,
      leaveStart: parsed.leaveStart ?? null,
      selectedCategory: parsed.selectedCategory ?? null,
    } };
  } catch {
    return { kind: 'unreadable' };
  }
}

export function readActiveRepStatus(): Promise<ActiveRepReadStatus> {
  const result = writeChain.then(readActiveRepFromStorage);
  writeChain = result.then(() => undefined, () => undefined);
  return result;
}

export async function loadActiveRep(): Promise<PersistedActiveRep | null> {
  const result = await readActiveRepStatus();
  return result.kind === 'readable' ? result.rep : null;
}

function isReadableActiveRepRaw(raw: string): boolean {
  try {
    return isPersistedActiveRep(JSON.parse(raw) as unknown);
  } catch {
    return false;
  }
}

function activeRepBackend() {
  return {
    getItem: async (key: string) => Platform.OS === 'web' ? getWebStorage().getItem(key) : AsyncStorage.getItem(key),
    setItem: async (key: string, value: string) => {
      if (Platform.OS === 'web') getWebStorage().setItem(key, value);
      else await AsyncStorage.setItem(key, value);
    },
    removeItem: async (key: string) => {
      if (Platform.OS === 'web') getWebStorage().removeItem(key);
      else await AsyncStorage.removeItem(key);
    },
    getAllKeys: async () => Platform.OS === 'web' ? Object.keys(getWebStorage()) : [...await AsyncStorage.getAllKeys()],
  };
}

// Before replacing or clearing unreadable bytes, keep an exact, verified copy; a failure leaves the original untouched.
async function archiveUnreadableActiveRep(): Promise<void> {
  const backend = activeRepBackend();
  const current = await backend.getItem(STORAGE_KEY);
  if (current === null || isReadableActiveRepRaw(current)) return;
  await savePreservedCopy(backend, ARCHIVE_KEY, current);
  if (await backend.getItem(STORAGE_KEY) !== current) throw new Error('active rep changed during archival');
  archiveListeners.forEach(listener => listener());
}

// Keeps a readable rep owned by another account, or by no account, as a verified copy before a write or clear replaces it.
async function archiveRepOwnedByOther(nextOwner: string | null): Promise<void> {
  const backend = activeRepBackend();
  const current = await backend.getItem(STORAGE_KEY);
  if (current === null || !isReadableActiveRepRaw(current)) return;
  const ownerId = (JSON.parse(current) as PersistedActiveRep).ownerId;
  if (ownerId === nextOwner) return;
  await savePreservedCopy(backend, ARCHIVE_KEY, current);
  if (await backend.getItem(STORAGE_KEY) !== current) throw new Error('active rep changed during archival');
}

// An account switch clears the rep it finds. Sign-out passes null and keeps no copy (option A).
export async function archiveActiveRepOwnedByOther(targetOwner: string | null): Promise<void> {
  if (targetOwner === null) return;
  await archiveRepOwnedByOther(targetOwner);
}

/** Fires after unreadable active-rep bytes were verified as archived. Returns an unsubscribe function. */
export function subscribeActiveRepArchived(listener: () => void): () => void {
  archiveListeners.add(listener);
  return () => {
    archiveListeners.delete(listener);
  };
}

type OwnerCheck = () => boolean | Promise<boolean>;

// Returns false only when a guard reports the owner changed after the deletion marker read.
async function readPendingMarker(): Promise<string | null> {
  return Platform.OS === 'web'
    ? getWebStorage().getItem(ACCOUNT_RESET_PENDING_KEY)
    : AsyncStorage.getItem(ACCOUNT_RESET_PENDING_KEY);
}

async function ownerStillCurrent(isCurrentOwner: OwnerCheck): Promise<boolean> {
  try {
    return await isCurrentOwner();
  } catch {
    return false;
  }
}

// shortcut: a marker or owner change after the final check is not fenced; use a shared recovery transaction when available.
async function writeActiveRep(data: PersistedActiveRep | null, isCurrentOwner?: OwnerCheck): Promise<boolean> {
  assertNoPendingDeletion(await readPendingMarker());
  if (isCurrentOwner && !(await ownerStillCurrent(isCurrentOwner))) return false;
  await archiveUnreadableActiveRep();
  // A save that replaces a readable rep from another account, or from no account, keeps that rep as a verified copy first.
  if (data !== null) await archiveRepOwnedByOther(data.ownerId);
  if (isCurrentOwner) {
    // The archive read is an await, so ownership and the deletion marker are checked again before the write.
    if (!(await ownerStillCurrent(isCurrentOwner))) return false;
    assertNoPendingDeletion(await readPendingMarker());
  }
  if (data === null) {
    if (Platform.OS === 'web') {
      getWebStorage().removeItem(STORAGE_KEY);
      return true;
    }
    await AsyncStorage.removeItem(STORAGE_KEY);
    return true;
  }
  const serialized = JSON.stringify(data);
  if (Platform.OS === 'web') {
    getWebStorage().setItem(STORAGE_KEY, serialized);
    return true;
  }
  await AsyncStorage.setItem(STORAGE_KEY, serialized);
  return true;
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

async function writeActiveRepForCurrentOwner(data: PersistedActiveRep, isCurrentOwner: OwnerCheck): Promise<boolean> {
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
      return await writeActiveRep(data, isCurrentOwner);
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

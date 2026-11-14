import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { PersistedActiveRep } from '../shared/lib/activeRepPersistence';
import { isValidSessionPlanReference } from '../shared/lib/plannedReps';
import {
  assertNoPendingDeletion,
  ACCOUNT_RESET_PENDING_KEY,
  isParkedThought,
  isPauseBlock,
  isTerminalStorageError,
  LOCAL_RECOVERY_PENDING_KEY,
  UnconfirmedAccountDeletionError,
  UnconfirmedLocalRecoveryError,
} from './userStateStore';
import { createStorageBackend } from './backend';
import { savePreservedCopy } from './preservedCopies';
import { noteRepWriteAttempt, repWriteVersion, serializeRep } from './repCoordination';

// Separate key from tempo_user_state (storage/index.ts) -- this is transient,
// overwritten on nearly every tick of a running rep, and deliberately never
// merges with the completed-sessions blob (TEM-251).
const STORAGE_KEY = 'tempo_active_rep';
// Verified copies of unreadable snapshots; kept apart from the live key so a replacement never destroys them.
const ARCHIVE_KEY = 'tempo_active_rep_archive';
const archiveListeners = new Set<() => void>();
const backend = createStorageBackend(AsyncStorage, Platform);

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
  return Array.isArray(value) && value.every(thought => isParkedThought(thought));
}

function withoutLegacyNullReturn(value: unknown): unknown {
  if (!isRecord(value) || value.returnedToFocusAtElapsedSeconds !== null) return value;
  const pause = { ...value };
  delete pause.returnedToFocusAtElapsedSeconds;
  return pause;
}

function isPauses(value: unknown): boolean {
  return Array.isArray(value) && value.every(pause => isPauseBlock(withoutLegacyNullReturn(pause)));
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
    (value.sessionConfig.pauses === undefined || isPauses(value.sessionConfig.pauses)) &&
    (value.repState === 'running' || value.repState === 'paused' || value.repState === 'urge') &&
    isFiniteNumber(value.accumulatedMs) &&
    value.accumulatedMs >= 0 &&
    isNullableFiniteNumber(value.runStartMs) &&
    isPauses(value.pauses) &&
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

function readKey(key: string): Promise<string | null> {
  return backend.getItem(key);
}

function readActiveRepRaw(): Promise<string | null> {
  return readKey(STORAGE_KEY);
}

function readLocalRecoveryMarker(): Promise<string | null> {
  return readKey(LOCAL_RECOVERY_PENDING_KEY);
}

async function readActiveRepFromStorage(): Promise<ActiveRepReadStatus> {
  const saved = await readActiveRepRaw();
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
  return serializeRep(readActiveRepFromStorage);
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

// Before replacing or clearing unreadable bytes, keep an exact, verified copy; a failure leaves the original untouched.
async function archiveUnreadableActiveRep(): Promise<void> {
  const current = await backend.getItem(STORAGE_KEY);
  if (current === null || isReadableActiveRepRaw(current)) return;
  await savePreservedCopy(backend, ARCHIVE_KEY, current);
  if (await backend.getItem(STORAGE_KEY) !== current) throw new Error('active rep changed during archival');
  archiveListeners.forEach(listener => listener());
}

// Keeps a readable rep owned by another account, or by no account, as a verified copy before a write or clear replaces it.
async function archiveRepOwnedByOther(nextOwner: string | null): Promise<void> {
  const current = await backend.getItem(STORAGE_KEY);
  if (current === null || !isReadableActiveRepRaw(current)) return;
  const ownerId = (JSON.parse(current) as PersistedActiveRep).ownerId;
  if (ownerId === nextOwner) return;
  await savePreservedCopy(backend, ARCHIVE_KEY, current);
  if (await backend.getItem(STORAGE_KEY) !== current) throw new Error('active rep changed during archival');
}

// A readable rep with no provable owner has no account that could restore it,
// so even a null-owner clear must keep a verified copy first. Null is an
// explicit local-only owner, and a real account id is provable, so sign-out
// still drops either without a copy (option A).
function hasProvableOwner(raw: string): boolean {
  const ownerId = (JSON.parse(raw) as PersistedActiveRep).ownerId;
  return ownerId === null || (typeof ownerId === 'string' && ownerId !== '' && ownerId !== 'legacy-unknown');
}

async function archiveUnownedActiveRep(): Promise<void> {
  const current = await backend.getItem(STORAGE_KEY);
  if (current === null || !isReadableActiveRepRaw(current) || hasProvableOwner(current)) return;
  await savePreservedCopy(backend, ARCHIVE_KEY, current);
  if (await backend.getItem(STORAGE_KEY) !== current) throw new Error('active rep changed during archival');
}

// An account switch clears the rep it finds. Sign-out passes null and keeps no
// copy of a real owner's rep (option A); writeActiveRep's null clear still
// archives a legacy or unknown-owner rep before removing it.
export async function archiveActiveRepOwnedByOther(targetOwner: string | null): Promise<void> {
  if (targetOwner === null) return;
  await archiveRepOwnedByOther(targetOwner);
}

/**
 * Confirmed account deletion removes only a readable rep owned by the deleted
 * account, and only while the exact confirmed marker is still present. A
 * missing, unreadable, unknown-owner or other-owner rep is preserved. Runs in
 * the rep queue, so an in-flight progress write cannot land after the clear.
 */
export async function clearActiveRepForConfirmedDeletion(ownerId: string, confirmedMarker: string): Promise<void> {
  return serializeRep(async () => {
    if (await readKey(ACCOUNT_RESET_PENDING_KEY) !== confirmedMarker) throw new UnconfirmedAccountDeletionError();
    const status = await readActiveRepFromStorage();
    if (status.kind !== 'readable' || status.rep.ownerId !== ownerId) return;
    if (await readKey(ACCOUNT_RESET_PENDING_KEY) !== confirmedMarker) throw new UnconfirmedAccountDeletionError();
    await backend.removeItem(STORAGE_KEY);
    if (await readActiveRepRaw() !== null) throw new Error('confirmed deletion rep removal verification failed');
  });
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
  return readKey(ACCOUNT_RESET_PENDING_KEY);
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
  // A durable local-recovery marker means an operator-approved recovery is in
  // flight. Ordinary rep writes must not race it or replace the rep it observed.
  // The recovery clear uses clearActiveRepForRecovery below, not this path.
  if (await readLocalRecoveryMarker() !== null) throw new UnconfirmedLocalRecoveryError();
  // Only after the fence: a refused attempt must not invalidate the recovery observation.
  noteRepWriteAttempt();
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
    // A legacy or unknown-owner rep cannot be recovered from any account after
    // a clear, so preserve it first. A real owner's rep is still dropped here
    // on sign-out (option A); account switches archive it in
    // archiveRepOwnedByOther above.
    await archiveUnownedActiveRep();
    await backend.removeItem(STORAGE_KEY);
  } else {
    await backend.setItem(STORAGE_KEY, JSON.stringify(data));
  }
  return true;
}

const WRITE_RETRY_DELAYS_MS = [100, 250] as const;

async function withWriteRetry<T>(attempt: () => Promise<T>): Promise<T> {
  for (let retries = 0; ; retries++) {
    try {
      return await attempt();
    } catch (error) {
      if (isTerminalStorageError(error) || retries === WRITE_RETRY_DELAYS_MS.length) throw error;
      await new Promise<void>(resolve => setTimeout(resolve, WRITE_RETRY_DELAYS_MS[retries]));
    }
  }
}

// Every call is chained so a terminal save/clear waits behind progress writes
// and an older snapshot cannot resurrect a completed rep on the next launch.

/**
 * What recovery saw before it began. The exact bytes and the in-process write
 * version both have to match at commit time; identical bytes alone are not proof
 * that no writer ran (ABA), so a failed or ambiguous write still invalidates it.
 */
export interface ActiveRepRecoveryObservation {
  raw: string | null;
  /** Parsed owner of the observed bytes, or null when there is no rep or the owner is unknown. */
  ownerId: string | null;
  version: number;
  /** Updated by `clearActiveRepForRecovery` so a repeated clear for the same observation is a no-op. */
  settled: 'pending' | 'cleared' | 'empty';
}

export interface ObserveActiveRepOptions {
  /**
   * Owner the recovery is authorized for. A readable rep owned by anyone else
   * is refused before it can be archived or cleared. Unreadable bytes have no
   * provable owner; they are still matched byte-for-byte before removal.
   */
  expectedOwnerId?: string | null;
}

export function observeActiveRepForRecovery(options: ObserveActiveRepOptions = {}): Promise<ActiveRepRecoveryObservation> {
  return serializeRep(async () => {
    const raw = await readActiveRepRaw();
    let readable = false;
    let ownerId: string | null = null;
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (isPersistedActiveRep(parsed)) {
          readable = true;
          // Match observeSource() in userStateStore: a legacy record has no provable
          // owner, so it compares as null rather than as a distinct sentinel.
          ownerId = parsed.ownerId ?? null;
        }
      } catch {
        // Unreadable bytes have no owner to preserve; they are still matched byte-for-byte.
      }
    }
    if (options.expectedOwnerId !== undefined && readable && ownerId !== options.expectedOwnerId) {
      throw new UnconfirmedLocalRecoveryError();
    }
    return { raw, ownerId, version: repWriteVersion(), settled: raw === null ? 'empty' : 'pending' };
  });
}

/**
 * Removes only the rep that recovery observed, and only while the durable
 * recovery marker still matches. The observed bytes are archived and verified
 * first, so an interrupted clear never destroys them. A replacement rep, a
 * changed marker, or any rep write attempt since the observation throws and
 * leaves both the rep and the marker in place.
 *
 * This is a single-runtime check-then-remove; a writer in another runtime can
 * still land between the final read and the removal. Call it only from
 * `clearLocalUserStateForRecovery`'s callback, which passes the durable marker.
 */
export function clearActiveRepForRecovery(
  observed: ActiveRepRecoveryObservation,
  recoveryMarker: string,
): Promise<void> {
  return serializeRep(async () => {
    if (observed.settled === 'cleared' || observed.settled === 'empty') return;
    if (await readLocalRecoveryMarker() !== recoveryMarker) throw new UnconfirmedLocalRecoveryError();
    if (repWriteVersion() !== observed.version) throw new UnconfirmedLocalRecoveryError();
    if (await readActiveRepRaw() !== observed.raw) throw new UnconfirmedLocalRecoveryError();
      await savePreservedCopy(backend, ARCHIVE_KEY, observed.raw as string);
    // Archival is an await: recheck the exact bytes and the write version before removal.
    if (await readActiveRepRaw() !== observed.raw || repWriteVersion() !== observed.version) {
      throw new UnconfirmedLocalRecoveryError();
    }
    await backend.removeItem(STORAGE_KEY);
    if (await backend.getItem(STORAGE_KEY) !== null) throw new UnconfirmedLocalRecoveryError();
    observed.settled = 'cleared';
  });
}

export function saveActiveRep(data: PersistedActiveRep | null): Promise<void> {
  return serializeRep(async () => { await withWriteRetry(() => writeActiveRep(data)); });
}

/** Queue a rollback snapshot and re-check ownership after any earlier writes settle. */
export function saveActiveRepIfCurrent(
  data: PersistedActiveRep,
  isCurrentOwner: () => boolean | Promise<boolean>,
): Promise<boolean> {
  return serializeRep(() => withWriteRetry(async () => (await ownerStillCurrent(isCurrentOwner)) && writeActiveRep(data, isCurrentOwner)));
}
